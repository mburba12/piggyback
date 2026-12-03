import { redirect } from "next/navigation";
import { ActionForm, Submit } from "@/components/ActionForm";
import CommunitySearch from "@/components/CommunitySearch";
import { joinCommunityAction } from "@/lib/actions/member";
import { currentUser } from "@/lib/auth";
import { defaultSubgroupFor } from "@/lib/communities";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!user.emailVerified) redirect("/verify-email");

  // Arriving from a group invite: start with that group's community picked.
  const invite = next?.match(/^\/join\/([\w-]+)$/)?.[1];
  const inviteGroup = invite ? await db.group.findUnique({ where: { inviteCode: invite }, include: { community: true } }) : null;
  const initial = inviteGroup
    ? await defaultSubgroupFor(inviteGroup.communityId)
    : user.membership
      ? { label: user.membership.community.name, subgroupId: user.membership.subgroupId }
      : null;

  return (
    <div className="app auth">
      <div className="screen">
        <h1>{user.membership ? "Change your community" : "Where are you?"}</h1>
        <p className="muted">Search for your school, city or ZIP code. You&apos;ll see trips and requests from people there.</p>
        {inviteGroup && <div className="alert info">You were invited to <b>{inviteGroup.name}</b> in {inviteGroup.community.name}.</div>}
        <ActionForm action={joinCommunityAction} className="stack" hidden={next ? { next } : undefined}>
          <label className="field">
            <span>Community</span>
            <CommunitySearch initial={initial} />
          </label>
          <Submit>Continue</Submit>
        </ActionForm>
      </div>
    </div>
  );
}
