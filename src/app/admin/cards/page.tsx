import { db } from "@/lib/db";
import { formatCents } from "@/lib/pricing";
import { freezeCardAction } from "@/lib/actions/admin";

export default async function AdminCards() {
  const cards = await db.virtualCard.findMany({
    include: { trip: { include: { runner: true } }, order: { include: { trip: { include: { runner: true } } } }, authorizations: { orderBy: { createdAt: "desc" } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return (
    <>
      <h1>Virtual cards</h1>
      <p className="muted">One card per store trip, locked to the store, the sum of the trip&apos;s price limits and a time window. (Older cards were per order.)</p>
      <table className="data" style={{ marginTop: 12 }}>
        <thead><tr><th>Card</th><th>Runner</th><th>Merchant lock</th><th>Spent / limit</th><th>Expires</th><th>Authorizations</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {cards.map((c) => (
            <tr key={c.id}>
              <td>•••• {c.last4}<div className="muted">{c.provider}</div></td>
              <td>{(c.trip ?? c.order?.trip)?.runner.name ?? "—"}<div className="muted" style={{ fontSize: 12 }}>{c.tripId ? "trip card" : "order card"}</div></td>
              <td>{c.merchantName}<div className="muted" style={{ fontSize: 12 }}>{c.merchantCategories.replace(/,/g, ", ")}</div></td>
              <td>{formatCents(c.spentCents)} / {formatCents(c.limitCents)}</td>
              <td>{c.expiresAt.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td>
              <td>{c.authorizations.map((a) => <div key={a.id} style={{ fontSize: 12 }}>{a.approved ? "✓" : "✗"} {a.merchantName} {formatCents(a.amountCents)}{a.reason ? ` (${a.reason})` : ""}</div>)}</td>
              <td><span className={`pill ${c.status === "ACTIVE" ? "ok" : ""}`}>{c.status.toLowerCase()}</span></td>
              <td>{c.status === "ACTIVE" && <form action={freezeCardAction.bind(null, c.id)}><button className="btn sm danger">Freeze</button></form>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
