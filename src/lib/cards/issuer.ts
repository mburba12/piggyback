/**
 * Virtual card issuing. One card per store trip: merchant-restricted, limited to the sum of
 * the trip's order caps (lowered when an order drops out), and time-limited. Runner adds it to Apple Pay / Google Pay.
 *
 * Expiry and merchant-name checks are enforced in `authorizeCardSpend` (called from the
 * Stripe `issuing_authorization.request` webhook in production, or the simulator in dev).
 */
import Stripe from "stripe";
import { randomBytes, randomInt } from "node:crypto";
import { STORES } from "../constants";

export interface IssuedCard {
  ref: string;
  last4: string;
  categories: string[];
}

export interface CardIssuer {
  readonly name: "stripe_issuing" | "simulated";
  issue(params: { tripId: string; runnerName: string; runnerEmail: string; merchant: string; limitCents: number; expiresAt: Date }): Promise<IssuedCard>;
  setLimit(ref: string, limitCents: number): Promise<void>;
  cancel(ref: string): Promise<void>;
}

export function categoriesFor(merchant: string): string[] {
  return STORES[merchant]?.categories ?? ["miscellaneous_general_merchandise"];
}

class SimulatedCardIssuer implements CardIssuer {
  readonly name = "simulated" as const;
  async issue(p: { merchant: string }) {
    return {
      ref: `ic_sim_${randomBytes(8).toString("hex")}`,
      last4: String(randomInt(0, 10000)).padStart(4, "0"),
      categories: categoriesFor(p.merchant),
    };
  }
  async setLimit() {}
  async cancel() {}
}

class StripeIssuingCardIssuer implements CardIssuer {
  readonly name = "stripe_issuing" as const;
  constructor(private stripe: Stripe) {}

  async issue(p: { tripId: string; runnerName: string; runnerEmail: string; merchant: string; limitCents: number }) {
    // One cardholder per runner, reused across trips.
    const found = await this.stripe.issuing.cardholders.list({ email: p.runnerEmail, status: "active", limit: 1 });
    const holder = found.data[0] ?? await this.stripe.issuing.cardholders.create({
      type: "individual",
      name: p.runnerName,
      email: p.runnerEmail,
      billing: { address: { line1: "2422 Shade Grove Drive", city: "Flushing", state: "MI", postal_code: "48433", country: "US" } },
      metadata: { purpose: "piggyback_runner" },
    });
    const categories = categoriesFor(p.merchant);
    const card = await this.stripe.issuing.cards.create({
      cardholder: holder.id,
      currency: "usd",
      type: "virtual",
      status: "active",
      metadata: { tripId: p.tripId, merchant: p.merchant },
      spending_controls: {
        allowed_categories: categories as Stripe.Issuing.CardCreateParams.SpendingControls.AllowedCategory[],
        spending_limits: [
          { amount: p.limitCents, interval: "per_authorization" },
          { amount: p.limitCents, interval: "all_time" },
        ],
      },
    });
    return { ref: card.id, last4: card.last4, categories };
  }

  async setLimit(ref: string, limitCents: number) {
    await this.stripe.issuing.cards.update(ref, {
      spending_controls: { spending_limits: [{ amount: Math.max(limitCents, 1), interval: "per_authorization" }, { amount: Math.max(limitCents, 1), interval: "all_time" }] },
    });
  }

  async cancel(ref: string) {
    await this.stripe.issuing.cards.update(ref, { status: "canceled" });
  }
}

let cached: CardIssuer | null = null;
export function cardIssuer(): CardIssuer {
  if (cached) return cached;
  const key = process.env.STRIPE_SECRET_KEY;
  cached = key ? new StripeIssuingCardIssuer(new Stripe(key)) : new SimulatedCardIssuer();
  return cached;
}

/** Authorization decision shared by the webhook and simulator. */
export function decideAuthorization(card: { status: string; merchantName: string; limitCents: number; spentCents: number; expiresAt: Date }, attempt: { merchantName: string; amountCents: number }, now = new Date()) {
  if (card.status !== "ACTIVE") return { approved: false, reason: "Card is not active" };
  if (now > card.expiresAt) return { approved: false, reason: "Card expired" };
  const want = card.merchantName.toLowerCase().replace(/[^a-z]/g, "");
  const got = attempt.merchantName.toLowerCase().replace(/[^a-z]/g, "");
  if (!got.includes(want)) return { approved: false, reason: `Merchant must be ${card.merchantName}` };
  if (card.spentCents + attempt.amountCents > card.limitCents) return { approved: false, reason: "Over spending limit" };
  return { approved: true, reason: null };
}
