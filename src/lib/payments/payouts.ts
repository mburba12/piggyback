/**
 * Payouts to members (how they get paid). Stripe Connect Express: Stripe collects the bank
 * account or debit card and identity details on its own hosted pages; Piggyback stores only the
 * connected account id. Connected accounts use a manual payout schedule — Piggyback decides when
 * to pay (free every Friday, or instant cash out for a 1% fee).
 */
import Stripe from "stripe";
import { createHash } from "node:crypto";

export interface PayoutProvider {
  readonly name: "stripe" | "simulated";
  ensureAccount(user: { id: string; email: string; stripeAccountId: string | null }): Promise<string>;
  /** Hosted onboarding link (Stripe) — null for the simulator. */
  onboardingUrl(accountId: string, returnUrl: string, refreshUrl: string): Promise<string | null>;
  accountStatus(accountId: string): Promise<{ payoutsEnabled: boolean; label: string | null; instantEligible: boolean }>;
  send(p: { accountId: string; amountCents: number; method: "STANDARD" | "INSTANT"; idempotencyKey: string; payoutId: string }): Promise<{ ref: string; status: "paid" | "processing" }>;
}

const short = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 14);

class SimulatedPayoutProvider implements PayoutProvider {
  readonly name = "simulated" as const;
  async ensureAccount(user: { id: string; stripeAccountId: string | null }) {
    return user.stripeAccountId ?? `acct_sim_${short(user.id)}`;
  }
  async onboardingUrl() {
    return null;
  }
  async accountStatus() {
    return { payoutsEnabled: true, label: null, instantEligible: true };
  }
  async send(p: { idempotencyKey: string }) {
    return { ref: `po_sim_${short(p.idempotencyKey)}`, status: "paid" as const };
  }
}

class StripePayoutProvider implements PayoutProvider {
  readonly name = "stripe" as const;
  constructor(private stripe: Stripe) {}

  async ensureAccount(user: { id: string; email: string; stripeAccountId: string | null }) {
    if (user.stripeAccountId) return user.stripeAccountId;
    const acct = await this.stripe.accounts.create(
      {
        type: "express",
        country: "US",
        email: user.email,
        business_type: "individual",
        capabilities: { transfers: { requested: true } },
        settings: { payouts: { schedule: { interval: "manual" } } },
        metadata: { userId: user.id },
      },
      { idempotencyKey: `connect-${user.id}` },
    );
    return acct.id;
  }
  async onboardingUrl(accountId: string, returnUrl: string, refreshUrl: string) {
    const link = await this.stripe.accountLinks.create({ account: accountId, type: "account_onboarding", return_url: returnUrl, refresh_url: refreshUrl });
    return link.url;
  }
  async accountStatus(accountId: string) {
    const acct = await this.stripe.accounts.retrieve(accountId);
    // Runners are paid to a debit card only (decision 115): a bank-only account doesn't count as set up.
    const card = await this.debitCard(accountId);
    if (!card) return { payoutsEnabled: false, label: null, instantEligible: false };
    const label = `${card.brand} debit •••• ${card.last4}`;
    const instantEligible = (card.available_payout_methods ?? []).includes("instant");
    return { payoutsEnabled: Boolean(acct.payouts_enabled), label, instantEligible };
  }
  private async debitCard(accountId: string) {
    const ext = await this.stripe.accounts.listExternalAccounts(accountId, { object: "card", limit: 10 });
    const cards = ext.data.filter((e): e is Stripe.Card => e.object === "card");
    return cards.find((c) => c.default_for_currency) ?? cards[0] ?? null;
  }
  async send(p: { accountId: string; amountCents: number; method: "STANDARD" | "INSTANT"; idempotencyKey: string; payoutId: string }) {
    // Move the member's earnings from the platform balance to their connected account, then pay out.
    await this.stripe.transfers.create(
      { amount: p.amountCents, currency: "usd", destination: p.accountId, metadata: { payoutId: p.payoutId } },
      { idempotencyKey: `${p.idempotencyKey}-transfer` },
    );
    const card = await this.debitCard(p.accountId);
    if (!card) throw new Error("No debit card on this payout account");
    const po = await this.stripe.payouts.create(
      { amount: p.amountCents, currency: "usd", destination: card.id, method: p.method === "INSTANT" ? "instant" : "standard", metadata: { payoutId: p.payoutId } },
      { stripeAccount: p.accountId, idempotencyKey: `${p.idempotencyKey}-payout` },
    );
    return { ref: po.id, status: po.status === "paid" ? ("paid" as const) : ("processing" as const) };
  }
}

let cached: PayoutProvider | null = null;
export function payoutsProvider(): PayoutProvider {
  if (cached) return cached;
  const key = process.env.STRIPE_SECRET_KEY;
  cached = key ? new StripePayoutProvider(new Stripe(key)) : new SimulatedPayoutProvider();
  return cached;
}
