import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { products as staticProducts } from '@/data/products';
import { calculateWholesaleOrder } from '@/lib/wholesale';
import type { ContactChannel, ContactMessageType } from '@/lib/contact-channels';
import {
  ALLOWED_CONTACT_CHANNELS,
  ALLOWED_CONTACT_TYPES,
  CONTACT_DEFAULT_BULK_MIN_QTY,
  CONTACT_SITE_URL,
  buildChannelDestination,
  buildContactMessage,
  verifyOrderToken,
} from '@/lib/contact-channels-server';

export const dynamic = 'force-dynamic';

// Per-IP sliding window rate limiter (no IP, number, or username logged)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  if (rateLimitStore.size > 2000) {
    for (const [k, v] of rateLimitStore.entries()) {
      if (v.resetAt <= now) rateLimitStore.delete(k);
    }
  }

  const entry = rateLimitStore.get(key);
  if (!entry || entry.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }

  entry.count += 1;
  return entry.count > RATE_LIMIT_MAX_REQUESTS;
}

function getClientKey(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return request.headers.get('x-real-ip') || 'anonymous';
}

function securityHeaders(): HeadersInit {
  return {
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'X-Robots-Tag': 'noindex, nofollow',
    'Referrer-Policy': 'no-referrer',
  };
}

function parseQuantity(raw: string | null): number {
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(9999, parsed);
}

const KNOWN_VARIANTS: Record<string, string> = {
  subscribe: 'Subscribe & Save (15%)',
  'one-time': 'One-time purchase',
};

interface ResolvedProduct {
  id: string;
  slug: string;
  name: string;
  stock: number;
  price: number;
  category: string;
  isActive: boolean;
}

async function lookupProduct(ref: string | null): Promise<ResolvedProduct | null> {
  if (!ref) return null;
  const cleanRef = ref.trim();
  if (!cleanRef || cleanRef.length > 120) return null;

  try {
    const dbProduct = await prisma.product.findFirst({
      where: {
        OR: [{ slug: cleanRef }, { id: cleanRef }],
        isActive: true,
      },
      select: {
        id: true,
        slug: true,
        name: true,
        stock: true,
        price: true,
        category: true,
        isActive: true,
      },
    });
    if (dbProduct) return dbProduct;
  } catch {
    // Fall through to static catalog fallback if DB is unreachable
  }

  const fallback = staticProducts.find((p) => p.id === cleanRef);
  if (!fallback) return null;

  return {
    id: fallback.id,
    slug: fallback.id,
    name: fallback.name,
    stock: 100,
    price: fallback.price,
    category: fallback.category,
    isActive: true,
  };
}

async function getBulkMinQty(): Promise<number> {
  try {
    const setting = await prisma.bulkDiscountSetting.findUnique({
      where: { id: 'default' },
      select: { tier1Qty: true },
    });
    if (setting && setting.tier1Qty > 0) return setting.tier1Qty;
  } catch {
    // Use default
  }
  return CONTACT_DEFAULT_BULK_MIN_QTY;
}

async function parseAndResolveItems(rawItems: string): Promise<
  Array<{ product: ResolvedProduct; quantity: number }>
