import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionForm, Submit } from "@/components/ActionForm";
import { joinByInviteAction } from "@/lib/actions/groups";

export const dynamic = "force-dynamic";

/** Invite link landing page: /join/<code>. Works signed out (sign in or sign up, then come back). */
export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const group = await db.group.findUnique({ where: { inviteCode: code }, include: { community: true, owner: true, _count: { select: { members: true } } } });
  const user = await currentUser();
  const next = `/join/${code}`;

  const shell = (body: React.ReactNode) => (
    <div className="app">
      <div className="screen">
        <div className="hero">
          <img className="mark logo" src="/logo-160.webp" alt="Piggyback" width={88} height={88} />
          <h1>{group ? `Join ${group.name}` : "Invite link"}</h1>
        </div>
        {body}
      </div>
    </div>
  );

  if (!group) {
    return shell(
      <>
        <div className="alert error">This invite link is no longer valid. Ask whoever sent it for a new one.</div>
        <Link href="/home" className="btn secondary">Open Piggyback</Link>
      </>,
    );
  }

  const info = (
    <div className="card">
      <div className="row between">
        <b>{group.visibility === "PRIVATE" ? "🔒 Private group" : "👥 Public group"}</b>
        <span className="muted">{group._count.members} member{group._count.members === 1 ? "" : "s"}</span>
      </div>
      <div className="muted">In {group.community.name} · started by {group.owner.name.split(" ")[0]}</div>
      {group.description && <p className="muted" style={{ marginTop: 6, marginBottom: 0 }}>{group.description}</p>}
    </div>
  );

  if (!user) {
    return shell(
      <>
        {info}
        <p className="muted">{group.owner.name.split(" ")[0]} invited you to their group on Piggyback, where neighbors pick things up for each other on trips they&apos;re already taking.</p>
        <div className="stack">
          <Link href={`/signup?next=${encodeURIComponent(next)}`} className="btn">Create an account to join</Link>
          <Link href={`/login?next=${encodeURIComponent(next)}`} className="btn secondary">I already have an account</Link>
        </div>
      </>,
    );
  }
  if (user.suspended) redirect("/suspended");
  if (!user.membership) redirect(`/onboarding?next=${encodeURIComponent(next)}`);
  if (await db.groupMember.findUnique({ where: { groupId_userId: { groupId: group.id, userId: user.id } } })) redirect(`/groups/${group.id}`);

  if (user.membership.communityId !== group.communityId) {
    return shell(
      <>
        {info}
        <div className="alert error">
          This group is in <b>{group.community.name}</b>, but your Piggyback community is <b>{user.membership.community.name}</b>. Groups are for members of the same community.
        </div>
        <div className="stack">
          <Link href={`/onboarding?next=${encodeURIComponent(next)}`} className="btn secondary">Switch my community to {group.community.name}</Link>
          <Link href="/home" className="btn ghost">Not now</Link>
        </div>
      </>,
    );
  }

  return shell(
    <>
      {info}
      <ActionForm action={joinByInviteAction} hidden={{ code }}>
        <Submit pendingText="Joining…">Join {group.name}</Submit>
      </ActionForm>
      <Link href="/home" className="btn ghost" style={{ marginTop: 8 }}>Not now</Link>
    </>,
  );
}
