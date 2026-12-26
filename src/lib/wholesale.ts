export interface WholesaleTier {
  id: string;
  name: string;
  minQty: number;
  maxQty: number | null;
  discountPercent: number; // e.g., 10 = 10% off retail
  badge?: 'popular' | 'best';
  perks?: string;
}

export interface WholesaleProductInput {
  id: string;
  slug?: string;
  name: string;
  price: number; // current effective retail price in USD
  regularPrice?: number | null;
  category?: string;
  weight?: string | null;
  dosage?: string | null;
  stock?: number;
  image?: string;
  isActive?: boolean;
  wholesaleOptOut?: boolean;
}

export interface WholesaleLineResult {
  productId: string;
  slug: string;
  name: string;
  category: string;
  weight: string | null;
  dosage: string | null;
  image: string;
  stock: number;
  quantity: number;
  retailUnitPrice: number;
  appliedTier: WholesaleTier;
  discountPercent: number;
  unitPrice: number;
  unitSavings: number;
  retailLineTotal: number;
  lineTotal: number;
  lineSavings: number;
}

export interface WholesaleOrderSummary {
  lines: WholesaleLineResult[];
  totalUnits: number;
  appliedTier: WholesaleTier;
  nextTier: { tier: WholesaleTier; unitsNeeded: number } | null;
  meetsMoq: boolean;
  retailSubtotal: number;
  tierSavings: number;
  netSubtotal: number;
  freeShippingUnlocked: boolean;
  estimatedShipping: number | null;
  grandTotal: number;
  currency: string;
}

export const WHOLESALE_TIERS: WholesaleTier[] = [
  { id: 'retail', name: 'Retail', minQty: 1, maxQty: 5, discountPercent: 0 },
  { id: 'bulk-1', name: 'Bulk 1', minQty: 6, maxQty: 11, discountPercent: 10 },
  { id: 'bulk-2', name: 'Bulk 2', minQty: 12, maxQty: 24, discountPercent: 15 },
  {
    id: 'bulk-3',
    name: 'Bulk 3',
    minQty: 25,
    maxQty: 49,
    discountPercent: 20,
    badge: 'popular',
    perks: 'Free priority shipping',
  },
  {
    id: 'bulk-4',
    name: 'Bulk 4',
    minQty: 50,
    maxQty: 99,
    discountPercent: 25,
    perks: 'Free priority shipping + dedicated support',
  },
  {
    id: 'bulk-5',
    name: 'Bulk 5',
    minQty: 100,
    maxQty: null,
    discountPercent: 30,
    badge: 'best',
    perks: 'Free priority shipping + priority dispatch',
  },
];

export const WHOLESALE_CONFIG = {
  enabled: true,
  moq: 6,
  topDiscountPercent: 30,
  tierCountingMode: 'wholeCart' as 'perProduct' | 'perCategory' | 'wholeCart',
  freeShippingMinUnits: 25, // Bulk 3+ gets free shipping
  freeShippingRetailThreshold: 300,
  stackCouponsWithBulk: false,
  stackWithSale: false,
  invoiceValidityDays: 7,
  currency: 'USD',
  seller: {
    brandName: 'Fusion Mushroom Bars',
    legalName: 'Official Fusion Mushroom Bars',
    address: '6736 S Sherbourne Dr, Los Angeles, CA 90056, USA',
    email: 'sales@fusionmushroombarss.com',
    website: 'https://fusionmushroombarss.com',
  },
};

export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return Number((cents / 100).toFixed(2));
}

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: WHOLESALE_CONFIG.currency,
  }).format(amount);
}

export function isWholesaleEligible(product: Pick<WholesaleProductInput, 'isActive' | 'wholesaleOptOut' | 'price'>): boolean {
  if (product.isActive === false) return false;
  if (product.wholesaleOptOut) return false;
  return product.price > 0;
}

export function getTiers(_product?: WholesaleProductInput): WholesaleTier[] {
  return WHOLESALE_TIERS;
}

export function getTierForQty(qty: number, product?: WholesaleProductInput): WholesaleTier {
  const tiers = getTiers(product);
  const safeQty = Math.max(0, Math.floor(qty));
  let matched = tiers[0];
  for (const tier of tiers) {
    if (safeQty >= tier.minQty && (tier.maxQty === null || safeQty <= tier.maxQty)) {
      matched = tier;
    }
  }
  return matched;
}

