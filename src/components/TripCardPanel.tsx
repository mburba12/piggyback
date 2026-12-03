import { db } from "@/lib/db";
import { formatCents } from "@/lib/pricing";
import { ActionForm, Submit } from "@/components/ActionForm";
import { tripAction } from "@/lib/actions/member";

/** Runner's trip card, test tap-to-pay, and the receipt form (one per store trip). */
export async function TripCardPanel({ tripId }: { tripId: string }) {
  const [card, orders, receipt] = await Promise.all([
    db.virtualCard.findUnique({ where: { tripId }, include: { authorizations: { orderBy: { createdAt: "desc" } } } }),
    db.order.findMany({ where: { tripId, kind: "STORE", status: { notIn: ["AWAITING_PAYMENT", "CANCELLED", "REFUNDED"] } }, include: { requester: true }, orderBy: { createdAt: "asc" } }),
    db.receipt.findFirst({ where: { tripId, status: { not: "REJECTED" } }, orderBy: { createdAt: "desc" } }),
  ]);
  if (!card) return null;
  const found = orders.filter((o) => ["FOUND", "ALT_APPROVED"].includes(o.status));
  const waiting = orders.filter((o) => ["SHOPPING", "ALT_PROPOSED"].includes(o.status));
  const hidden = { tripId };
  return (
    <div className="stack" style={{ marginTop: 12 }}>
      {card.status === "ACTIVE" && (
        <>
          <div className="vcard">
            <div className="row between"><b>Piggyback trip card</b><span style={{ fontSize: 13 }}>{card.provider === "simulated" ? "TEST CARD" : "VIRTUAL"}</span></div>
            <div className="num">•••• •••• •••• {card.last4}</div>
            <div className="row between" style={{ fontSize: 13 }}>
              <span>{card.merchantName} only · max {formatCents(card.limitCents)}</span>
              <span>until {card.expiresAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>
            </div>
          </div>
          <p className="muted">One card for everyone on this trip. Put all the found items in one checkout and tap once. Add it to Apple Pay or Google Pay; it only works at {card.merchantName}, up to the limit, until it expires.</p>
        </>
      )}
      {card.status === "ACTIVE" && card.provider === "simulated" && found.length > 0 && card.spentCents === 0 && (
        <ActionForm action={tripAction} hidden={{ ...hidden, op: "cardPurchase" }}>
          <div className="alert info">Test mode: simulate the tap-to-pay at the register.</div>
          <div className="grid2">
            <label className="field"><span>Merchant</span><input name="merchant" defaultValue={`${card.merchantName.toUpperCase()} #1123`} /></label>
            <label className="field"><span>Total ($)</span><input name="amount" type="number" step="0.01" inputMode="decimal" defaultValue={((found.reduce((s, o) => s + (o.alternativePriceCents ?? Math.round(((o.expectedLowCents ?? 0) + (o.expectedHighCents ?? 0)) / 2) * o.itemCount), 0) * 1.08) / 100).toFixed(2)} /></label>
          </div>
          <Submit className="btn secondary">Tap card to pay</Submit>
        </ActionForm>
      )}
      {card.authorizations.length > 0 && (
        <div className="card">
          <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Card activity</div>
          {card.authorizations.map((a) => (
            <div key={a.id} className="row between" style={{ fontSize: 14 }}>
              <span>{a.merchantName}</span>
              <span className={a.approved ? "" : "muted"}>{a.approved ? formatCents(a.amountCents) : `Declined — ${a.reason}`}</span>
            </div>
          ))}
        </div>
      )}
      {receipt ? (
        <p className="muted">Receipt {formatCents(receipt.totalCents)} uploaded{receipt.status === "FLAGGED" ? " — flagged for admin review" : " ✓"}. Mark each order “Back and ready”.</p>
      ) : card.spentCents > 0 && (
        waiting.length ? (
          <p className="muted">Finish every order (found / not found, alternatives answered) before uploading the receipt.</p>
        ) : (
          <ActionForm action={tripAction} hidden={{ ...hidden, op: "receipt" }}>
            <h3 style={{ margin: 0 }}>Receipt</h3>
            <label className="field"><span>Receipt photo</span><input type="file" name="receipt" accept="image/*" capture="environment" /></label>
            <div className="grid2">
              <label className="field"><span>Total ($)</span><input name="total" type="number" step="0.01" min="0" inputMode="decimal" placeholder="read from photo" /></label>
              <label className="field"><span>Tax ($)</span><input name="tax" type="number" step="0.01" min="0" inputMode="decimal" placeholder="read from photo" /></label>
            </div>
            {found.length > 1 && (
              <details>
                <summary className="muted">Item price per customer (optional — otherwise read from the receipt)</summary>
                {found.map((o) => (
                  <label key={o.id} className="field"><span>{o.requester.name.split(" ")[0]}: {o.alternativeText ?? o.productName} ($, before tax)</span><input name={`item_${o.id}`} type="number" step="0.01" min="0" inputMode="decimal" /></label>
                ))}
              </details>
            )}
            <Submit className="btn" pendingText="Reading receipt…">Upload receipt</Submit>
          </ActionForm>
        )
      )}
    </div>
  );
}
