import { redirect } from "next/navigation";
import { ActionForm, Submit } from "@/components/ActionForm";
import CommunitySearch from "@/components/CommunitySearch";
import { joinCommunityAction } from "@/lib/actions/member";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;

  const user = await currentUser();

  if (!user) redirect("/login");

  if (!user.emailVerified) {
    redirect("/verify-email");
  }

  const invite =
    next?.match(/^\/join\/([\w-]+)$/)?.[1];

  const inviteGroup = invite
    ? await db.group.findUnique({
        where: {
          inviteCode: invite,
        },
        include: {
          community: true,
        },
      })
    : null;

  await db.community.findMany({
    where: {
      active: true,
      ...(inviteGroup
        ? {
            id: inviteGroup.communityId,
          }
        : {}),
    },
    take: 1,
  });

  return (
    <div className="app auth">
      <div className="screen">
        <h1>Where do you live?</h1>

        <p className="muted">
          You'll see trips and requests from your
          community.
        </p>

        {inviteGroup && (
          <div className="alert info">
            You were invited to{" "}
            <b>{inviteGroup.name}</b> in{" "}
            {inviteGroup.community.name}.
          </div>
        )}

        <ActionForm
          action={joinCommunityAction}
          className="stack"
          hidden={next ? { next } : undefined}
        >
          <label className="field">
            <span>Community</span>

            <CommunitySearch />
          </label>

          <Submit>
            Continue
          </Submit>
        </ActionForm>
      </div>
    </div>
  );
}