import Link from "next/link";
import { ActionForm, Submit } from "@/components/ActionForm";
import { forgotPasswordAction } from "@/lib/actions/account";

export default function ForgotPasswordPage() {
  return (
    <div className="app auth">
      <div className="screen">
        <Link href="/login" className="back">‹ Sign in</Link>
        <h1>Reset your password</h1>
        <p className="muted">Enter your account email. If it matches an account, we&apos;ll send a 6-digit code.</p>
        <ActionForm action={forgotPasswordAction}>
          <label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" inputMode="email" required /></label>
          <Submit pendingText="Sending…">Send code</Submit>
        </ActionForm>
      </div>
    </div>
  );
}
