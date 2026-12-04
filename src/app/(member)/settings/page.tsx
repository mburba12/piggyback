import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatCents } from "@/lib/pricing";
import { accountType, activeOrderCount, activeRunCount, limitsFor, TRUST_RULES } from "@/lib/account";
import { ActionForm, Submit } from "@/components/ActionForm";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { changePasswordAction, confirmEmailChangeAction, demoCodeFor, requestEmailChangeAction, signOutEverywhereAction, unblockUserAction } from "@/lib/actions/account";

const AUDIT_LABEL: Record<string, string> = {
  SIGNUP: "Account created", EMAIL_VERIFIED: "Email verified", LOGIN: "Signed in", LOGIN_FAILED: "Failed sign-in", LOCKED_OUT: "Locked after wrong passwords",
  LOGOUT: "Signed out", PASSWORD_CHANGED: "Password changed", PASSWORD_RESET: "Password reset", EMAIL_CHANGED: "Email changed",
  SIGNED_OUT_EVERYWHERE: "Signed out everywhere", PAYMENT_METHOD_SETUP: "Payment method set up", PAYOUT_SETUP: "Payout account set up", WITHDRAWAL: "Cash out", WITHDRAWAL_FAILED: "Payout failed",
};

export default async function SettingsPage() {
  const me = await requireMember();
  const [limits, orders, runs, blocks, activity, pendingEmail, demoCode] = await Promise.all([
    limitsFor(me.id),
    activeOrderCount(me.id),
    activeRunCount(me.id),
    db.block.findMany({ where: { blockerId: me.id }, include: { blocked: true }, orderBy: { createdAt: "desc" } }),
    db.auditLog.findMany({ where: { userId: me.id, action: { in: Object.keys(AUDIT_LABEL) } }, orderBy: { createdAt: "desc" }, take: 12 }),
    db.verificationCode.findFirst({ where: { userId: me.id, purpose: "CHANGE_EMAIL", usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } }),
    demoCodeFor("CHANGE_EMAIL"),
  ]);
  const type = accountType(me);

  return (
    <div className="screen">
      <Link href="/profile" className="back">‹ Me</Link>
      <h1>Settings</h1>

      <h2>Account</h2>
      <div className="card">
        <div className="row between"><span className="muted">Account type</span>{type === "VERIFIED" ? <span className="pill ok">✓ Verified member</span> : <span className="pill warn">Browser</span>}</div>
        <div className="row between" style={{ marginTop: 6 }}><span className="muted">Trust level</span><b>{limits.level === "NEW" ? "New account" : "Trusted"}</b></div>
        <div className="row between" style={{ marginTop: 6 }}><span className="muted">Active orders</span><b>{orders} of {limits.activeOrders}</b></div>
        <div className="row between" style={{ marginTop: 6 }}><span className="muted">Active runs</span><b>{runs} of {limits.activeRuns}</b></div>
        <div className="row between" style={{ marginTop: 6 }}><span className="muted">Instant cash out limit</span><b>{formatCents(limits.instantPerDayCents)}/day</b></div>
        {limits.level === "NEW" && <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>Limits go up after {TRUST_RULES.minCompleted} completed orders and {TRUST_RULES.minAgeDays} days with no open issues.</p>}
        {type === "BROWSER" && <Link href="/wallet/connect" className="btn" style={{ marginTop: 10 }}>Connect payment account</Link>}
      </div>
      <div className="card">
        <div className="row between"><span className="muted">Payment account</span><b>{me.paymentMethodLabel ?? "Not connected"}</b></div>
        <div className="row between" style={{ marginTop: 6 }}><span className="muted">Payouts to</span><b>{me.payoutLabel ?? "—"}</b></div>
        <Link href="/wallet/connect" className="btn secondary" style={{ marginTop: 10 }}>Manage payment account</Link>
      </div>

      <h2>Display</h2>
      <div className="card stack">
        <b>Display mode</b>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>Auto matches your phone or computer setting.</p>
        <ThemeSwitch />
      </div>

      <h2>Security</h2>
      <details className="card">
        <summary><b>Change password</b></summary>
        <ActionForm action={changePasswordAction}>
          <label className="field" style={{ marginTop: 10 }}><span>Current password</span><input name="current" type="password" autoComplete="current-password" required /></label>
          <label className="field"><span>New password</span><input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
          <p className="muted" style={{ fontSize: 12 }}>Changing your password signs you out on every other device.</p>
          <Submit pendingText="Saving…">Change password</Submit>
        </ActionForm>
      </details>
      <details className="card" open={Boolean(pendingEmail)}>
        <summary><b>Change email</b> <span className="muted">· {me.email}</span></summary>
        {pendingEmail ? (
          <ActionForm action={confirmEmailChangeAction}>
            <p className="muted" style={{ marginTop: 10 }}>Enter the code we sent to <b>{pendingEmail.newEmail}</b>.</p>
            {demoCode && <div className="alert info">Demo mode (no email server): your code is <b className="code">{demoCode}</b></div>}
            <label className="field"><span>6-digit code</span><input name="code" inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="one-time-code" required /></label>
            <Submit>Confirm new email</Submit>
          </ActionForm>
        ) : (
          <ActionForm action={requestEmailChangeAction}>
            <label className="field" style={{ marginTop: 10 }}><span>New email</span><input name="email" type="email" autoComplete="email" required /></label>
            <label className="field"><span>Your password</span><input name="password" type="password" autoComplete="current-password" required /></label>
            <Submit pendingText="Sending code…">Send code</Submit>
          </ActionForm>
        )}
      </details>
      <div className="card">
        <b>Sign out everywhere</b>
        <p className="muted" style={{ marginTop: 4 }}>Lost a phone or signed in on a shared computer? This signs out every device, including this one.</p>
        <form action={signOutEverywhereAction}><button className="btn secondary">Sign out everywhere</button></form>
      </div>
      <details className="card">
        <summary><b>Recent security activity</b></summary>
        <div style={{ marginTop: 8 }}>
          {activity.map((a) => (
            <div key={a.id} className="row between" style={{ fontSize: 14, padding: "4px 0" }}>
              <span>{AUDIT_LABEL[a.action] ?? a.action}{a.detail && a.action.startsWith("PAY") ? <span className="muted"> · {a.detail}</span> : null}</span>
              <span className="muted">{a.createdAt.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span>
            </div>
          ))}
          <p className="muted" style={{ fontSize: 12 }}>See something you don&apos;t recognize? Change your password and sign out everywhere.</p>
        </div>
      </details>

      <h2>Legal</h2>
      <div className="card"><Link href="/legal">Terms, Privacy Policy, and all policies ›</Link></div>

      <h2>Blocked members</h2>
      {blocks.length === 0 ? (
        <p className="muted">You haven&apos;t blocked anyone. Block someone from their profile — you won&apos;t see each other&apos;s trips or requests.</p>
      ) : (
        blocks.map((b) => (
          <div key={b.id} className="card row between">
            <b>{b.blocked.name}</b>
            <form action={unblockUserAction.bind(null, b.blockedId)}><button className="btn sm secondary">Unblock</button></form>
          </div>
        ))
      )}
    </div>
  );
}
