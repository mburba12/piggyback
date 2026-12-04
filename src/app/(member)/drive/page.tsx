import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { ActionForm, Submit } from "@/components/ActionForm";
import { acceptDriverAgreementAction, setBirthDateAction } from "@/lib/actions/account";
import { driverAgreementAccepted } from "@/lib/legal/consent";
import { driverAgeProblem, UNDER_18_MESSAGE } from "@/lib/account";

/** Become a driver: drivers must be 18 or older (decision 122). */
export default async function DrivePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const me = await requireMember();
  const { next } = await searchParams;
  const problem = driverAgeProblem(me);
  const accepted = problem === null && (await driverAgreementAccepted(me.id));

  return (
    <div className="screen">
      <Link href="/home" className="back">‹ Feed</Link>
      <h1>Become a driver</h1>
      <p className="muted">Drivers post runs and pick up requests for neighbors, and earn the full driver fee: $5.50 per store order and $5.00 per fast-food order.</p>

      {problem === "UNDER_18" ? (
        <div className="alert error">{UNDER_18_MESSAGE}</div>
      ) : problem === null && !accepted ? (
        <div className="card">
          <h3>Driver Agreement</h3>
          <p className="muted" style={{ marginTop: 0 }}>Before your next run, please review and accept the current <Link href="/legal/driver" target="_blank">Driver Agreement</Link>.</p>
          <ActionForm action={acceptDriverAgreementAction} hidden={next ? { next } : undefined} className="stack">
            <label className="check"><input type="checkbox" name="agree" required /> <span>I agree to the <Link href="/legal/driver" target="_blank">Driver Agreement</Link>. I&apos;m an independent contractor, not a Piggyback employee, and I&apos;m responsible for filing and paying my own taxes.</span></label>
            <Submit pendingText="Saving…">Accept and continue</Submit>
          </ActionForm>
        </div>
      ) : problem === null ? (
        <div className="card">
          <p><b>✓ You&apos;re set to drive.</b></p>
          <Link href="/post?type=trip" className="btn">Post a run</Link>
        </div>
      ) : (
        <div className="card">
          <h3>You must be 18 or older to drive</h3>
          <p className="muted" style={{ marginTop: 0 }}>Enter your date of birth. Stripe also checks it when you set up payouts.</p>
          <ActionForm action={setBirthDateAction} hidden={next ? { next } : undefined} className="stack">
            <label className="field"><span>Date of birth</span><input type="date" name="birthDate" required /></label>
            <label className="check"><input type="checkbox" name="confirm" required /> <span>This is my real date of birth. I can&apos;t change it later.</span></label>
            <label className="check"><input type="checkbox" name="agree" required /> <span>I agree to the <Link href="/legal/driver" target="_blank">Driver Agreement</Link>. I&apos;m an independent contractor, not a Piggyback employee, and I&apos;m responsible for filing and paying my own taxes.</span></label>
            <Submit pendingText="Saving…">Continue</Submit>
          </ActionForm>
        </div>
      )}
    </div>
  );
}
