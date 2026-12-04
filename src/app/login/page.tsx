import Link from "next/link";
import { headers } from "next/headers";
import { canOfferPhoneHandoff } from "@/lib/lan";
import { ActionForm, Submit } from "@/components/ActionForm";
import { loginAction } from "@/lib/actions/account";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const invited = next?.startsWith("/join/");
  return (
    <div className="app auth">
      <div className="screen">
        <div className="hero">
          <img className="mark logo" src="/logo-160.webp" alt="Piggyback" width={88} height={88} />
          <h1>Piggyback</h1>
          <p className="muted">Someone&apos;s already going. Tag along.</p>
        </div>
        {invited && <div className="alert info">Sign in to join the group you were invited to.</div>}
        <ActionForm action={loginAction} hidden={next ? { next } : undefined}>
          <label className="field"><span>Username, email, or legal name</span><input name="email" type="text" autoComplete="username" autoCapitalize="none" placeholder="sam.lee or sam@school.edu" required /></label>
          <label className="field"><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
          <Submit pendingText="Signing in…">Sign in</Submit>
        </ActionForm>
        <p style={{ textAlign: "center", marginTop: 12 }}>
          <Link href="/forgot-password" className="muted">Forgot password?</Link>
        </p>
        <p className="muted" style={{ textAlign: "center", marginTop: 8 }}>
          New here? <Link href={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} style={{ color: "var(--brand)", fontWeight: 600 }}>Create an account</Link>
        </p>
        {canOfferPhoneHandoff((await headers()).get("user-agent")) && (
          <p className="muted" style={{ textAlign: "center", marginTop: 8 }}>
            <Link href="/phone" style={{ color: "var(--brand)" }}>📱 Open on your phone</Link>
          </p>
        )}
        <p className="legal-footer"><Link href="/legal/terms">Terms</Link> · <Link href="/legal/privacy">Privacy</Link> · <Link href="/legal">All policies</Link></p>
      </div>
    </div>
  );
}
