"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { payOrderAction } from "@/lib/actions/member";

/**
 * Charges the saved payment method now. If the bank asks for 3-D Secure, Stripe's own window
 * opens (card details never touch Piggyback). The button locks while working, and the server
 * uses an idempotency key, so a double-tap can't charge twice.
 */
export function PayButton({ orderId, label, methodLabel, publishableKey }: { orderId: string; label: string; methodLabel: string | null; publishableKey: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);

  async function pay() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      let r = await payOrderAction(orderId);
      if (r.clientSecret) {
        if (!publishableKey) throw new Error("Your bank needs to confirm this payment, but card payments aren't set up yet.");
        const { loadStripe } = await import("@stripe/stripe-js");
        const stripe = await loadStripe(publishableKey);
        if (!stripe) throw new Error("Couldn't load the payment form");
        const res = await stripe.handleNextAction({ clientSecret: r.clientSecret });
        if (res.error) throw new Error(res.error.message ?? "Your bank didn't confirm the payment");
        r = await payOrderAction(orderId, true);
      }
      if (r.error) throw new Error(r.error);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment failed");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 6 }}>
      {error && <div className="alert error" role="alert">{error}</div>}
      <button type="button" className="btn" onClick={pay} disabled={busy}>{busy ? "Paying…" : label}</button>
      {methodLabel && <small className="muted" style={{ textAlign: "center" }}>Charged to {methodLabel} · <a href="/wallet/connect">change</a></small>}
    </div>
  );
}
