import Link from "next/link";
import { ActionForm, Submit } from "@/components/ActionForm";
import { signupAction } from "@/lib/actions/account";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const invite = next?.match(/^\/join\/([\w-]+)$/)?.[1];
  const inviteGroup = invite ? await db.group.findUnique({ where: { inviteCode: invite } }) : null;
  const communities = await db.community.findMany({
    where: { active: true, ...(inviteGroup ? { id: inviteGroup.communityId } : {}) },
    include: { subgroups: { orderBy: { name: "asc" } } },
    orderBy: { name: "asc" },
  });
  return (
    <div className="app auth">
      <div className="screen">
        <div className="hero">
          <div className="mark">🛍️</div>
          <h1>Join Piggyback</h1>
          <p className="muted">Neighbors running errands for neighbors.</p>
        </div>
        {inviteGroup && <div className="alert info">Create your account to join <b>{inviteGroup.name}</b>.</div>}
        <ActionForm action={signupAction} hidden={next ? { next } : undefined}>
          <label className="field"><span>Name</span><input name="name" autoComplete="name" required /></label>
          <label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" inputMode="email" required /></label>
          <label className="field"><span>Password</span><input name="password" type="password" autoComplete="new-password" minLength={8} required /></label>
          <label className="field">
            <span>School and residence hall</span>
            <select name="subgroupId" required defaultValue="">
              <option value="" disabled>Choose…</option>
              {communities.map((c) => (
                <optgroup key={c.id} label={c.name}>
                  {c.subgroups.map((s) => <option key={s.id} value={s.id}>{c.name} — {s.name}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <p className="muted" style={{ fontSize: 12 }}>We&apos;ll email you a 6-digit code to verify your account. You&apos;ll mostly see members from your own school.</p>
          <Submit pendingText="Creating…">Create account</Submit>
        </ActionForm>
        <p className="muted" style={{ textAlign: "center", marginTop: 16 }}>
          Already a member? <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} style={{ color: "var(--brand)", fontWeight: 600 }}>Sign in</Link>
        </p>
      </div>
    </div>
  );
}
