import Link from "next/link";
import { ActionForm, Submit } from "@/components/ActionForm";
import { demoCodeFor, resetPasswordAction } from "@/lib/actions/account";

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email = "" } = await searchParams;
  const demoCode = await demoCodeFor("RESET_PASSWORD");
  return (
    <div className="app auth">
      <div className="screen">
        <Link href="/forgot-password" className="back">‹ Back</Link>
        <h1>Enter your code</h1>
        <p className="muted">If <b>{email || "that email"}</b> has an account, a 6-digit code is on its way. It expires in 15 minutes.</p>
        {demoCode && <div className="alert info">Demo mode (no email server): your code is <b className="code">{demoCode}</b></div>}
        <ActionForm action={resetPasswordAction} hidden={{ email }}>
          <label className="field"><span>6-digit code</span><input name="code" inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="one-time-code" required className="code-input" /></label>
          <label className="field"><span>New password</span><input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
          <p className="muted" style={{ fontSize: 12 }}>Resetting signs you out on every other device and unlocks your account.</p>
          <Submit pendingText="Saving…">Set new password</Submit>
        </ActionForm>
      </div>
    </div>
  );
}
