import prisma from '@/lib/prisma';
import rawConfig from '../../seo/social-proof.config.json';
import {
  incrementLocationCounts,
  parseShippingLocation,
  resolveAnonymizedLocation,
  type ParsedLocation,
} from './social-proof-location';

export type SocialProofNoticeType =
  | 'purchase'
  | 'aggregate_purchases'
  | 'bestseller'
  | 'new_arrival'
  | 'customer_rating'
  | 'low_stock'
  | 'delivery_info';

export type SocialProofProductKind = 'retail' | 'wholesale' | 'promo';

/**
 * Strictly whitelisted public notice payload (data minimization).
 * NEVER contains names, emails, phones, addresses, ZIPs, order IDs,
 * customer IDs, IPs, payment details, or exact timestamps.
 */
export interface SocialProofNotice {
  type: SocialProofNoticeType;
  productId: string;
  productName: string;
  productImage: string;
  productUrl: string;
  productKind: SocialProofProductKind;
  locationLabel: string;
  timeBucket: string;
  promoName?: string;
  quantityLabel?: string;
  /** Optional real rating or count text for truthful fallback types */
  metaLabel?: string;
}

export interface SocialProofPublicConfig {
  displaySeconds: number;
  startDelaySeconds: number;
  intervalSeconds: number;
  maxPerSession: number;
  excludePages: string[];
  position: string;
}

export interface SocialProofPayload {
  enabled: boolean;
  mode: 'purchases' | 'fallback' | 'off';
  config: SocialProofPublicConfig;
  notices: SocialProofNotice[];
}

export const SOCIAL_PROOF_CONFIG = rawConfig;

const CACHE_TTL_MS = 180_000; // 3 minutes
const MAX_NOTICES = 30;
const FREE_SHIPPING_THRESHOLD = 300; // Matches src/app/cart/page.tsx

let cachedPayload: { data: SocialProofPayload; expiresAt: number } | null = null;

export function isSocialProofEnabled(): boolean {
  if (process.env.SOCIAL_PROOF_ENABLED?.toLowerCase() === 'false') {
    return false;
  }
  return Boolean(SOCIAL_PROOF_CONFIG.enabled);
}

/**
 * Hard build/runtime guard: preview mode is strictly forbidden in production.
 */
function assertPreviewModeGuard(): void {
  if (SOCIAL_PROOF_CONFIG.previewMode && process.env.NODE_ENV === 'production') {
    throw new Error(
      'social-proof: previewMode cannot be enabled in production builds.'
    );
  }
}

function getPublicConfig(): SocialProofPublicConfig {
  return {
    displaySeconds: Math.max(3, SOCIAL_PROOF_CONFIG.displaySeconds || 4),
    startDelaySeconds: Math.max(5, SOCIAL_PROOF_CONFIG.startDelaySeconds || 9),
    intervalSeconds: Math.max(20, SOCIAL_PROOF_CONFIG.intervalSeconds || 30),
    maxPerSession: Math.max(1, SOCIAL_PROOF_CONFIG.maxPerSession || 4),
    excludePages: SOCIAL_PROOF_CONFIG.excludePages || [],
    position: SOCIAL_PROOF_CONFIG.position || 'bottom-left',
  };
}

/**
 * Computes a truthful, coarse relative time bucket (never rounded to look fresher).
 */
export function formatTimeBucket(createdAt: Date, nowMs: number = Date.now()): string {
  const diffMs = Math.max(0, nowMs - createdAt.getTime());
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) {
    const safeMins = Math.max(15, mins);
    return `${safeMins} minutes ago`;
  }
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  }
  const days = Math.floor(hours / 24);
  if (days < 7) {
    return days === 1 ? '1 day ago' : `${days} days ago`;
  }
  const weeks = Math.floor(days / 7);
  return weeks === 1 ? '1 week ago' : `${weeks} weeks ago`;
}

function isExcludedCategory(category: string): boolean {
  const lower = category.trim().toLowerCase();
  return (SOCIAL_PROOF_CONFIG.excludeCategories || []).some(
    (c) => c.trim().toLowerCase() === lower
  );
}

function isExcludedProduct(productId: string, slug: string): boolean {
  const list: string[] = SOCIAL_PROOF_CONFIG.excludeProducts || [];
  return list.includes(productId) || list.includes(slug);
}

