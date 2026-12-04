import Link from "next/link";
import { ActionForm, Submit } from "@/components/ActionForm";
import CommunitySearch from "@/components/CommunitySearch";
import { signupAction } from "@/lib/actions/account";
import { defaultSubgroupFor } from "@/lib/communities";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const invite = next?.match(/^\/join\/([\w-]+)$/)?.[1];
  const inviteGroup = invite ? await db.group.findUnique({ where: { inviteCode: invite } }) : null;
  const initial = inviteGroup ? await defaultSubgroupFor(inviteGroup.communityId) : null;
  return (
    <div className="app auth">
      <div className="screen">
        <div className="hero">
          <img className="mark logo" src="/logo-160.webp" alt="Piggyback" width={88} height={88} />
          <h1>Join Piggyback</h1>
          <p className="muted">Neighbors running errands for neighbors.</p>
        </div>
        {inviteGroup && <div className="alert info">Create your account to join <b>{inviteGroup.name}</b>.</div>}
        <ActionForm action={signupAction} hidden={next ? { next } : undefined}>
          <label className="field"><span>Legal name (first and last)</span><input name="name" autoComplete="name" placeholder="Sam Lee" required /></label>
          <label className="field"><span>Username</span><input name="username" autoComplete="username" autoCapitalize="none" placeholder="sam.lee" pattern="[A-Za-z0-9._]{3,20}" title="3–20 letters, numbers, dots, or underscores" required /></label>
          <label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" inputMode="email" required /></label>
          <label className="field"><span>Date of birth</span><input name="birthDate" type="date" autoComplete="bday" required /></label>
          <label className="field"><span>Password</span><input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
          <label className="field">
            <span>Your school or community</span>
            <CommunitySearch initial={initial} />
          </label>
          <label className="check"><input type="checkbox" name="agree" required /> <span>I&apos;m 18 or older and agree to the <Link href="/legal/terms" target="_blank">Terms of Service</Link> (including arbitration) and <Link href="/legal/privacy" target="_blank">Privacy Policy</Link>.</span></label>
          <p className="muted" style={{ fontSize: 12 }}>We&apos;ll email you a 6-digit code to verify your account. You&apos;ll mostly see members from your own community.</p>
          <Submit pendingText="Creating…">Create account</Submit>
        </ActionForm>
        <p className="muted" style={{ textAlign: "center", marginTop: 16 }}>
          Already a member? <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} style={{ color: "var(--brand)", fontWeight: 600 }}>Sign in</Link>
        </p>
        <p className="legal-footer"><Link href="/legal/terms">Terms</Link> · <Link href="/legal/privacy">Privacy</Link> · <Link href="/legal">All policies</Link></p>
      </div>
    </div>
  );
}
