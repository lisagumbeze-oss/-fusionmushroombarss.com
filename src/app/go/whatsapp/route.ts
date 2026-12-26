import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { products as staticProducts } from '@/data/products';
import type { WhatsAppMessageType } from '@/lib/whatsapp';
import {
  ALLOWED_WHATSAPP_TYPES,
  WHATSAPP_CONFIG,
  buildWaMeDestination,
  buildWhatsAppMessage,
  getWhatsAppNumber,
  verifyOrderToken,
} from '@/lib/whatsapp-server';

export const dynamic = 'force-dynamic';

// Simple per-IP in-memory sliding window rate limiter (no IP or number logging)
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 30;
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  // Prune expired entries occasionally to bound memory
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
  return WHATSAPP_CONFIG.defaultBulkMinQty;
}

export async function GET(request: NextRequest) {
  const number = getWhatsAppNumber();
  if (!number) {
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

  if (!ALLOWED_WHATSAPP_TYPES.has(rawType as WhatsAppMessageType)) {
    return new NextResponse('Bad Request', {
      status: 400,
      headers: securityHeaders(),
    });
  }

  const type = rawType as WhatsAppMessageType;
  const locale = (searchParams.get('lang') || WHATSAPP_CONFIG.defaultLocale).slice(0, 10);
  const qty = parseQuantity(searchParams.get('q'));

  let message: string;

  if (type === 'product' || type === 'wholesale') {
    const productRef = searchParams.get('p');
    const product = await lookupProduct(productRef);

    if (!product) {
      message =
        type === 'wholesale'
          ? buildWhatsAppMessage({ kind: 'wholesale' }, locale)
          : buildWhatsAppMessage({ kind: 'general' }, locale);
    } else if (product.stock <= 0) {
      message = buildWhatsAppMessage(
        {
          kind: 'out_of_stock',
          product: {
            name: product.name,
            slug: product.slug,
          },
        },
        locale
      );
    } else {
      const variantParam = (searchParams.get('v') || '').trim().toLowerCase();
      const variantLabel = KNOWN_VARIANTS[variantParam] || null;
      const bulkMinQty = await getBulkMinQty();
      const isBulk = type === 'wholesale' || qty >= bulkMinQty;

      message = buildWhatsAppMessage(
        {
          kind: isBulk ? 'wholesale' : 'product',
          quantity: qty,
          product: {
            name: product.name,
            slug: product.slug,
            variantLabel,
            quantity: qty,
            price: product.price,
          },
        },
        locale
      );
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
        // Fallback to static catalog categories
      }

      if (!matchedCategory) {
        const staticMatch = staticProducts.find(
          (p) => p.category.toLowerCase() === rawCat.toLowerCase()
        );
        if (staticMatch) matchedCategory = staticMatch.category;
      }
    }

    if (matchedCategory) {
      const catUrl = `${WHATSAPP_CONFIG.siteUrl}/shop?category=${encodeURIComponent(matchedCategory)}`;
      message = buildWhatsAppMessage(
        {
          kind: 'category',
          categoryName: matchedCategory,
          categoryUrl: catUrl,
        },
        locale
      );
    } else {
      message = buildWhatsAppMessage({ kind: 'general' }, locale);
    }
  } else if (type === 'cart') {
    const rawItems = (searchParams.get('items') || '').trim();
    const pairs = rawItems
      ? rawItems
          .split(',')
          .slice(0, 15)
          .map((part) => {
            const [ref, qStr] = part.split(':');
            return {
              ref: (ref || '').trim(),
              quantity: parseQuantity(qStr || '1'),
            };
          })
          .filter((item) => item.ref.length > 0 && item.ref.length <= 120)
      : [];

    const resolvedItems: { name: string; quantity: number }[] = [];
    for (const pair of pairs) {
      const product = await lookupProduct(pair.ref);
      if (product) {
        resolvedItems.push({ name: product.name, quantity: pair.quantity });
      }
    }

    message = buildWhatsAppMessage(
      {
        kind: 'cart',
        items: resolvedItems,
        totalItems: resolvedItems.length,
      },
      locale
    );
  } else if (type === 'order') {
    const orderToken = searchParams.get('o');
    const orderId = verifyOrderToken(orderToken);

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
        message = buildWhatsAppMessage({ kind: 'order', orderRef }, locale);
      } else {
        message = buildWhatsAppMessage({ kind: 'general' }, locale);
      }
    } else {
      message = buildWhatsAppMessage({ kind: 'general' }, locale);
    }
  } else {
    message = buildWhatsAppMessage({ kind: 'general' }, locale);
  }

  const destination = buildWaMeDestination(number, message);
  return NextResponse.redirect(destination, {
    status: 302,
    headers: securityHeaders(),
  });
}
