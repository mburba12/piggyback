"use client";
import { useEffect, useRef, useState } from "react";
import type { Stripe, StripeElements } from "@stripe/stripe-js";
import { startPaymentSetupAction } from "@/lib/actions/account";

/**
 * Stripe Payment Element (SetupIntent): the member enters a debit card or links a bank in
 * Stripe's own secure fields. Piggyback's server only ever receives the resulting IDs.
 */
export function PaymentSetup({ publishableKey, returnUrl }: { publishableKey: string; returnUrl: string }) {
  const mount = useRef<HTMLDivElement>(null);
  const [stripe, setStripe] = useState<Stripe | null>(null);
  const [elements, setElements] = useState<StripeElements | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await startPaymentSetupAction();
      if (r.error || !r.clientSecret) return setError(r.error ?? "Couldn't start setup");
      const { loadStripe } = await import("@stripe/stripe-js");
      const s = await loadStripe(publishableKey);
      if (!s || cancelled || !mount.current) return;
      const els = s.elements({ clientSecret: r.clientSecret, appearance: { theme: "stripe", variables: { colorPrimary: "#e0457b", borderRadius: "10px" } } });
      els.create("payment", { layout: "tabs" }).mount(mount.current);
      setStripe(s);
      setElements(els);
    })().catch((e) => setError(e instanceof Error ? e.message : "Couldn't load the payment form"));
    return () => {
      cancelled = true;
    };
  }, [publishableKey]);

  async function save() {
    if (!stripe || !elements) return;
    setBusy(true);
    setError(null);
    const { error } = await stripe.confirmSetup({ elements, confirmParams: { return_url: returnUrl } });
    if (error) setError(error.message ?? "Couldn't save your payment method");
    setBusy(false);
  }

  return (
    <div className="stack">
      {error && <div className="alert error" role="alert">{error}</div>}
      <div ref={mount} style={{ minHeight: 120 }}>{!elements && !error && <p className="muted">Loading secure form…</p>}</div>
      <button type="button" className="btn" onClick={save} disabled={!elements || busy}>{busy ? "Saving…" : "Save payment method"}</button>
    </div>
  );
}
