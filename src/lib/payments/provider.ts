/**
 * Customer payments. The customer pays up front (status PAID) and Piggyback holds the money until
 * delivery is confirmed; unused amounts are refunded automatically at settlement.
 *
 * Stripe handles all sensitive data: card and bank details are entered in Stripe's own Payment
 * Element and never touch Piggyback's servers. Piggyback stores only Stripe IDs plus a display
 * label ("Visa debit •••• 4242").
 *
 * Every charge and refund carries an idempotency key, so a double-tap or retry can never charge
 * twice. The simulator (no STRIPE_SECRET_KEY) behaves the same without moving real money.
 */
import Stripe from "stripe";
import { createHash } from "node:crypto";

export type ChargeStatus = "succeeded" | "processing" | "requires_action" | "failed";
export interface ChargeResult {
  ref: string;
  status: ChargeStatus;
  clientSecret?: string;
  error?: string;
}
export interface SavedMethod {
  paymentMethodId: string;
  type: "CARD" | "BANK";
  label: string;
}

export interface PaymentProvider {
  readonly name: "stripe" | "simulated";
  ensureCustomer(user: { id: string; email: string; name: string; stripeCustomerId: string | null }): Promise<string>;
  /** Stripe: SetupIntent client secret for the Payment Element. Simulator: null. */
  createSetup(customerId: string): Promise<{ clientSecret: string } | null>;
  /** Read the payment method saved by a finished SetupIntent. */
  finishSetup(setupIntentId: string, customerId: string): Promise<SavedMethod>;
  charge(p: { customerId: string; paymentMethodId: string; methodType: "CARD" | "BANK"; amountCents: number; description: string; orderId: string; email: string; idempotencyKey: string; metadata?: Record<string, string> }): Promise<ChargeResult>;
  chargeStatus(ref: string): Promise<ChargeResult>;
  refund(ref: string, amountCents: number, idempotencyKey: string): Promise<string>;
  /** Authorization hold: take `amountCents` (≤ the hold) and release the rest. 0 = void the hold. */
  capture(ref: string, amountCents: number, idempotencyKey: string): Promise<void>;
}

/** Cards get an authorization hold (captured at delivery); bank debits can't be held, so they're charged. */
export const usesHold = (methodType: "CARD" | "BANK") => methodType === "CARD";

const short = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 14);

class SimulatedPaymentProvider implements PaymentProvider {
  readonly name = "simulated" as const;
  async ensureCustomer(user: { id: string; stripeCustomerId: string | null }) {
    return user.stripeCustomerId ?? `cus_sim_${short(user.id)}`;
  }
  async createSetup() {
    return null;
  }
  async finishSetup(): Promise<SavedMethod> {
    throw new Error("The simulator connects test methods directly");
  }
  // Same idempotency key → same charge reference, like Stripe.
  async charge(p: { idempotencyKey: string }) {
    return { ref: `pi_sim_${short(p.idempotencyKey)}`, status: "succeeded" as const };
  }
  async chargeStatus(ref: string): Promise<ChargeResult> {
    return { ref, status: "succeeded" };
  }
  async refund(_ref: string, _amount: number, idempotencyKey: string) {
    return `re_sim_${short(idempotencyKey)}`;
  }
  async capture() {}
}

/** Test payment methods for the simulator — picked from a list, never typed in. */
export const SIMULATED_METHODS = {
  CARD: { paymentMethodId: "pm_sim_debit_4242", type: "CARD" as const, label: "Visa debit •••• 4242 (test)", instant: true },
  CREDIT: { paymentMethodId: "pm_sim_credit_4444", type: "CARD" as const, label: "Mastercard •••• 4444 (test)", instant: false },
  BANK: { paymentMethodId: "pm_sim_bank_6789", type: "BANK" as const, label: "Test Bank checking •••• 6789 (test)", instant: false },
};

function mapStatus(pi: Stripe.PaymentIntent): ChargeStatus {
  if (pi.status === "succeeded" || pi.status === "requires_capture") return "succeeded";
  if (pi.status === "processing") return "processing";
  if (pi.status === "requires_action" || pi.status === "requires_confirmation") return "requires_action";
  return "failed";
}

