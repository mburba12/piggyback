import { redirect } from "next/navigation";
import { ActionForm, Submit } from "@/components/ActionForm";
import { currentUser } from "@/lib/auth";
import { demoCodeFor, logoutAction, resendVerificationAction, verifyEmailAction } from "@/lib/actions/account";

export const dynamic = "force-dynamic";

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.emailVerified) redirect(next && /^\/(?!\/)[\w\-/?=&.]*$/.test(next) ? next : "/");
  const demoCode = await demoCodeFor("VERIFY_EMAIL");
  return (
    <div className="app auth">
      <div className="screen">
        <div className="hero">
          <div className="mark">✉️</div>
          <h1>Check your email</h1>
          <p className="muted">We sent a 6-digit code to <b>{user.email}</b>. Your account is activated once you enter it.</p>
        </div>
        {demoCode && <div className="alert info">Demo mode (no email server): your code is <b className="code">{demoCode}</b></div>}
        <ActionForm action={verifyEmailAction} hidden={next ? { next } : undefined}>
          <label className="field"><span>Verification code</span><input name="code" inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="one-time-code" autoFocus required className="code-input" /></label>
          <Submit pendingText="Checking…">Verify email</Submit>
        </ActionForm>
        <ActionForm action={resendVerificationAction}>
          <Submit className="btn ghost" pendingText="Sending…">Send a new code</Submit>
        </ActionForm>
        <form action={logoutAction}><button className="btn ghost">Use a different account</button></form>
      </div>
    </div>
  );
}
