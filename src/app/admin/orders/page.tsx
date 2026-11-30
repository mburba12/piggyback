import { db } from "@/lib/db";
import { formatCents } from "@/lib/pricing";
import { StatusPill } from "@/components/ui";

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const orders = await db.order.findMany({
    include: { requester: true, openRequest: true, trip: { include: { runner: true } }, holding: { include: { ledger: { orderBy: { createdAt: "asc" } } } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const focus = id ? orders.find((o) => o.id === id) : undefined;
  return (
    <>
      <h1>Orders &amp; payments</h1>
      {focus && (
        <div className="card" style={{ maxWidth: 640, margin: "12px 0" }}>
          <h3>Ledger · {focus.productName}</h3>
          <table className="money" style={{ marginTop: 8 }}><tbody>
            {focus.holding?.ledger.map((l) => <tr key={l.id}><td>{l.type.replace("_", " ").toLowerCase()} <span className="muted">— {l.memo}</span></td><td>{formatCents(l.amountCents)}</td></tr>)}
          </tbody></table>
          {!focus.holding && <p className="muted">No payment yet.</p>}
        </div>
      )}
      <table className="data" style={{ marginTop: 12 }}>
        <thead><tr><th>Order</th><th>Requester → Runner</th><th>Status</th><th>Held</th><th>Charged</th><th>Runner</th><th>Fee</th><th>Holding</th></tr></thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id}>
              <td><a href={`/admin/orders?id=${o.id}`}><b>{o.productName ?? (o.trip?.destination ?? o.openRequest?.destination ?? "")}</b></a><div className="muted">{(o.trip?.destination ?? o.openRequest?.destination ?? "")} · {o.kind.toLowerCase()} · {o.createdAt.toLocaleDateString()}</div></td>
              <td>{o.requester.name} → {o.trip?.runner.name ?? "(waiting for runner)"}</td>
              <td><StatusPill status={o.status} /></td>
              <td>{o.holding ? formatCents(o.holding.authorizedCents) : "—"}</td>
              <td>{o.holding?.capturedCents ? formatCents(o.holding.capturedCents) : "—"}</td>
              <td>{formatCents(o.runnerFeeCents)}</td>
              <td>{formatCents(o.platformFeeCents)}</td>
              <td>{o.holding ? <span className="pill">{o.holding.status.toLowerCase()} · {o.holding.provider}</span> : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