export function getUnitPriceCents(product: WholesaleProductInput, effectiveQty: number): number {
  const retailCents = toCents(product.price);
  if (!isWholesaleEligible(product) || effectiveQty < WHOLESALE_CONFIG.moq) {
    return retailCents;
  }
  const tier = getTierForQty(effectiveQty, product);
  if (tier.discountPercent <= 0) return retailCents;
  return Math.round((retailCents * (100 - tier.discountPercent)) / 100);
}

export function getUnitPrice(product: WholesaleProductInput, effectiveQty: number): number {
  return fromCents(getUnitPriceCents(product, effectiveQty));
}

export function getNextTier(
  product: WholesaleProductInput | undefined,
  currentQty: number
): { tier: WholesaleTier; unitsNeeded: number } | null {
  const tiers = getTiers(product);
  const safeQty = Math.max(0, Math.floor(currentQty));
  for (const tier of tiers) {
    if (tier.minQty > safeQty && tier.discountPercent > 0) {
      return { tier, unitsNeeded: tier.minQty - safeQty };
    }
  }
  return null;
}

export function getLineTotal(product: WholesaleProductInput, qty: number, countingQty?: number): number {
  const safeQty = Math.max(0, Math.floor(qty));
  const unitCents = getUnitPriceCents(product, countingQty ?? safeQty);
  return fromCents(unitCents * safeQty);
}

/**
 * Single source of truth for calculating a full wholesale or mixed cart order.
 * Always uses integer cents to prevent floating-point drift.
 */
export function calculateWholesaleOrder(
  entries: Array<{ product: WholesaleProductInput; quantity: number }>
): WholesaleOrderSummary {
  const validEntries = entries
    .map((e) => ({ product: e.product, quantity: Math.max(0, Math.floor(e.quantity)) }))
    .filter((e) => e.quantity > 0 && isWholesaleEligible(e.product));

  const totalUnits = validEntries.reduce((sum, e) => sum + e.quantity, 0);
  const appliedCartTier = getTierForQty(totalUnits);
  const nextTier = getNextTier(undefined, totalUnits);

  let retailSubtotalCents = 0;
  let netSubtotalCents = 0;

  const lines: WholesaleLineResult[] = validEntries.map(({ product, quantity }) => {
    const countingQty =
      WHOLESALE_CONFIG.tierCountingMode === 'wholeCart' ? totalUnits : quantity;
    const tier = getTierForQty(countingQty, product);
    const retailCents = toCents(product.price);
    const unitCents = getUnitPriceCents(product, countingQty);
    const unitSavingsCents = Math.max(0, retailCents - unitCents);

    const retailLineCents = retailCents * quantity;
    const lineTotalCents = unitCents * quantity;
    const lineSavingsCents = retailLineCents - lineTotalCents;

    retailSubtotalCents += retailLineCents;
    netSubtotalCents += lineTotalCents;

    return {
      productId: product.id,
      slug: product.slug || product.id,
      name: product.name,
      category: product.category || 'General',
      weight: product.weight ?? null,
      dosage: product.dosage ?? null,
      image: product.image || '',
      stock: product.stock ?? 100,
      quantity,
      retailUnitPrice: fromCents(retailCents),
      appliedTier: tier,
      discountPercent: tier.discountPercent,
      unitPrice: fromCents(unitCents),
      unitSavings: fromCents(unitSavingsCents),
      retailLineTotal: fromCents(retailLineCents),
      lineTotal: fromCents(lineTotalCents),
      lineSavings: fromCents(lineSavingsCents),
    };
  });

  const tierSavingsCents = Math.max(0, retailSubtotalCents - netSubtotalCents);
  const netSubtotal = fromCents(netSubtotalCents);
  const freeShippingUnlocked =
    totalUnits >= WHOLESALE_CONFIG.freeShippingMinUnits ||
    netSubtotal >= WHOLESALE_CONFIG.freeShippingRetailThreshold;
  const estimatedShipping = totalUnits === 0 ? 0 : freeShippingUnlocked ? 0 : 15;
  const grandTotal = fromCents(netSubtotalCents + toCents(estimatedShipping));

  return {
    lines,
    totalUnits,
    appliedTier: appliedCartTier,
    nextTier,
    meetsMoq: totalUnits >= WHOLESALE_CONFIG.moq,
    retailSubtotal: fromCents(retailSubtotalCents),
    tierSavings: fromCents(tierSavingsCents),
    netSubtotal,
    freeShippingUnlocked,
    estimatedShipping,
    grandTotal,
    currency: WHOLESALE_CONFIG.currency,
  };
}
