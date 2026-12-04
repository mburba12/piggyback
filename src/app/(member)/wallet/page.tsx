import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatCents } from "@/lib/pricing";
import { balances, earningsByYear, INSTANT_FEE_MIN_CENTS, MIN_PAYOUT_CENTS, REVIEW_HOURS } from "@/lib/wallet";
import { accountType, limitsFor, TRUST_RULES } from "@/lib/account";
import { ActionForm, Submit } from "@/components/ActionForm";
import { cashOutAction } from "@/lib/actions/account";
import { CashOutAmount } from "./CashOutAmount";

const ENTRY_LABEL: Record<string, string> = {
  EARNING: "Earned",
  WITHDRAWAL: "Paid out",
  INSTANT_FEE: "Instant fee",
  WITHDRAWAL_RETURNED: "Payout returned",
  REVERSAL: "Adjusted (dispute)",
  ADJUSTMENT: "Adjustment",
};
const PAYOUT_LABEL: Record<string, string> = { PENDING_REVIEW: "In review", PROCESSING: "On its way", PAID: "Paid", FAILED: "Failed — returned", REJECTED: "Not approved — returned" };

export default async function WalletPage({ searchParams }: { searchParams: Promise<{ connected?: string; year?: string }> }) {
  const { connected, year } = await searchParams;
  const me = await requireMember();
  const b = await balances(me.id);
  const limits = await limitsFor(me.id);
  const years = await earningsByYear(me.id);
  const thisYear = years.find((y) => y.year === new Date().getUTCFullYear())!;
  const picked = years.find((y) => String(y.year) === year) ?? thisYear;
  const [entries, payouts] = await Promise.all([
    db.walletEntry.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" }, take: 30 }),
    db.payout.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  const now = new Date();
  const verified = accountType(me) === "VERIFIED";
  const friday = b.nextFreePayout.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });

  return (
    <div className="screen">
      <Link href="/profile" className="back">‹ Me</Link>
      <h1>Piggybank</h1>
      {connected && <div className="alert ok">Payment account connected. You can order, run trips and get paid.</div>}
      {!verified && (
        <div className="alert info">
          <b>Connect your payment account</b> to start earning. <Link href="/wallet/connect" style={{ fontWeight: 600 }}>Connect now ›</Link>
        </div>
      )}

      <div className="card wallet-hero">
        <div className="muted">In your Piggybank</div>
        <div className="big">{formatCents(b.availableCents)}</div>
        <div className="grid2" style={{ marginTop: 10 }}>
          <div><div className="muted">Pending</div><b>{formatCents(b.pendingCents)}</b>{b.onHoldCents > 0 && <div className="muted" style={{ fontSize: 12 }}>{formatCents(b.onHoldCents)} on hold (problem reported)</div>}</div>
          <div><div className="muted">Career earnings</div><b>{formatCents(b.lifetimeCents)}</b></div>
          <div><div className="muted">Earned in {thisYear.year}</div><b>{formatCents(thisYear.cents)}</b></div>
          <div><div className="muted">Completed runs</div><b>{b.completedRuns}</b></div>
          <div><div className="muted">Next free payout</div><b>{friday}</b></div>
        </div>
      </div>

      <div className="card">
        <div className="row between">
          <h3 style={{ margin: 0 }}>Earnings by year</h3>
          <b>{formatCents(picked.cents)}</b>
        </div>
        <div className="row" style={{ flexWrap: "wrap", gap: 6, margin: "10px 0" }}>
          {years.map((y) => (
            <Link key={y.year} href={y.year === thisYear.year ? "/wallet" : `/wallet?year=${y.year}`} className={`pill ${y.year === picked.year ? "ok" : ""}`}>{y.year}</Link>
          ))}
        </div>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          {picked.orders} {picked.orders === 1 ? "order" : "orders"} in {picked.year}{picked.year === thisYear.year ? " so far" : ""}. Driver fees earned, minus any dispute adjustments; payouts and instant fees aren&apos;t included.
        </p>
        <p className="muted" style={{ marginBottom: 0, fontSize: 12 }}>
          You&apos;re an independent contractor, and you&apos;re responsible for reporting these earnings and paying your own taxes. Stripe may send you a Form 1099. Piggyback doesn&apos;t withhold taxes.
        </p>
      </div>

      <div className="card">
        <h3>Cash out</h3>
        <p className="muted" style={{ marginTop: 0 }}>
          <b>Free weekly payout</b> every Friday — your whole available balance goes to {me.payoutLabel ?? "your account"} automatically.
          {" "}Need it now? <b>Instant cash out</b> to your debit card costs 1% (min {formatCents(INSTANT_FEE_MIN_CENTS)}).
        </p>
        {me.instantPayoutsEnabled ? (
          b.availableCents >= MIN_PAYOUT_CENTS ? (
            <ActionForm action={cashOutAction} hidden={{ requestKey: `${me.id}-${now.getTime()}` }}>
              <CashOutAmount maxCents={b.availableCents} />
              <Submit pendingText="Sending…">Cash out instantly</Submit>
            </ActionForm>
          ) : (
            <p className="muted">Nothing available to cash out yet. Earnings become available {REVIEW_HOURS} hours after the customer confirms delivery.</p>
          )
        ) : (
          <p className="muted">Your debit card doesn&apos;t support instant cash out. {verified ? <Link href="/wallet/connect">Use a different card</Link> : null}</p>
        )}
        <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>
          Your limits ({limits.level === "NEW" ? "new account" : "trusted"}): instant {formatCents(limits.instantPerDayCents)}/day · weekly {formatCents(limits.weeklyPayoutCents)}.
          {limits.level === "NEW" && ` Limits go up after ${TRUST_RULES.minCompleted} completed orders and ${TRUST_RULES.minAgeDays} days.`} Larger amounts wait for a quick review.
        </p>
      </div>

      {payouts.length > 0 && (
        <>
          <h2>Payouts</h2>
          {payouts.map((p) => (
            <div key={p.id} className="card row between">
              <div>
                <b>{formatCents(p.amountCents)}</b> <span className="muted">{p.method === "INSTANT" ? "instant" : "weekly"}{p.feeCents ? ` · fee ${formatCents(p.feeCents)}` : ""}</span>
                <div className="muted" style={{ fontSize: 12 }}>{p.createdAt.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · {p.destinationLabel}</div>
                {p.failureReason && <div className="muted" style={{ fontSize: 12 }}>{p.failureReason}</div>}
              </div>
              <span className={`pill ${p.status === "PAID" ? "ok" : ["FAILED", "REJECTED"].includes(p.status) ? "bad" : "warn"}`}>{PAYOUT_LABEL[p.status] ?? p.status}</span>
            </div>
          ))}
        </>
      )}

      <h2>Activity</h2>
      {entries.length === 0 && <p className="muted">No earnings yet. Grab a request or post a trip to start earning.</p>}
      <div className="card" style={{ padding: 0 }}>
        {entries.map((e) => {
          const pending = e.type === "EARNING" && (e.onHold || e.availableAt > now);
          return (
            <div key={e.id} className="row between ledger-row">
              <div style={{ minWidth: 0 }}>
                <b>{ENTRY_LABEL[e.type] ?? e.type}</b>
                <div className="muted" style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis" }}>
                  {e.memo}
                  {pending && (e.onHold ? ` · on hold: ${e.holdReason}` : ` · available ${e.availableAt.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })}`)}
                </div>
              </div>
              <b className={e.amountCents < 0 ? "muted" : ""}>{e.amountCents < 0 ? "−" : "+"}{formatCents(Math.abs(e.amountCents))}</b>
            </div>
          );
        })}
      </div>
      <p className="muted" style={{ fontSize: 12, textAlign: "center" }}>Every dollar is recorded. Nothing in this history is ever deleted.</p>
    </div>
  );
}
