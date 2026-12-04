import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { ProfileView } from "@/components/ProfileView";
import { ActionForm, Submit } from "@/components/ActionForm";
import { reportUserAction } from "@/lib/actions/member";
import { blockUserAction, unblockUserAction } from "@/lib/actions/account";

export default async function MemberProfile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireMember();
  const m = await db.membership.findUnique({ where: { userId: id } });
  // Members see people from their own school, plus anyone they've ordered with.
  const sharedOrder = m && m.communityId !== me.membership.communityId
    ? await db.order.findFirst({ where: { OR: [{ requesterId: me.id, trip: { runnerId: id } }, { requesterId: id, trip: { runnerId: me.id } }] } })
    : null;
  if (!m || (m.communityId !== me.membership.communityId && !sharedOrder)) notFound();
  const iBlocked = await db.block.findUnique({ where: { blockerId_blockedId: { blockerId: me.id, blockedId: id } } });
  const isMe = id === me.id;
  return (
    <div className="screen">
      <Link href="/home" className="back">‹ Back</Link>
      <ProfileView userId={id} />
      {!isMe && (
        <div className="stack" style={{ marginTop: 12 }}>
          {iBlocked ? (
            <>
              <div className="alert info">You blocked this member. You don&apos;t see each other&apos;s trips or requests.</div>
              <form action={unblockUserAction.bind(null, id)}><button className="btn secondary">Unblock</button></form>
            </>
          ) : (
            <details className="card">
              <summary><b>Block</b> <span className="muted">· hide each other&apos;s trips and requests</span></summary>
              <p className="muted" style={{ marginTop: 8 }}>They won&apos;t be told. Neither of you will see the other&apos;s posts, and you can&apos;t order from each other. Orders already in progress continue.</p>
              <form action={blockUserAction.bind(null, id)}><button className="btn danger">Block member</button></form>
            </details>
          )}
          <details className="card">
            <summary><b>Report</b> <span className="muted">· tell the Piggyback team</span></summary>
            <ActionForm action={reportUserAction} hidden={{ subjectId: id }}>
              <label className="field" style={{ marginTop: 10 }}><textarea name="reason" placeholder="What happened?" required /></label>
              <Submit className="btn secondary">Send report</Submit>
            </ActionForm>
          </details>
        </div>
      )}
    </div>
  );
}