async function buildTruthfulFallbacks(): Promise<SocialProofNotice[]> {
  const fallbacks = SOCIAL_PROOF_CONFIG.fallbackTypesEnabled;
  const notices: SocialProofNotice[] = [];

  const activeProducts = await prisma.product.findMany({
    where: {
      isActive: true,
      stock: { gt: 0 },
    },
    include: {
      reviews: {
        where: { status: 'APPROVED' },
        select: { rating: true },
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });

  const eligibleProducts = activeProducts.filter(
    (p) => !isExcludedCategory(p.category) && !isExcludedProduct(p.id, p.slug)
  );

  // 1. Customer ratings (only from real approved reviews)
  if (fallbacks.customerRating) {
    const rated = eligibleProducts
      .filter((p) => p.reviews.length >= 1)
      .map((p) => {
        const avg =
          p.reviews.reduce((sum, r) => sum + r.rating, 0) / p.reviews.length;
        return { product: p, avg, count: p.reviews.length };
      })
      .filter((r) => r.avg >= 4.0)
      .slice(0, 3);

    for (const r of rated) {
      notices.push({
        type: 'customer_rating',
        productId: r.product.id,
        productName: r.product.name,
        productImage: r.product.image,
        productUrl: `/shop/${r.product.slug}`,
        productKind: r.product.category.toLowerCase() === 'wholesale' ? 'wholesale' : 'retail',
        locationLabel: '',
        timeBucket: '',
        metaLabel: `Rated ${r.avg.toFixed(1)}/5 by ${r.count} verified ${r.count === 1 ? 'customer' : 'customers'}`,
      });
    }
  }

  // 2. Real low stock (only when true: 1 <= stock <= 5)
  if (fallbacks.lowStock) {
    const lowStock = eligibleProducts
      .filter((p) => p.stock > 0 && p.stock <= 5)
      .slice(0, 3);

    for (const p of lowStock) {
      notices.push({
        type: 'low_stock',
        productId: p.id,
        productName: p.name,
        productImage: p.image,
        productUrl: `/shop/${p.slug}`,
        productKind: p.category.toLowerCase() === 'wholesale' ? 'wholesale' : 'retail',
        locationLabel: '',
        timeBucket: '',
        metaLabel: `Only ${p.stock} left in stock`,
      });
    }
  }

  // 3. Real new arrivals (most recently added active in-stock products)
  if (fallbacks.newArrival) {
    const seen = new Set(notices.map((n) => n.productId));
    const arrivals = eligibleProducts
      .filter((p) => !seen.has(p.id))
      .slice(0, 4);

    for (const p of arrivals) {
      notices.push({
        type: 'new_arrival',
        productId: p.id,
        productName: p.name,
        productImage: p.image,
        productUrl: `/shop/${p.slug}`,
        productKind: p.category.toLowerCase() === 'wholesale' ? 'wholesale' : 'retail',
        locationLabel: '',
        timeBucket: '',
        metaLabel: 'Featured in our collection',
      });
    }
  }

  // 4. Real delivery info (matches cart/page.tsx free shipping threshold)
  if (fallbacks.deliveryInfo && eligibleProducts.length > 0) {
    const hero = eligibleProducts[0];
    notices.push({
      type: 'delivery_info',
      productId: 'delivery-free-shipping',
      productName: `Free discreet shipping on orders over $${FREE_SHIPPING_THRESHOLD}`,
      productImage: hero.image,
      productUrl: '/shop',
      productKind: 'retail',
      locationLabel: '',
      timeBucket: '',
      metaLabel: 'Worldwide tracked delivery',
    });
  }

  return notices.slice(0, MAX_NOTICES);
}

export async function getSocialProofPayload(): Promise<SocialProofPayload> {
  assertPreviewModeGuard();

  const publicConfig = getPublicConfig();

  if (!isSocialProofEnabled()) {
    return {
      enabled: false,
      mode: 'off',
      config: publicConfig,
      notices: [],
    };
  }

  const nowMs = Date.now();
  if (cachedPayload && cachedPayload.expiresAt > nowMs) {
    return cachedPayload.data;
  }

  try {
    const windowDays = Math.min(30, Math.max(1, SOCIAL_PROOF_CONFIG.dataWindowDays || 14));
    const minDelayMinutes = Math.max(15, SOCIAL_PROOF_CONFIG.minimumDelayMinutes || 15);
    const minOrders = Math.max(1, SOCIAL_PROOF_CONFIG.minOrdersToEnablePurchases || 5);
    const kThreshold = Math.max(1, SOCIAL_PROOF_CONFIG.kThreshold || 3);

    const windowStart = new Date(nowMs - windowDays * 24 * 60 * 60 * 1000);
    const kWindowStart = new Date(nowMs - 30 * 24 * 60 * 60 * 1000);
    const latestAllowed = new Date(nowMs - minDelayMinutes * 60 * 1000);

    // Fetch 30-day qualifying orders for k-anonymity counts
    const orders30d = await prisma.order.findMany({
      where: {
        status: { in: ['COMPLETED', 'PROCESSING'] },
        socialProofOptOut: false,
        createdAt: {
          gte: kWindowStart,
          lte: latestAllowed,
        },
      },
      select: {
        id: true,
        shippingAddress: true,
        createdAt: true,
        items: {
          select: {
            quantity: true,
            price: true,
            product: {
              select: {
                id: true,
                slug: true,
                name: true,
                image: true,
                category: true,
                price: true,
                regularPrice: true,
                isActive: true,
                stock: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    const areaCounts = new Map<string, number>();
    const parsedByOrderId = new Map<string, ParsedLocation | null>();

    for (const order of orders30d) {
      const parsed = parseShippingLocation(order.shippingAddress);
      parsedByOrderId.set(order.id, parsed);
      incrementLocationCounts(parsed, areaCounts);
    }

    const qualifyingOrders = orders30d.filter(
      (o) => o.createdAt.getTime() >= windowStart.getTime()
    );

    const bulkSetting = await prisma.bulkDiscountSetting
      .findUnique({ where: { id: 'default' }, select: { tier1Qty: true } })
      .catch(() => null);
    const bulkMinQty = bulkSetting?.tier1Qty ?? 5;

    let notices: SocialProofNotice[] = [];
    let mode: 'purchases' | 'fallback' | 'off' = 'off';

    if (qualifyingOrders.length >= minOrders) {
      const seenProductIds = new Set<string>();

      for (const order of qualifyingOrders) {
        if (notices.length >= MAX_NOTICES) break;
        const parsed = parsedByOrderId.get(order.id) ?? null;
        const locationLabel = resolveAnonymizedLocation(parsed, areaCounts, kThreshold);
        if (!locationLabel) continue;

        // One notice per order per session, picking first eligible distinct product
        for (const item of order.items) {
          const product = item.product;
          if (!product || !product.isActive || product.stock <= 0) continue;
          if (isExcludedCategory(product.category)) continue;
          if (isExcludedProduct(product.id, product.slug)) continue;
          if (seenProductIds.has(product.id)) continue;

          const isWholesale =
            product.category.toLowerCase() === 'wholesale' || item.quantity >= bulkMinQty;
          const isPromo =
            !isWholesale &&
            product.regularPrice !== null &&
            product.regularPrice > product.price;

          const productKind: SocialProofProductKind = isWholesale
            ? 'wholesale'
            : isPromo
              ? 'promo'
              : 'retail';

          if (!SOCIAL_PROOF_CONFIG.productKindsEnabled[productKind]) continue;

          seenProductIds.add(product.id);
          notices.push({
            type: 'purchase',
            productId: product.id,
            productName: product.name,
            productImage: product.image,
            productUrl: `/shop/${product.slug}`,
            productKind,
            locationLabel,
            timeBucket: formatTimeBucket(order.createdAt, nowMs),
            ...(isPromo ? { promoName: 'Sale' } : {}),
            ...(SOCIAL_PROOF_CONFIG.showQuantity && item.quantity > 1
              ? { quantityLabel: `${item.quantity} units` }
              : {}),
          });
          break; // Never emit multiple notices for the same order
        }
      }

      if (notices.length > 0) {
        mode = 'purchases';
      }
    }

    if (notices.length === 0) {
      notices = await buildTruthfulFallbacks();
      mode = notices.length > 0 ? 'fallback' : 'off';
    }

    const result: SocialProofPayload = {
      enabled: notices.length > 0,
      mode,
      config: publicConfig,
      notices,
    };

    cachedPayload = {
      data: result,
      expiresAt: nowMs + CACHE_TTL_MS,
    };

    return result;
  } catch (err) {
    console.error('[social-proof] Failed to load notices:', err);
    return {
      enabled: false,
      mode: 'off',
      config: publicConfig,
      notices: [],
    };
  }
}
