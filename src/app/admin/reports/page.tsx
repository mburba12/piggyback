import Link from "next/link";
import { db } from "@/lib/db";
import { setReportStatusAction } from "@/lib/actions/admin";

export default async function AdminReports() {
  const reports = await db.report.findMany({ include: { filer: true, subject: true }, orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <>
      <h1>Reports</h1>
      <table className="data" style={{ marginTop: 12 }}>
        <thead><tr><th>Filed</th><th>By → About</th><th>Reason</th><th>Order</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          {reports.map((r) => (
            <tr key={r.id}>
              <td>{r.createdAt.toLocaleDateString()}</td>
              <td>{r.filer.name} → <Link href={`/admin/users?q=${encodeURIComponent(r.subject.email)}`}><b>{r.subject.name}</b></Link></td>
              <td>{r.reason}</td>
              <td>{r.orderId ? <Link href={`/admin/orders?id=${r.orderId}`}>view</Link> : "—"}</td>
              <td><span className={`pill ${r.status === "OPEN" ? "warn" : ""}`}>{r.status.toLowerCase()}</span></td>
              <td className="inline-form">
                {["REVIEWED", "ACTIONED", "DISMISSED"].filter((s) => s !== r.status).map((s) => (
                  <form key={s} action={setReportStatusAction.bind(null, r.id, s)}><button className="btn sm secondary">{s.toLowerCase()}</button></form>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {reports.length === 0 && <p className="muted">No reports.</p>}
    </>
  );
}
