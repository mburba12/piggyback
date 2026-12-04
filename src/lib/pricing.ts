/**
 * Piggyback pricing (decision 121). Pure functions, integer cents everywhere.
 * Two tiers, no markup on items: the buyer reimburses the exact receipt plus a per-order fee.
 *
 * Fast food / drive-thru:  $8.00 flat per order — $5.00 to the driver, $3.00 to Piggyback.
 *                          (The food itself is prepaid in the restaurant's own app.)
 * Grocery / big-box store: receipt + $5.50 driver fee
 *                          + platform fee of $2.50 + 5% of (receipt + $5.50 driver fee).
 *                          The platform fee covers Stripe escrow and card processing.
 */

export const STORE_DRIVER_FEE_CENTS = 550;
export const STORE_PLATFORM_BASE_CENTS = 250;
export const STORE_PLATFORM_RATE = 0.05;
export const FOOD_DRIVER_FEE_CENTS = 500;
export const FOOD_PLATFORM_FEE_CENTS = 300;

/** Store driver fee: flat $5.50 per order (item count doesn't change it). */
export function storeRunnerFeeCents(_itemCount?: number): number {
  return STORE_DRIVER_FEE_CENTS;
}

/** $2.50 + 5% of the whole subtotal: receipt (merchandise incl. tax) + the $5.50 driver fee. */
export function storePlatformFeeCents(receiptCents: number): number {
  return STORE_PLATFORM_BASE_CENTS + Math.round((Math.max(0, receiptCents) + STORE_DRIVER_FEE_CENTS) * STORE_PLATFORM_RATE);
}

/** Food driver fee: flat $5.00 (order size doesn't change it). */
export function restaurantRunnerFeeCents(_largeMeal?: boolean): number {
  return FOOD_DRIVER_FEE_CENTS;
}

export const RESTAURANT_PLATFORM_FEE_CENTS = FOOD_PLATFORM_FEE_CENTS;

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
    // The hold covers the worst case: a receipt at the full cap, with the platform fee on that.
    authorizedTotalCents: params.spendingCapCents + runnerFeeCents + storePlatformFeeCents(params.spendingCapCents),
  };
}

export interface RestaurantQuote {
  runnerFeeCents: number;
  platformFeeCents: number;
  totalCents: number;
}

export function quoteRestaurant(largeMeal = false): RestaurantQuote {
  const runnerFeeCents = restaurantRunnerFeeCents(largeMeal);
  return { runnerFeeCents, platformFeeCents: RESTAURANT_PLATFORM_FEE_CENTS, totalCents: runnerFeeCents + RESTAURANT_PLATFORM_FEE_CENTS };
}

/**
 * Final settlement for a store order: the buyer pays the exact receipt + $5.50 driver fee +
 * the platform fee recomputed on the real receipt. Never more than was held; the rest of the
 * hold is released. (quotedPlatformFeeCents is kept for callers; the receipt decides.)
 */
export function settleStore(params: { actualSpendCents: number; runnerFeeCents: number; quotedPlatformFeeCents: number; authorizedCents: number }) {
  const platformFeeCents = storePlatformFeeCents(params.actualSpendCents);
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
