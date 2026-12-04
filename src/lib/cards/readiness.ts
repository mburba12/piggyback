import { stripeClient } from "@/lib/payments/provider";

/**
 * Store runs need a virtual Trip Card, so they stay closed until Stripe turns on Card Issuing for
 * the platform account. They open automatically the moment the `card_issuing` capability is
 * "active" — no deploy or setting needed. Fast-food runs don't use cards and are never affected.
 *
 * No Stripe key (local dev / demo): the card simulator is used, so store runs are open.
 * STORE_RUNS=open|closed in the environment overrides the check (e.g. to pause store runs).
 */
export const STORE_RUNS_CLOSED_MESSAGE = "Store runs open soon. We're finishing card setup with our payment partner. Fast-food runs work now.";

const TTL_MS = 5 * 60_000;
let cache: { ready: boolean; at: number } | null = null;

export async function storeRunsOpen(now = Date.now()): Promise<boolean> {
  const override = process.env.STORE_RUNS?.toLowerCase();
  if (override === "open") return true;
  if (override === "closed") return false;
  const stripe = stripeClient();
  if (!stripe) return true;
  if (cache && now - cache.at < TTL_MS) return cache.ready;
  try {
    const account = await stripe.accounts.retrieve();
    const ready = (account.capabilities as Record<string, string> | undefined)?.card_issuing === "active";
    cache = { ready, at: now };
    return ready;
  } catch (err) {
    console.error("[issuing] could not check card_issuing capability:", err);
    return cache?.ready ?? false;
  }
}

/** For tests. */
export function resetStoreRunsCache() {
  cache = null;
}
