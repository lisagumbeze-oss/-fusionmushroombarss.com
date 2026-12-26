export interface SpendSaveTier {
  id: string;
  minSpend: number;
  discountAmount: number;
  label: string;
}

export interface SeasonalPromoConfig {
  enabled: boolean; // Master kill switch
  campaignId: string;
  name: string;
  shortName: string;
  occasion: string;
  tagline: string;
  badgeText: string;
  startIso: string;
  endIso: string;
  timezoneLabel: string;
  freeShippingThreshold: number;
  standardFreeShippingThreshold: number;
  spendSaveTiers: SpendSaveTier[];
  nextOccasionTeaser: string;
  utmCampaign: string;
}

export const ACTIVE_SEASONAL_PROMO: SeasonalPromoConfig = {
  enabled: true,
  campaignId: 'winter-reset-2026',
  name: 'New Year Wellness Reset',
  shortName: 'Winter Deals',
  occasion: 'Boxing Day & New Year Week',
  tagline: 'Save $15 on $120+ or $35 on $220+ automatically — plus free shipping over $200.',
  badgeText: 'Winter Reset Offer',
  startIso: '2026-12-26T00:00:00-08:00',
  endIso: '2027-01-07T23:59:59-08:00',
  timezoneLabel: 'PST',
  freeShippingThreshold: 200,
  standardFreeShippingThreshold: 300,
  spendSaveTiers: [
    { id: 'spend-120', minSpend: 120, discountAmount: 15, label: 'Save $15 on $120+' },
    { id: 'spend-220', minSpend: 220, discountAmount: 35, label: 'Save $35 on $220+' },
  ],
  nextOccasionTeaser: "Valentine's Day Artisanal Chocolate Event (launching February 6, 2027)",
  utmCampaign: 'winter_reset_2026',
};

export function isSeasonalPromoActive(now: Date = new Date()): boolean {
  if (!ACTIVE_SEASONAL_PROMO.enabled) return false;
  const ts = now.getTime();
  const start = new Date(ACTIVE_SEASONAL_PROMO.startIso).getTime();
  const end = new Date(ACTIVE_SEASONAL_PROMO.endIso).getTime();
  return ts >= start && ts <= end;
}

export function getFreeShippingThreshold(now: Date = new Date()): number {
  return isSeasonalPromoActive(now)
    ? ACTIVE_SEASONAL_PROMO.freeShippingThreshold
    : ACTIVE_SEASONAL_PROMO.standardFreeShippingThreshold;
}

export interface SeasonalDiscountResult {
  active: boolean;
  discountAmount: number;
  appliedTier: SpendSaveTier | null;
  nextTier: { tier: SpendSaveTier; amountNeeded: number } | null;
  freeShippingThreshold: number;
  freeShippingGap: number;
  freeShippingUnlocked: boolean;
}

export function evaluateSeasonalPromo(
  subtotal: number,
  now: Date = new Date()
): SeasonalDiscountResult {
  const active = isSeasonalPromoActive(now);
  const freeShippingThreshold = getFreeShippingThreshold(now);
  const safeSub = Math.max(0, Number(subtotal) || 0);

  if (!active) {
    return {
      active: false,
      discountAmount: 0,
      appliedTier: null,
      nextTier: null,
      freeShippingThreshold,
      freeShippingGap: safeSub > 0 && safeSub < freeShippingThreshold ? Number((freeShippingThreshold - safeSub).toFixed(2)) : 0,
      freeShippingUnlocked: safeSub >= freeShippingThreshold,
    };
  }

  let appliedTier: SpendSaveTier | null = null;
  let nextTier: { tier: SpendSaveTier; amountNeeded: number } | null = null;

  for (const tier of ACTIVE_SEASONAL_PROMO.spendSaveTiers) {
    if (safeSub >= tier.minSpend) {
      appliedTier = tier;
    } else if (!nextTier) {
      nextTier = {
        tier,
        amountNeeded: Number((tier.minSpend - safeSub).toFixed(2)),
      };
    }
  }

  const discountAmount = appliedTier ? appliedTier.discountAmount : 0;
  const afterDiscount = Math.max(0, safeSub - discountAmount);
  const freeShippingUnlocked = safeSub >= freeShippingThreshold || afterDiscount >= freeShippingThreshold;
  const freeShippingGap =
    safeSub > 0 && !freeShippingUnlocked
      ? Number((freeShippingThreshold - safeSub).toFixed(2))
      : 0;

  return {
    active: true,
    discountAmount,
    appliedTier,
    nextTier,
    freeShippingThreshold,
    freeShippingGap,
    freeShippingUnlocked,
  };
}
