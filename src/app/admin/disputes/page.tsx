import Link from "next/link";
import { db } from "@/lib/db";
import { formatCents } from "@/lib/pricing";
import { ActionForm, Submit } from "@/components/ActionForm";
import { resolveDisputeAction } from "@/lib/actions/admin";
import { StatusPill } from "@/components/ui";

export default async function AdminDisputes() {
  const disputes = await db.dispute.findMany({
    include: { order: { include: { requester: true, trip: { include: { runner: true } }, holding: true } } },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 200,
  });
  const openers = new Map((await db.user.findMany({ where: { id: { in: disputes.map((d) => d.openedById) } } })).map((u) => [u.id, u.name]));
  return (
    <>
      <h1>Disputes</h1>
      {disputes.length === 0 && <p className="muted">No disputes.</p>}
      {disputes.map((d) => (
        <div key={d.id} className="card" style={{ maxWidth: 760 }}>
          <div className="row between">
            <div>
              <h3><Link href={`/admin/orders?id=${d.orderId}`}>{d.order.productName ?? (d.order.trip?.destination ?? "request")}</Link></h3>
              <div className="muted">{d.order.requester.name} (requester) ↔ {d.order.trip?.runner.name ?? "no runner yet"} (runner) · opened by {openers.get(d.openedById)}</div>
            </div>
            <StatusPill status={d.order.status} />
          </div>
          <p style={{ marginTop: 8 }}>“{d.reason}”</p>
          <p className="muted">Paid {formatCents(d.order.holding?.authorizedCents ?? 0)} · refunded {formatCents(d.order.holding?.releasedCents ?? 0)} · runner fee {formatCents(d.order.runnerFeeCents)} · holding {d.order.holding?.status.toLowerCase() ?? "none"}</p>
          {d.status === "OPEN" ? (
            <ActionForm action={resolveDisputeAction} hidden={{ disputeId: d.id }} className="inline-form" >
              <select name="outcome" defaultValue="refund">
                <option value="refund">Refund requester</option>
                <option value="release">Side with runner</option>
                <option value="dismiss">Dismiss</option>
              </select>
              <input name="amount" type="number" step="0.01" placeholder="Refund $ (blank = full)" />
              <input name="note" placeholder="Resolution note" />
              <label className="row" style={{ gap: 4 }}><input type="checkbox" name="reverseRunner" /> Runner at fault (take back their earnings)</label>
              <Submit className="btn sm">Resolve</Submit>
            </ActionForm>
          ) : (
            <span className="pill ok">{d.status.replace("_", " ").toLowerCase()} — {d.resolution}</span>
          )}
        </div>
      ))}
    </>
  );
}
