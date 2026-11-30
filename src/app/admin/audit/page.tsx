import Link from "next/link";
import { db } from "@/lib/db";

/** Security audit log: logins, password/email changes, payout setup, withdrawals, admin actions. Read-only. */
export default async function AuditLogPage({ searchParams }: { searchParams: Promise<{ q?: string; action?: string; user?: string }> }) {
  const { q, action, user } = await searchParams;
  const rows = await db.auditLog.findMany({
    where: {
      ...(action ? { action: action === "ADMIN" ? { startsWith: "ADMIN_" } : action } : {}),
      ...(user ? { OR: [{ userId: user }, { actorId: user }] } : {}),
      ...(q ? { OR: [{ detail: { contains: q } }, { ip: { contains: q } }] } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  const ids = [...new Set(rows.flatMap((r) => [r.userId, r.actorId]).filter((x): x is string => Boolean(x)))];
  const names = new Map((await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const actions = ["LOGIN", "LOGIN_FAILED", "LOCKED_OUT", "PASSWORD_CHANGED", "PASSWORD_RESET", "EMAIL_CHANGED", "PAYMENT_METHOD_SETUP", "PAYOUT_SETUP", "WITHDRAWAL", "WITHDRAWAL_FAILED", "ADMIN"];
  return (
    <>
      <h1>Audit log</h1>
      <p className="muted">Append-only record of security events and every admin action. Passwords and card/bank numbers are never logged (Piggyback doesn&apos;t have them).</p>
      <form className="inline-form" style={{ margin: "12px 0" }}>
        <select name="action" defaultValue={action ?? ""}>
          <option value="">All events</option>
          {actions.map((a) => <option key={a} value={a}>{a === "ADMIN" ? "Admin actions" : a.replace(/_/g, " ").toLowerCase()}</option>)}
        </select>
        <input name="q" defaultValue={q} placeholder="Search detail or IP" />
        {user && <input type="hidden" name="user" value={user} />}
        <button className="btn sm">Filter</button>
        {(q || action || user) && <Link href="/admin/audit" className="btn sm ghost">Clear</Link>}
      </form>
      <table className="data">
        <thead><tr><th>When</th><th>Event</th><th>Member</th><th>By</th><th>Detail</th><th>IP / device</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td style={{ whiteSpace: "nowrap" }}>{r.createdAt.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" })}</td>
              <td><span className={`pill ${r.action.startsWith("ADMIN") ? "brand" : /FAIL|LOCK/.test(r.action) ? "warn" : ""}`}>{r.action.replace(/_/g, " ").toLowerCase()}</span></td>
              <td>{r.userId ? <Link href={`/admin/users/${r.userId}`}>{names.get(r.userId) ?? r.userId}</Link> : "—"}</td>
              <td>{r.actorId && r.actorId !== r.userId ? names.get(r.actorId) ?? r.actorId : <span className="muted">self</span>}</td>
              <td style={{ maxWidth: 360 }}>{r.detail}</td>
              <td className="muted" style={{ fontSize: 12, maxWidth: 220 }}>{r.ip ?? "—"}<div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.userAgent}</div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