function labelFor(pm: Stripe.PaymentMethod): SavedMethod {
  if (pm.type === "us_bank_account" && pm.us_bank_account) {
    return { paymentMethodId: pm.id, type: "BANK", label: `${pm.us_bank_account.bank_name ?? "Bank"} •••• ${pm.us_bank_account.last4}` };
  }
  const c = pm.card;
  const brand = c?.brand ? c.brand[0].toUpperCase() + c.brand.slice(1) : "Card";
  return { paymentMethodId: pm.id, type: "CARD", label: `${brand} ${c?.funding === "debit" ? "debit " : ""}•••• ${c?.last4 ?? "????"}` };
}

class StripePaymentProvider implements PaymentProvider {
  readonly name = "stripe" as const;
  constructor(private stripe: Stripe) {}

  async ensureCustomer(user: { id: string; email: string; name: string; stripeCustomerId: string | null }) {
    if (user.stripeCustomerId) return user.stripeCustomerId;
    const c = await this.stripe.customers.create({ email: user.email, name: user.name, metadata: { userId: user.id } }, { idempotencyKey: `customer-${user.id}` });
    return c.id;
  }
  async createSetup(customerId: string) {
    const si = await this.stripe.setupIntents.create({
      customer: customerId,
      payment_method_types: ["card", "us_bank_account"],
      usage: "off_session",
      payment_method_options: { us_bank_account: { verification_method: "automatic" } },
    });
    return { clientSecret: si.client_secret! };
  }
  async finishSetup(setupIntentId: string, customerId: string) {
    const si = await this.stripe.setupIntents.retrieve(setupIntentId, { expand: ["payment_method"] });
    if (si.customer !== customerId) throw new Error("This payment method belongs to another account");
    if (si.status !== "succeeded" || !si.payment_method || typeof si.payment_method === "string") throw new Error("Payment method setup isn't finished yet");
    await this.stripe.customers.update(customerId, { invoice_settings: { default_payment_method: si.payment_method.id } });
    return labelFor(si.payment_method);
  }
  async charge(p: { customerId: string; paymentMethodId: string; methodType: "CARD" | "BANK"; amountCents: number; description: string; orderId: string; email: string; idempotencyKey: string; metadata?: Record<string, string> }) {
    try {
      const pi = await this.stripe.paymentIntents.create(
        {
          amount: p.amountCents,
          currency: "usd",
          customer: p.customerId,
          payment_method: p.paymentMethodId,
          payment_method_types: [p.methodType === "BANK" ? "us_bank_account" : "card"],
          confirm: true,
          // Cards: authorization hold only; the final amount is captured at delivery and the rest released.
          ...(usesHold(p.methodType) ? { capture_method: "manual" as const } : {}),
          // Bank debits use the mandate from setup; cards confirm on-session (3-D Secure is finished in the app).
          ...(p.methodType === "BANK" ? { off_session: true } : { use_stripe_sdk: true }),
          description: p.description,
          receipt_email: p.email,
          metadata: { orderId: p.orderId, ...(p.metadata ?? {}) },
        },
        { idempotencyKey: p.idempotencyKey },
      );
      return { ref: pi.id, status: mapStatus(pi), clientSecret: pi.client_secret ?? undefined };
    } catch (e) {
      const err = e as Stripe.errors.StripeError;
      const ref = (err.payment_intent as Stripe.PaymentIntent | undefined)?.id ?? `failed_${p.idempotencyKey}`;
      return { ref, status: "failed" as const, error: err.message };
    }
  }
  async chargeStatus(ref: string) {
    const pi = await this.stripe.paymentIntents.retrieve(ref);
    return { ref, status: mapStatus(pi), clientSecret: pi.client_secret ?? undefined };
  }
  async refund(ref: string, amountCents: number, idempotencyKey: string) {
    const r = await this.stripe.refunds.create({ payment_intent: ref, amount: amountCents }, { idempotencyKey });
    return r.id;
  }
  async capture(ref: string, amountCents: number, idempotencyKey: string) {
    if (amountCents <= 0) await this.stripe.paymentIntents.cancel(ref, {}, { idempotencyKey });
    else await this.stripe.paymentIntents.capture(ref, { amount_to_capture: amountCents }, { idempotencyKey });
  }
}

let cached: PaymentProvider | null = null;
export function payments(): PaymentProvider {
  if (cached) return cached;
  const key = process.env.STRIPE_SECRET_KEY;
  cached = key ? new StripePaymentProvider(new Stripe(key)) : new SimulatedPaymentProvider();
  return cached;
}

export function stripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  return key ? new Stripe(key) : null;
}

export const stripePublishableKey = () => process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || process.env.STRIPE_PUBLISHABLE_KEY || "";
