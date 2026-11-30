import { redirect } from "next/navigation";
import { ActionForm, Submit } from "@/components/ActionForm";
import { joinCommunityAction } from "@/lib/actions/member";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!user.emailVerified) redirect("/verify-email");
  // Arriving from a group invite: only offer that group's community.
  const invite = next?.match(/^\/join\/([\w-]+)$/)?.[1];
  const inviteGroup = invite ? await db.group.findUnique({ where: { inviteCode: invite }, include: { community: true } }) : null;
  const communities = await db.community.findMany({ where: { active: true, ...(inviteGroup ? { id: inviteGroup.communityId } : {}) }, include: { subgroups: { orderBy: { name: "asc" } } }, orderBy: { name: "asc" } });
  return (
    <div className="app auth">
      <div className="screen">
        <h1>Where do you live?</h1>
        <p className="muted">You&apos;ll see trips and requests from your community. Your area (hall, building, street) helps neighbors find you.</p>
        {inviteGroup && <div className="alert info">You were invited to <b>{inviteGroup.name}</b> in {inviteGroup.community.name}. Pick your area there, then you can join the group.</div>}
        <ActionForm action={joinCommunityAction} className="stack" hidden={next ? { next } : undefined}>
          <label className="field">
            <span>Community and area</span>
            <select name="subgroupId" required defaultValue={user.membership?.subgroupId ?? ""}>
              <option value="" disabled>Choose…</option>
              {communities.map((c) => (
                <optgroup key={c.id} label={c.name}>
                  {c.subgroups.map((s) => <option key={s.id} value={s.id}>{c.name} — {s.name}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <Submit>Continue</Submit>
        </ActionForm>
      </div>
    </div>
  );
}
