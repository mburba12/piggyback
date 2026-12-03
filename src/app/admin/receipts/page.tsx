import Link from "next/link";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { formatCents } from "@/lib/pricing";

async function review(id: string, status: "APPROVED" | "REJECTED") {
  "use server";
  const admin = await requireAdmin();
  await db.receipt.update({ where: { id }, data: { status } });
  await audit("ADMIN_RECEIPT_REVIEWED", { actorId: admin.id, detail: `${id} ${status}` });
  revalidatePath("/admin/receipts");
}

export default async function ReceiptsPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const { all } = await searchParams;
  const rows = await db.receipt.findMany({
    where: all ? {} : { status: { in: ["FLAGGED", "SUBMITTED"] } },
    include: { trip: { include: { runner: true, orders: { include: { card: true } } } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return (
    <>
      <h1>Receipts</h1>
      <p className="muted" style={{ marginBottom: 12 }}>
        Every store trip needs a receipt before the runner heads back. Checks: merchant, time, GPS, amount vs card spend, items. {all ? <Link href="/admin/receipts">Show open only</Link> : <Link href="/admin/receipts?all=1">Show all</Link>}
      </p>
      <table className="data">
        <thead><tr><th>Trip</th><th>Receipt</th><th>Card spend</th><th>Checks</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {rows.map((r) => {
            const checks = JSON.parse(r.checksJson ?? "[]") as { name: string; ok: boolean; detail: string }[];
            const spend = r.trip.orders.reduce((s, o) => s + (o.card?.spentCents ?? 0), 0);
            return (
              <tr key={r.id}>
                <td>{r.trip.destination}<div className="muted">{r.trip.runner.name}</div></td>
                <td>{formatCents(r.totalCents)} <span className="muted">(tax {formatCents(r.taxCents)})</span>{r.uploadPath && <div><a href={`/api/uploads/${r.uploadPath}`} target="_blank">photo</a> · {r.source}</div>}</td>
                <td>{formatCents(spend)}</td>
                <td>{checks.map((c) => <div key={c.name} title={c.detail}>{c.ok ? "✓" : "✗"} {c.name} <span className="muted">{c.detail}</span></div>)}</td>
                <td><span className={`pill ${r.status === "FLAGGED" ? "bad" : r.status === "APPROVED" ? "ok" : ""}`}>{r.status.toLowerCase()}</span></td>
                <td className="row" style={{ gap: 6 }}>
                  {r.status !== "APPROVED" && <form action={review.bind(null, r.id, "APPROVED")}><button className="btn secondary">Approve</button></form>}
                  {r.status !== "REJECTED" && <form action={review.bind(null, r.id, "REJECTED")}><button className="btn danger">Reject</button></form>}
                </td>
              </tr>
            );
          })}
          {!rows.length && <tr><td colSpan={6} className="muted">Nothing to review.</td></tr>}
        </tbody>
      </table>
    </>
  );
}