> {
  if (!rawItems) return [];
  const pairs = rawItems
    .split(',')
    .slice(0, 15)
    .map((part) => {
      const [ref, qStr] = part.split(':');
      return {
        ref: (ref || '').trim(),
        quantity: parseQuantity(qStr || '1'),
      };
    })
    .filter((item) => item.ref.length > 0 && item.ref.length <= 120);

  const resolved: Array<{ product: ResolvedProduct; quantity: number }> = [];
  for (const pair of pairs) {
    const product = await lookupProduct(pair.ref);
    if (product) {
      resolved.push({ product, quantity: pair.quantity });
    }
  }
  return resolved;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ channel: string }> }
) {
  const { channel: rawChannel } = await context.params;
  const channel = (rawChannel || '').trim().toLowerCase() as ContactChannel;

  if (!ALLOWED_CONTACT_CHANNELS.has(channel)) {
    return new NextResponse('Not Found', {
      status: 404,
      headers: securityHeaders(),
    });
  }

  // Verify channel is configured before doing any DB work
  const probeDestination = buildChannelDestination(channel, 'probe');
  if (!probeDestination) {
    return new NextResponse('Not Found', {
      status: 404,
      headers: securityHeaders(),
    });
  }

  if (isRateLimited(getClientKey(request))) {
    return new NextResponse('Too Many Requests', {
      status: 429,
      headers: {
        ...securityHeaders(),
        'Retry-After': '60',
      },
    });
  }

  const { searchParams } = new URL(request.url);
  const rawType = (searchParams.get('type') || 'general').trim().toLowerCase();
  const type: ContactMessageType = ALLOWED_CONTACT_TYPES.has(rawType as ContactMessageType)
    ? (rawType as ContactMessageType)
    : 'general';

  const qty = parseQuantity(searchParams.get('q'));
  const pagePath = searchParams.get('page');
  const pageTitle = searchParams.get('title');

  let message: string;

  if (type === 'product') {
    const product = await lookupProduct(searchParams.get('p'));
    if (!product) {
      message = buildContactMessage({ kind: 'general', pagePath, pageTitle }, channel);
    } else if (product.stock <= 0) {
      message = buildContactMessage(
        {
          kind: 'out_of_stock',
          product: { name: product.name, slug: product.slug },
        },
        channel
      );
    } else {
      const variantParam = (searchParams.get('v') || '').trim().toLowerCase();
      const variantLabel = KNOWN_VARIANTS[variantParam] || null;
      const effectivePrice =
        variantParam === 'subscribe' ? Number((product.price * 0.85).toFixed(2)) : product.price;
      const bulkMinQty = await getBulkMinQty();

      if (qty >= bulkMinQty) {
        message = buildContactMessage(
          {
            kind: 'wholesale',
            quantity: qty,
            product: {
              name: product.name,
              slug: product.slug,
              variantLabel,
              quantity: qty,
              price: effectivePrice,
            },
          },
          channel
        );
      } else {
        message = buildContactMessage(
          {
            kind: 'product',
            product: {
              name: product.name,
              slug: product.slug,
              variantLabel,
              quantity: qty,
              price: effectivePrice,
            },
          },
          channel
        );
      }
    }
  } else if (type === 'wholesale') {
    const inv = (searchParams.get('inv') || '').trim();
    const rawItems = (searchParams.get('items') || '').trim();
    const productRef = searchParams.get('p');
    const rawCat = (searchParams.get('c') || '').trim();

    if (inv && /^[A-Za-z0-9-]{4,32}$/.test(inv)) {
      message = buildContactMessage({ kind: 'wholesale', invoiceNumber: inv }, channel);
    } else if (rawItems) {
      const resolved = await parseAndResolveItems(rawItems);
      if (resolved.length > 0) {
        const calc = calculateWholesaleOrder(
          resolved.map(({ product, quantity }) => ({
            product: {
              id: product.id,
              slug: product.slug,
              name: product.name,
              price: product.price,
              category: product.category,
              stock: product.stock,
            },
            quantity,
          }))
        );
        message = buildContactMessage(
          {
            kind: 'wholesale',
            items: resolved.map(({ product, quantity }) => ({
              name: product.name,
              quantity,
            })),
            totalAmount: calc.grandTotal,
          },
          channel
        );
      } else {
        message = buildContactMessage({ kind: 'wholesale' }, channel);
      }
    } else if (productRef) {
      const product = await lookupProduct(productRef);
      message = product
        ? buildContactMessage(
            {
              kind: 'wholesale',
              quantity: qty,
              product: { name: product.name, slug: product.slug, price: product.price },
            },
            channel
          )
        : buildContactMessage({ kind: 'wholesale' }, channel);
    } else if (rawCat && rawCat.length <= 80 && rawCat.toLowerCase() !== 'all') {
      message = buildContactMessage({ kind: 'wholesale', categoryName: rawCat }, channel);
    } else {
      message = buildContactMessage({ kind: 'wholesale' }, channel);
    }
  } else if (type === 'category') {
    const rawCat = (searchParams.get('c') || '').trim();
    let matchedCategory: string | null = null;

    if (rawCat && rawCat.length <= 80) {
      try {
        const found = await prisma.product.findFirst({
          where: {
            category: { equals: rawCat, mode: 'insensitive' },
            isActive: true,
          },
          select: { category: true },
        });
        if (found) matchedCategory = found.category;
      } catch {
        // Fallback to static catalog
      }
      if (!matchedCategory) {
        const staticMatch = staticProducts.find(
          (p) => p.category.toLowerCase() === rawCat.toLowerCase()
        );
        if (staticMatch) matchedCategory = staticMatch.category;
      }
    }

    if (matchedCategory) {
      const catUrl = `${CONTACT_SITE_URL}/shop?category=${encodeURIComponent(matchedCategory)}`;
      message = buildContactMessage(
        { kind: 'category', categoryName: matchedCategory, categoryUrl: catUrl },
        channel
      );
    } else {
      message = buildContactMessage({ kind: 'general', pagePath, pageTitle }, channel);
    }
  } else if (type === 'cart') {
    const resolved = await parseAndResolveItems((searchParams.get('items') || '').trim());
    const totalAmount = resolved.reduce(
      (sum, entry) => sum + entry.product.price * entry.quantity,
      0
    );
    message = buildContactMessage(
      {
        kind: 'cart',
        items: resolved.map(({ product, quantity }) => ({
          name: product.name,
          quantity,
        })),
        totalAmount: resolved.length > 0 ? totalAmount : null,
        totalItems: resolved.length,
      },
      channel
    );
  } else if (type === 'order') {
    const orderId = verifyOrderToken(searchParams.get('o'));
    if (orderId) {
      let validOrder = false;
      try {
        const order = await prisma.order.findUnique({
          where: { id: orderId },
          select: { id: true },
        });
        validOrder = Boolean(order);
      } catch {
        validOrder = false;
      }

      if (validOrder) {
        const orderRef = orderId.slice(-6).toUpperCase();
        message = buildContactMessage({ kind: 'order', orderRef }, channel);
      } else {
        message = buildContactMessage({ kind: 'general', pagePath, pageTitle }, channel);
      }
    } else {
      message = buildContactMessage({ kind: 'general', pagePath, pageTitle }, channel);
    }
  } else {
    message = buildContactMessage({ kind: 'general', pagePath, pageTitle }, channel);
  }

  const destination = buildChannelDestination(channel, message);
  if (!destination) {
    return new NextResponse('Not Found', {
      status: 404,
      headers: securityHeaders(),
    });
  }

  return NextResponse.redirect(destination, {
    status: 302,
    headers: securityHeaders(),
  });
}
