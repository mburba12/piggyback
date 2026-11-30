/**
 * Piggyback pricing. Pure functions, integer cents everywhere.
 *
 * Store runner fee by item count:  1–3 $4 · 4–8 $6 · 9–15 $8 · 16+ $10 (+$0.50 per item past 16)
 * Store platform fee:               $2 + 5% of merchandise value
 * Restaurant runner fee:            standard $4 · large meal $7 (spec range $6–$8, midpoint)
 * Restaurant platform fee:          $2 flat
 */

export function storeRunnerFeeCents(itemCount: number): number {
  const n = Math.max(1, Math.floor(itemCount));
  if (n <= 3) return 400;
  if (n <= 8) return 600;
  if (n <= 15) return 800;
  return 1000 + (n - 16) * 50;
}

export function storePlatformFeeCents(merchandiseCents: number): number {
  return 200 + Math.round(Math.max(0, merchandiseCents) * 0.05);
}

export function restaurantRunnerFeeCents(largeMeal: boolean): number {
  return largeMeal ? 700 : 400;
}

export const RESTAURANT_PLATFORM_FEE_CENTS = 200;

export const SALES_TAX_ESTIMATE = 0.08;
export const CAP_BUFFER = 0.1;

/**
 * Spending cap authorized on the virtual card. Deterministic policy (not model-chosen):
 * highest plausible shelf price + 10% price-variance buffer + estimated sales tax,
 * rounded up to the whole dollar.
 */
export function spendingCapCents(expectedHighCents: number, screenshotPriceCents?: number | null): number {
  const base = Math.max(expectedHighCents, screenshotPriceCents ?? 0);
  const withBuffer = base * (1 + CAP_BUFFER) * (1 + SALES_TAX_ESTIMATE);
  return Math.ceil(withBuffer / 100) * 100;
}

export interface StoreQuote {
  merchandiseEstCents: number;
  spendingCapCents: number;
  runnerFeeCents: number;
  platformFeeCents: number;
  /** what the requester is told they'll pay at the estimate */
  estimatedTotalCents: number;
  /** what is authorized (held) on their payment method */
  authorizedTotalCents: number;
}

export function quoteStore(params: { merchandiseEstCents: number; spendingCapCents: number; itemCount: number }): StoreQuote {
  const runnerFeeCents = storeRunnerFeeCents(params.itemCount);
  const platformFeeCents = storePlatformFeeCents(params.merchandiseEstCents);
  return {
    merchandiseEstCents: params.merchandiseEstCents,
    spendingCapCents: params.spendingCapCents,
    runnerFeeCents,
    platformFeeCents,
    estimatedTotalCents: params.merchandiseEstCents + runnerFeeCents + platformFeeCents,
    authorizedTotalCents: params.spendingCapCents + runnerFeeCents + platformFeeCents,
  };
}

export interface RestaurantQuote {
  runnerFeeCents: number;
  platformFeeCents: number;
  totalCents: number;
}

export function quoteRestaurant(largeMeal: boolean): RestaurantQuote {
  const runnerFeeCents = restaurantRunnerFeeCents(largeMeal);
  return { runnerFeeCents, platformFeeCents: RESTAURANT_PLATFORM_FEE_CENTS, totalCents: runnerFeeCents + RESTAURANT_PLATFORM_FEE_CENTS };
}

/**
 * Final settlement for a store order. Platform fee is recomputed on actual merchandise
 * spend (never higher than quoted). Requester is charged spend + fees; the rest of the
 * authorization is released.
 */
export function settleStore(params: { actualSpendCents: number; runnerFeeCents: number; quotedPlatformFeeCents: number; authorizedCents: number }) {
  const platformFeeCents = Math.min(params.quotedPlatformFeeCents, storePlatformFeeCents(params.actualSpendCents));
  const captureCents = Math.min(params.authorizedCents, params.actualSpendCents + params.runnerFeeCents + platformFeeCents);
  return {
    captureCents,
    releaseCents: params.authorizedCents - captureCents,
    runnerPayoutCents: params.runnerFeeCents,
    platformFeeCents,
    merchantSpendCents: params.actualSpendCents,
  };
}

export function formatCents(cents: number): string {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}
