import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripeClient } from "@/lib/payments/provider";
import { db } from "@/lib/db";
import { paymentFailedLater, paymentSucceededLater, recordCardAuthorization, recordChargeback } from "@/lib/orders/service";
import { failPayout } from "@/lib/wallet";
import { payoutsProvider } from "@/lib/payments/payouts";
import { audit } from "@/lib/audit";

/**
 * Stripe webhooks.
 *  - issuing_authorization.request: real-time approve/decline of a runner's card tap
 *    (merchant name + expiry + cap enforced in our code, on top of Stripe spending controls).
 *  - issuing_transaction.created: final captured amount (used for holding capture).
 *  - payment_intent.amount_capturable_updated / canceled: card authorization holds.
 *  - payment_intent.succeeded / payment_failed: bank debits that clear (or bounce) later,
 *    and 3-D Secure finished outside the app.
 *  - charge.dispute.created: chargeback → runner earnings on hold, fraud flag, admin review.
 *  - account.updated: Connect payout account became (un)usable.
 *  - payout.paid / payout.failed: member payouts (on the connected account).
 */
export async function POST(req: Request) {
  const stripe = stripeClient();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return new NextResponse("Stripe not configured", { status: 501 });

  let event: Stripe.Event;
  try {
    // Stripe sends "your account" and "connected accounts" events from two destinations, each with
    // its own signing secret: STRIPE_WEBHOOK_SECRET may hold both, comma-separated.
    const body = await req.text();
    const sig = req.headers.get("stripe-signature") ?? "";
    const secrets = secret.split(",").map((s) => s.trim()).filter(Boolean);
    let found: Stripe.Event | null = null;
    for (const s of secrets) {
      try { found = stripe.webhooks.constructEvent(body, sig, s); break; } catch { /* try the next secret */ }
    }
    if (!found) throw new Error("bad signature");
    event = found;
  } catch {
    return new NextResponse("Bad signature", { status: 400 });
  }

  if (event.type === "issuing_authorization.request") {
    const auth = event.data.object as Stripe.Issuing.Authorization;
    const card = await db.virtualCard.findFirst({ where: { providerRef: auth.card.id } });
    // recordCardAuthorization decides (merchant/expiry/cap) and records approved spend on the order.
    const decision = card
      ? await recordCardAuthorization(card.id, auth.merchant_data.name ?? "", auth.pending_request?.amount ?? auth.amount)
      : { approved: false, reason: "Unknown card" };
    if (decision.approved) await stripe.issuing.authorizations.approve(auth.id);
    else await stripe.issuing.authorizations.decline(auth.id, { metadata: { reason: decision.reason ?? "" } });
  }

  if (event.type === "issuing_transaction.created") {
    const tx = event.data.object as Stripe.Issuing.Transaction;
    const cardId = typeof tx.card === "string" ? tx.card : tx.card.id;
    const card = await db.virtualCard.findFirst({ where: { providerRef: cardId } });
    // Reconcile: the captured amount can differ slightly from the authorization (e.g. tips do not apply in stores, but partial captures can).
    if (card && tx.type === "capture") {
      const orderIds = card.orderId ? [card.orderId] : (await db.order.findMany({ where: { tripId: card.tripId ?? "-", kind: "STORE" }, select: { id: true } })).map((o) => o.id);
      for (const orderId of orderIds) await db.orderEvent.create({ data: { orderId, type: "CARD_CAPTURED", detail: `${tx.merchant_data.name} ${(Math.abs(tx.amount) / 100).toFixed(2)}` } });
    }
  }

  // A card hold that's ready to capture counts as paid (3-D Secure finished outside the app).
  if (event.type === "payment_intent.succeeded" || event.type === "payment_intent.amount_capturable_updated") {
    await paymentSucceededLater((event.data.object as Stripe.PaymentIntent).id);
  }
  // Stripe voids holds that aren't captured within about 7 days. Our own voids happen after the
  // holding is closed, so only an open hold is treated as lost.
  if (event.type === "payment_intent.canceled") {
    const pi = event.data.object as Stripe.PaymentIntent;
    const h = await db.holding.findFirst({ where: { providerRef: pi.id } });
    if (h && h.captureMethod === "MANUAL" && h.status === "CHARGED") await paymentFailedLater(pi.id, "the card authorization expired");
  }
  if (event.type === "payment_intent.payment_failed") {
    const pi = event.data.object as Stripe.PaymentIntent;
    await paymentFailedLater(pi.id, pi.last_payment_error?.message ?? "payment failed");
  }
  if (event.type === "charge.dispute.created") {
    const d = event.data.object as Stripe.Dispute;
    const pi = typeof d.payment_intent === "string" ? d.payment_intent : d.payment_intent?.id;
    if (pi) await recordChargeback(pi, d.id, d.amount, d.reason);
  }
  if (event.type === "charge.dispute.closed") {
    const d = event.data.object as Stripe.Dispute;
    await db.chargeback.updateMany({ where: { providerRef: d.id }, data: { status: d.status === "won" ? "WON" : "LOST" } });
  }
  if (event.type === "account.updated") {
    const acct = event.data.object as Stripe.Account;
    const user = await db.user.findFirst({ where: { stripeAccountId: acct.id } });
    if (user) {
      const st = await payoutsProvider().accountStatus(acct.id);
      await db.user.update({ where: { id: user.id }, data: { payoutsEnabled: st.payoutsEnabled, payoutLabel: st.label ?? user.payoutLabel, instantPayoutsEnabled: st.instantEligible } });
      if (st.payoutsEnabled !== user.payoutsEnabled) await audit("PAYOUT_SETUP", { userId: user.id, detail: st.payoutsEnabled ? "Stripe enabled payouts" : "Stripe disabled payouts" });
    }
  }
  if (event.type === "payout.paid" || event.type === "payout.failed") {
    const po = event.data.object as Stripe.Payout;
    const payoutId = po.metadata?.payoutId;
    const p = payoutId ? await db.payout.findUnique({ where: { id: payoutId } }) : null;
    if (p && event.type === "payout.paid") await db.payout.update({ where: { id: p.id }, data: { status: "PAID", paidAt: new Date() } });
    if (p && event.type === "payout.failed") await failPayout(p.id, po.failure_message ?? "The bank rejected the payout");
  }

  return NextResponse.json({ received: true });
}
