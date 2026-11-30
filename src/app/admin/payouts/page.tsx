import Link from "next/link";
import { db } from "@/lib/db";
import { formatCents } from "@/lib/pricing";
import { nextFreePayout } from "@/lib/wallet";
import { ActionForm, Submit } from "@/components/ActionForm";
import { runWeeklyPayoutsNowAction } from "@/lib/actions/admin";

export default async function AdminPayouts({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const now = new Date();
  const [payouts, totals, entries, lastRun] = await Promise.all([
    db.payout.findMany({ where: status ? { status } : {}, include: { user: true }, orderBy: { createdAt: "desc" }, take: 200 }),
    db.payout.groupBy({ by: ["status"], _sum: { amountCents: true, feeCents: true }, _count: true }),
    db.walletEntry.findMany({ select: { type: true, amountCents: true, availableAt: true, onHold: true } }),
    db.jobRun.findFirst({ where: { key: { startsWith: "weekly-payouts:" } }, orderBy: { startedAt: "desc" } }),
  ]);
  let owed = 0, pending = 0, fees = 0;
  for (const e of entries) {
    owed += e.amountCents;
    if (e.type === "EARNING" && (e.onHold || e.availableAt > now)) pending += e.amountCents;
    if (e.type === "INSTANT_FEE") fees -= e.amountCents;
  }
  return (
    <>
      <h1>Payouts</h1>
      <div className="kpis">
        <div className="kpi"><div className="v">{formatCents(owed - pending)}</div><div className="l">Available to members (owed)</div></div>
        <div className="kpi"><div className="v">{formatCents(pending)}</div><div className="l">Pending (24h review / on hold)</div></div>
        <div className="kpi"><div className="v">{formatCents(fees)}</div><div className="l">Instant cash-out fees</div></div>
        {totals.map((t) => (
          <Link key={t.status} href={`/admin/payouts?status=${t.status}`}>
            <div className="kpi"><div className="v">{formatCents(t._sum.amountCents ?? 0)}</div><div className="l">{t._count} {t.status.replace("_", " ").toLowerCase()}</div></div>
          </Link>
        ))}
      </div>
      <div className="card">
        <b>Free weekly payout:</b> every Friday 9:00 AM (next: {nextFreePayout().toLocaleString()}). Last run: {lastRun ? `${lastRun.startedAt.toLocaleString()} — ${lastRun.result ?? "running"}` : "never"}.
        <ActionForm action={runWeeklyPayoutsNowAction} className="inline-form">
          <Submit className="btn sm secondary" pendingText="Running…">Run weekly payouts now</Submit>
        </ActionForm>
      </div>
      <table className="data">
        <thead><tr><th>When</th><th>Member</th><th>Type</th><th>Amount</th><th>Fee</th><th>Status</th><th>To</th><th>Ref</th></tr></thead>
        <tbody>
          {payouts.map((p) => (
            <tr key={p.id}>
              <td>{p.createdAt.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td>
              <td><Link href={`/admin/users/${p.userId}`}>{p.user.name}</Link></td>
              <td>{p.method.toLowerCase()}</td>
              <td>{formatCents(p.amountCents)}</td>
              <td>{p.feeCents ? formatCents(p.feeCents) : "—"}</td>
              <td><span className={`pill ${p.status === "PAID" ? "ok" : ["FAILED", "REJECTED"].includes(p.status) ? "bad" : "warn"}`}>{p.status.replace("_", " ").toLowerCase()}</span>{p.reviewReason && <div className="muted" style={{ fontSize: 12 }}>{p.reviewReason}</div>}{p.failureReason && <div className="muted" style={{ fontSize: 12 }}>{p.failureReason}</div>}</td>
              <td>{p.destinationLabel}</td>
              <td className="muted" style={{ fontSize: 12 }}>{p.providerRef ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
