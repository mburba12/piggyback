import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatCents } from "@/lib/pricing";
import { balances } from "@/lib/wallet";
import { accountType, limitsFor } from "@/lib/account";
import { ActionForm, Submit } from "@/components/ActionForm";
import { setSuspendedAction, setTrustAction, unlockUserAction, walletAdjustmentAction } from "@/lib/actions/admin";

/** Everything about one member. Shows payment labels only — no card/bank numbers exist to show. */
export default async function AdminUserDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await db.user.findUnique({ where: { id }, include: { membership: { include: { community: true, subgroup: true } } } });
  if (!u) notFound();
  const [b, limits, flags, audit, entries, payouts, orders, sameSource] = await Promise.all([
    balances(id),
    limitsFor(id),
    db.fraudFlag.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" } }),
    db.auditLog.findMany({ where: { OR: [{ userId: id }, { actorId: id }] }, orderBy: { createdAt: "desc" }, take: 25 }),
    db.walletEntry.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 25 }),
    db.payout.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 10 }),
    db.order.findMany({ where: { OR: [{ requesterId: id }, { trip: { runnerId: id } }] }, include: { trip: true, openRequest: true }, orderBy: { createdAt: "desc" }, take: 15 }),
    db.user.findMany({ where: { id: { not: id }, OR: [...(u.signupIp ? [{ signupIp: u.signupIp }] : []), ...(u.deviceId ? [{ deviceId: u.deviceId }] : [])] }, select: { id: true, name: true, email: true } }),
  ]);
  const locked = u.lockedUntil && u.lockedUntil > new Date();
  return (
    <>
      <Link href="/admin/users" className="muted">‹ Users</Link>
      <h1>{u.name}</h1>
      <p className="muted">
        {u.email} · {u.membership ? `${u.membership.community.name} — ${u.membership.subgroup.name}` : "no community"} · joined {u.createdAt.toLocaleDateString()}
      </p>
      <div className="kpis">
        <div className="kpi"><div className="v">{accountType(u) === "VERIFIED" ? "Verified" : "Browser"}</div><div className="l">Account type</div></div>
        <div className="kpi"><div className="v">{limits.level === "NEW" ? "New" : "Trusted"}</div><div className="l">Trust {u.trustOverride ? "(override)" : "(automatic)"}</div></div>
        <div className="kpi"><div className="v">{formatCents(b.availableCents)}</div><div className="l">Available</div></div>
        <div className="kpi"><div className="v">{formatCents(b.pendingCents)}</div><div className="l">Pending{b.onHoldCents ? ` (${formatCents(b.onHoldCents)} held)` : ""}</div></div>
        <div className="kpi"><div className="v">{formatCents(b.lifetimeCents)}</div><div className="l">Lifetime earnings</div></div>
        <div className="kpi"><div className="v">{b.completedRuns}</div><div className="l">Completed runs</div></div>
      </div>

      <div className="grid2" style={{ gap: 12 }}>
        <div className="card">
          <h3>Account</h3>
          <p>Status: {u.suspended ? <span className="pill bad">suspended — {u.suspendedReason}</span> : <span className="pill ok">active</span>} {locked && <span className="pill warn">locked until {u.lockedUntil!.toLocaleTimeString()}</span>}</p>
          <p>Email: {u.emailVerified ? `verified ${u.emailVerifiedAt?.toLocaleDateString() ?? ""}` : "not verified"}</p>
          <p>Pays with: {u.paymentMethodLabel ?? "—"} · Paid to: {u.payoutLabel ?? "—"} {u.instantPayoutsEnabled ? "(instant OK)" : ""}</p>
          <p className="muted" style={{ fontSize: 12 }}>Stripe IDs: {u.stripeCustomerId ?? "—"} / {u.stripeAccountId ?? "—"}. Card and bank numbers are held by Stripe only.</p>
          <p className="muted" style={{ fontSize: 12 }}>Signup IP {u.signupIp ?? "—"} · device {u.deviceId?.slice(0, 8) ?? "—"}{sameSource.length ? ` · shared with: ${sameSource.map((s) => s.name).join(", ")}` : ""}</p>
          <div className="stack">
            <ActionForm action={setSuspendedAction} hidden={{ userId: u.id, suspend: u.suspended ? "0" : "1" }} className="inline-form">
              {!u.suspended && <input name="reason" placeholder="Reason (shown to member)" />}
              <Submit className={`btn sm ${u.suspended ? "secondary" : "danger"}`}>{u.suspended ? "Reinstate" : "Suspend"}</Submit>
            </ActionForm>
            <div className="inline-form">
              {locked && <form action={unlockUserAction.bind(null, u.id)}><button className="btn sm secondary">Unlock sign-in</button></form>}
              <form action={setTrustAction.bind(null, u.id, "TRUSTED")}><button className="btn sm secondary">Set trusted</button></form>
              <form action={setTrustAction.bind(null, u.id, "NEW")}><button className="btn sm secondary">Set new (low limits)</button></form>
              {u.trustOverride && <form action={setTrustAction.bind(null, u.id, "")}><button className="btn sm ghost">Automatic</button></form>}
            </div>
          </div>
        </div>
        <div className="card">
          <h3>Ledger adjustment</h3>
          <p className="muted">Adds a permanent entry (positive or negative). Nothing is ever edited or deleted.</p>
          <ActionForm action={walletAdjustmentAction} hidden={{ userId: u.id }} className="stack">
            <input name="amount" type="number" step="0.01" placeholder="Amount $ (e.g. -5.00)" required />
            <input name="memo" placeholder="Reason (visible to member)" required />
            <Submit className="btn sm secondary">Record adjustment</Submit>
          </ActionForm>
        </div>
      </div>

      <h2>Fraud flags</h2>
      {flags.length === 0 ? <p className="muted">None.</p> : (
        <table className="data"><tbody>{flags.map((f) => <tr key={f.id}><td>{f.createdAt.toLocaleDateString()}</td><td>{f.kind}</td><td>{f.status}</td><td style={{ whiteSpace: "pre-wrap" }}>{f.detail}</td></tr>)}</tbody></table>
      )}

      <h2>Earnings ledger</h2>
      <table className="data">
        <thead><tr><th>When</th><th>Type</th><th>Amount</th><th>Memo</th><th>Available</th></tr></thead>
        <tbody>{entries.map((e) => <tr key={e.id}><td>{e.createdAt.toLocaleString()}</td><td>{e.type}</td><td>{formatCents(e.amountCents)}</td><td>{e.memo}{e.onHold ? ` · ON HOLD: ${e.holdReason}` : ""}</td><td>{e.type === "EARNING" ? e.availableAt.toLocaleString() : ""}</td></tr>)}</tbody>
      </table>

      <h2>Payouts</h2>
      <table className="data">
        <tbody>{payouts.map((p) => <tr key={p.id}><td>{p.createdAt.toLocaleString()}</td><td>{p.method}</td><td>{formatCents(p.amountCents)}</td><td>{p.status}</td><td>{p.reviewReason ?? p.failureReason ?? ""}</td></tr>)}</tbody>
      </table>

      <h2>Orders</h2>
      <table className="data">
        <tbody>{orders.map((o) => <tr key={o.id}><td>{o.createdAt.toLocaleDateString()}</td><td><Link href={`/admin/orders?id=${o.id}`}>{o.productName ?? o.trip?.destination ?? o.openRequest?.destination}</Link></td><td>{o.requesterId === id ? "customer" : "runner"}</td><td>{o.status}</td><td>{formatCents(o.authorizedTotalCents)}</td></tr>)}</tbody>
      </table>

      <h2>Security log</h2>
      <table className="data">
        <tbody>{audit.map((a) => <tr key={a.id}><td>{a.createdAt.toLocaleString()}</td><td>{a.action}</td><td>{a.detail}</td><td className="muted">{a.ip}</td></tr>)}</tbody>
      </table>
      <Link href={`/admin/audit?user=${id}`}>Full audit log ›</Link>
    </>
  );
}
