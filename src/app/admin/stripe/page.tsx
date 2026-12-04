import { stripeClient } from "@/lib/payments/provider";
import { hasAnthropicCredentials } from "@/lib/ai/analyzer";
import { storeRunsOpen } from "@/lib/cards/readiness";

/** What's connected: Stripe products the app uses and the webhook events it needs. */
export default async function StripePage() {
  const s = stripeClient();
  let account: { id: string; charges: boolean; payouts: boolean; caps: Record<string, string> } | null = null;
  let error: string | null = null;
  if (s) {
    try {
      const a = await s.accounts.retrieve();
      account = { id: a.id, charges: !!a.charges_enabled, payouts: !!a.payouts_enabled, caps: (a.capabilities ?? {}) as Record<string, string> };
    } catch (e) {
      error = (e as Error).message;
    }
  }
  const key = process.env.STRIPE_SECRET_KEY ?? "";
  const mode = !key ? "Simulator (no key)" : key.startsWith("sk_live") ? "LIVE" : "Test mode";
  const row = (l: string, v: React.ReactNode) => <tr><td>{l}</td><td>{v}</td></tr>;
  return (
    <>
      <h1>Stripe &amp; services</h1>
      <table className="data" style={{ marginBottom: 20 }}>
        <tbody>
          {row("Mode", <b>{mode}</b>)}
          {row("Publishable key", process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ? "set" : "missing")}
          {row("Webhook secret", process.env.STRIPE_WEBHOOK_SECRET ? "set" : "missing")}
          {account && row("Platform account", `${account.id} · charges ${account.charges ? "on" : "off"} · payouts ${account.payouts ? "on" : "off"}`)}
          {account && row("Card Issuing", account.caps.card_issuing ?? "not requested — apply in the Stripe Dashboard")}
          {row("Store runs", (await storeRunsOpen()) ? <span className="pill ok">open</span> : <span className="pill warn">closed until Card Issuing is active (opens automatically)</span>)}
          {error && row("Stripe API", <span className="pill bad">{error}</span>)}
          {row("Anthropic (receipts, screenshots)", hasAnthropicCredentials() ? "set" : "missing — manual receipt entry, heuristic estimates")}
        </tbody>
      </table>
      <h2>What Piggyback uses</h2>
      <table className="data" style={{ marginBottom: 20 }}>
        <thead><tr><th>Stripe product</th><th>Used for</th></tr></thead>
        <tbody>
          {row("Payments (PaymentIntents, manual capture)", "Customer authorization hold at order time; capture of the real amount at delivery; the rest is released")}
          {row("SetupIntents + Payment Element", "Saving a member's card or bank (Stripe keeps the numbers)")}
          {row("Connect (Express accounts)", "Runner onboarding, identity checks (KYC), weekly and instant payouts")}
          {row("Issuing", "One virtual card per store trip, locked to the store, the trip's total price limit and time")}
          {row("Radar", "Card fraud screening (on by default)")}
        </tbody>
      </table>
      <h2>Webhook</h2>
      <p className="muted">Endpoint: <code>{(process.env.PUBLIC_URL ?? "https://<your-site>") + "/api/webhooks/stripe"}</code>. Events (also listen to Connect events):</p>
      <pre className="card" style={{ whiteSpace: "pre-wrap" }}>{["payment_intent.succeeded", "payment_intent.amount_capturable_updated", "payment_intent.payment_failed", "payment_intent.canceled", "charge.dispute.created", "charge.dispute.closed", "issuing_authorization.request", "issuing_transaction.created", "account.updated", "payout.paid", "payout.failed"].join("\n")}</pre>
    </>
  );
}
