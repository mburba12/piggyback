import Link from "next/link";
import { headers } from "next/headers";
import { requireUser } from "@/lib/auth";
import { payments, stripePublishableKey } from "@/lib/payments/provider";
import { paymentConnected } from "@/lib/account";
import { ActionForm, Submit } from "@/components/ActionForm";
import { PaymentSetup } from "@/components/PaymentSetup";
import { connectTestPaymentAction, startPayoutOnboardingAction } from "@/lib/actions/account";

/**
 * Connect a payment account: one step that sets up how you PAY (debit card or bank) and how you
 * GET PAID (payouts). Required before ordering or accepting runs. Piggyback stores only Stripe IDs.
 */
export default async function ConnectPaymentPage({ searchParams }: { searchParams: Promise<{ welcome?: string; next?: string; saved?: string; error?: string }> }) {
  const { welcome, next, saved, error } = await searchParams;
  const me = await requireUser();
  const simulated = payments().name === "simulated";
  const connected = paymentConnected(me);
  const h = await headers();
  const origin = process.env.PUBLIC_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const safeNext = next && /^\/(?!\/)[\w\-/?=&.]*$/.test(next) ? next : undefined;

  return (
    <div className="screen">
      {!welcome && <Link href="/wallet" className="back">‹ Earnings</Link>}
      <h1>{welcome ? "You're verified! One more step" : "Payment account"}</h1>
      <p className="muted">
        Save a <b>debit or credit card</b> (or bank) to pay for orders, and a <b>debit card</b> to get paid for runs — runner earnings always go to a debit card.
        You can browse without one, but you need it to order or accept runs.
      </p>

      <div className="card security-note">
        🔒 Card and bank details go straight to <b>our payment processor</b>. Piggyback never sees or stores card numbers, CVV, bank or routing numbers, or SSNs — only a reference ID and the last 4 digits.
      </div>

      {saved && <div className="alert ok">Payment method saved.</div>}
      {error && <div className="alert error">{error === "payout" ? "Payout setup isn't finished yet. Continue setup to finish." : "That didn't finish. Please try again."}</div>}

      {connected && (
        <div className="card">
          <div className="row between"><span className="muted">Pay with</span><b>{me.paymentMethodLabel}</b></div>
          <div className="row between" style={{ marginTop: 6 }}><span className="muted">Get paid to</span><b>{me.payoutLabel}</b></div>
          <div className="row between" style={{ marginTop: 6 }}><span className="muted">Instant cash out</span><b>{me.instantPayoutsEnabled ? "Available" : "Not offered by this card"}</b></div>
        </div>
      )}

      {simulated ? (
        <div className="card">
          <h3>{connected ? "Change payment account" : "Choose a payment account"}</h3>
          <p className="muted" style={{ marginTop: 0 }}>Test mode — no real money moves. Pick a test account (nothing to type):</p>
          <ActionForm action={connectTestPaymentAction} hidden={safeNext ? { next: safeNext } : undefined} className="stack">
            <label className="choice">
              <input type="radio" name="method" value="CARD" defaultChecked />
              <span><b>Debit card</b> · Visa debit •••• 4242 (test)<br /><small className="muted">Pay with it and get paid to it. Instant cash out available.</small></span>
            </label>
            <label className="choice">
              <input type="radio" name="method" value="CREDIT" />
              <span><b>Credit card</b> · Mastercard •••• 4444 (test)<br /><small className="muted">Pay with it. Earnings go to the test debit card.</small></span>
            </label>
            <label className="choice">
              <input type="radio" name="method" value="BANK" />
              <span><b>Bank account</b> · Test Bank checking •••• 6789 (test)<br /><small className="muted">Pay with it. Earnings go to the test debit card.</small></span>
            </label>
            <Submit pendingText="Connecting…">{connected ? "Switch account" : "Connect"}</Submit>
          </ActionForm>
        </div>
      ) : (
        <>
          <div className="card">
            <h3>1 · How you pay</h3>
            <p className="muted" style={{ marginTop: 0 }}>Debit card, credit card, or bank account. Saved securely by our payment processor for your next order.</p>
            {me.paymentMethodId && !saved ? <p className="muted">Saved: {me.paymentMethodLabel}. Add a new one below to replace it.</p> : null}
            <PaymentSetup publishableKey={stripePublishableKey()} returnUrl={`${origin}/api/payment/setup-return`} />
          </div>
          <div className="card">
            <h3>2 · How you get paid</h3>
            <p className="muted" style={{ marginTop: 0 }}>Our payment processor verifies your identity, then you add the <b>debit card</b> your earnings go to (about 2 minutes). Bank accounts can&apos;t receive runner pay.</p>
            {me.payoutsEnabled ? <p><b>✓ Payouts on</b> · {me.payoutLabel}</p> : null}
            <form action={startPayoutOnboardingAction}><button className="btn secondary">{me.payoutsEnabled ? "Update payout details" : "Set up payouts"}</button></form>
          </div>
        </>
      )}

      {welcome && !connected && (
        <p style={{ textAlign: "center" }}><Link href="/home" className="muted">Skip for now — just browse</Link></p>
      )}
      {connected && safeNext && <Link href={safeNext} className="btn">Continue</Link>}
    </div>
  );
}
