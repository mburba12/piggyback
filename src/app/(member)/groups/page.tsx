import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { ActionForm, Submit } from "@/components/ActionForm";
import { joinGroupAction } from "@/lib/actions/groups";

export default async function GroupsPage() {
  const me = await requireMember();
  const [mine, publicGroups] = await Promise.all([
    db.group.findMany({
      where: { members: { some: { userId: me.id } } },
      include: { _count: { select: { members: true } } },
      orderBy: { name: "asc" },
    }),
    db.group.findMany({
      where: { communityId: me.membership.communityId, visibility: "PUBLIC", members: { none: { userId: me.id } } },
      include: { _count: { select: { members: true } }, owner: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return (
    <div className="screen">
      <Link href="/home" className="back">‹ Trips</Link>
      <div className="topbar">
        <div>
          <div className="sub">{me.membership.community.name}</div>
          <h1>Groups</h1>
        </div>
        <Link href="/groups/new" className="btn sm">+ New group</Link>
      </div>
      <p className="muted" style={{ marginBottom: 12 }}>
        Make a group for your friends, floor, team or club. Post trips and requests that only the group sees, and invite people with a link.
      </p>

      <h2>Your groups</h2>
      {mine.length === 0 && (
        <div className="empty">
          <p><b>You&apos;re not in any groups yet.</b></p>
          <p>Create one, or join a public group below.</p>
          <Link href="/groups/new" className="btn" style={{ marginTop: 8 }}>Create a group</Link>
        </div>
      )}
      {mine.map((g) => (
        <Link key={g.id} href={`/groups/${g.id}`} className="card tap" style={{ display: "block" }}>
          <div className="row between">
            <h3>{g.visibility === "PRIVATE" ? "🔒" : "👥"} {g.name}</h3>
            <span className={`pill ${g.visibility === "PRIVATE" ? "warn" : "ok"}`}>{g.visibility === "PRIVATE" ? "Private" : "Public"}</span>
          </div>
          <div className="muted">{g._count.members} member{g._count.members === 1 ? "" : "s"}{g.ownerId === me.id ? " · You own this group" : ""}</div>
          {g.description && <p className="muted" style={{ marginTop: 6, marginBottom: 0 }}>{g.description}</p>}
        </Link>
      ))}

      <h2>Public groups in {me.membership.community.name}</h2>
      {publicGroups.length === 0 && <p className="muted">No other public groups yet.</p>}
      {publicGroups.map((g) => (
        <div key={g.id} className="card">
          <div className="row between">
            <h3>👥 {g.name}</h3>
            <span className="muted" style={{ fontSize: 13 }}>{g._count.members} member{g._count.members === 1 ? "" : "s"}</span>
          </div>
          <div className="muted">Started by {g.owner.name.split(" ")[0]}</div>
          {g.description && <p className="muted" style={{ marginTop: 6 }}>{g.description}</p>}
          <ActionForm action={joinGroupAction} hidden={{ groupId: g.id }}>
            <Submit className="btn sm secondary" pendingText="Joining…">Join group</Submit>
          </ActionForm>
        </div>
      ))}
      <p className="muted" style={{ marginTop: 16, fontSize: 13 }}>Private groups don&apos;t appear here. You join them with an invite link from the group&apos;s owner.</p>
    </div>
  );
}
