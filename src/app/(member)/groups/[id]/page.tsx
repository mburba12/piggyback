import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { inviteUrl } from "@/lib/groups";
import { Avatar, DestLogo, relTime, kindLabel } from "@/components/ui";
import { ActionForm, Submit } from "@/components/ActionForm";
import { InviteShare } from "@/components/InviteShare";
import { groupAction, joinGroupAction } from "@/lib/actions/groups";

export default async function GroupPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ created?: string; joined?: string }> }) {
  const { id } = await params;
  const { created, joined } = await searchParams;
  const me = await requireMember();
  const group = await db.group.findUnique({
    where: { id },
    include: {
      owner: true,
      members: { include: { user: true }, orderBy: { joinedAt: "asc" } },
      trips: { where: { status: { in: ["OPEN", "FULL", "IN_PROGRESS"] } }, orderBy: { departureAt: "asc" }, take: 20 },
      openRequests: { where: { status: "OPEN", neededBy: { gt: new Date() }, order: { status: "PAID" } }, orderBy: { neededBy: "asc" }, take: 20 },
    },
  });
  if (!group || group.communityId !== me.membership.communityId) notFound();
  const member = group.members.find((m) => m.userId === me.id);
  const isOwner = group.ownerId === me.id;
  // Private groups are invisible to non-members (they join with the invite link instead).
  if (!member && group.visibility === "PRIVATE") notFound();
  const priv = group.visibility === "PRIVATE";
  // Private: only the owner hands out the link. Public: any member can.
  const showInvite = isOwner || (member && !priv);
  const url = showInvite ? await inviteUrl(group.inviteCode) : null;
  const qr = url ? await QRCode.toDataURL(url, { margin: 1, width: 360 }) : null;

  return (
    <div className="screen">
      <Link href="/groups" className="back">‹ Groups</Link>
      {created && <div className="alert ok">Group created! Send the invite link below to bring people in.</div>}
      {joined && <div className="alert ok">You joined {group.name}.</div>}
      <div className="row between" style={{ alignItems: "flex-start" }}>
        <div>
          <h1>{priv ? "🔒" : "👥"} {group.name}</h1>
          <div className="muted">{group.members.length} member{group.members.length === 1 ? "" : "s"} · {priv ? "Private — invite only" : "Public — anyone in the community can join"}</div>
        </div>
        <span className={`pill ${priv ? "warn" : "ok"}`}>{priv ? "Private" : "Public"}</span>
      </div>
      {group.description && <p className="muted" style={{ marginTop: 8 }}>{group.description}</p>}

      {!member && (
        <ActionForm action={joinGroupAction} hidden={{ groupId: group.id }}>
          <Submit pendingText="Joining…">Join {group.name}</Submit>
        </ActionForm>
      )}

      {url && (
        <div className="card">
          <h3>Invite people</h3>
          <p className="muted" style={{ marginTop: 4 }}>
            Anyone with this link can join{priv ? " — only send it to people you want in the group" : ""}. They need to be in {me.membership.community.name}.
          </p>
          <InviteShare url={url} groupName={group.name} />
          {qr && (
            <details style={{ marginTop: 10 }}>
              <summary className="muted">Show QR code</summary>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr} alt="Invite QR code" style={{ width: 200, height: 200, marginTop: 8, borderRadius: 12, background: "#fff", padding: 6 }} />
            </details>
          )}
        </div>
      )}
      {member && priv && !isOwner && <p className="muted" style={{ fontSize: 13 }}>This is a private group. Ask {group.owner.name.split(" ")[0]} (the owner) for an invite link to add someone.</p>}

      {member && (
        <>
          <div className="row" style={{ margin: "12px 0" }}>
            <Link href={`/post?type=trip&group=${group.id}`} className="btn sm">+ Trip for this group</Link>
            <Link href={`/post?type=request&group=${group.id}`} className="btn sm secondary">+ Request</Link>
          </div>

          <h2>Trips</h2>
          {group.trips.length === 0 && <p className="muted">No group trips right now. Posts to this group are only visible to its members.</p>}
          {group.trips.map((t) => (
            <Link key={t.id} href={`/trips/${t.id}`} className="card tap" style={{ display: "block" }}>
              <div className="dest">
                <DestLogo name={t.destination} />
                <div><h3>{t.destination} trip</h3><div className="muted">{kindLabel(t.kind)} · leaves {relTime(t.departureAt)}</div></div>
              </div>
            </Link>
          ))}

          <h2>Requests</h2>
          {group.openRequests.length === 0 && <p className="muted">No open group requests.</p>}
          {group.openRequests.map((r) => (
            <Link key={r.id} href="/requests" className="card tap" style={{ display: "block" }}>
              <div className="dest">
                <DestLogo name={r.destination} />
                <div><h3>{r.title}</h3><div className="muted">{r.destination} · needed by {relTime(r.neededBy)}</div></div>
              </div>
            </Link>
          ))}

          <h2>Members</h2>
          <div className="card">
            {group.members.map((m) => (
              <div key={m.id} className="row between" style={{ padding: "6px 0" }}>
                <Link href={`/u/${m.userId}`} className="row">
                  <Avatar name={m.user.name} />
                  <span>{m.user.name}{m.role === "OWNER" ? " · owner" : ""}</span>
                </Link>
                {isOwner && m.userId !== me.id && (
                  <ActionForm action={groupAction} hidden={{ groupId: group.id, op: "remove", userId: m.userId }}>
                    <Submit className="btn sm ghost" pendingText="…">Remove</Submit>
                  </ActionForm>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {isOwner && (
        <div className="card">
          <h3>Group settings</h3>
          <ActionForm action={groupAction} hidden={{ groupId: group.id, op: "visibility" }}>
            <div className="seg" style={{ marginTop: 10 }}>
              <label><input type="radio" name="visibility" value="PUBLIC" defaultChecked={!priv} /><span>👥 Public</span></label>
              <label><input type="radio" name="visibility" value="PRIVATE" defaultChecked={priv} /><span>🔒 Private</span></label>
            </div>
            <Submit className="btn sm secondary" pendingText="Saving…">Save</Submit>
          </ActionForm>
          <ActionForm action={groupAction} hidden={{ groupId: group.id, op: "resetInvite" }}>
            <p className="muted" style={{ marginTop: 12 }}>Link shared with the wrong person? Make a new one. The old link stops working.</p>
            <Submit className="btn sm secondary" pendingText="…">New invite link</Submit>
          </ActionForm>
          <details style={{ marginTop: 12 }}>
            <summary className="muted">Delete group</summary>
            <ActionForm action={groupAction} hidden={{ groupId: group.id, op: "delete" }}>
              <p className="muted" style={{ marginTop: 8 }}>Removes the group for everyone and cancels its open trips and requests.</p>
              <Submit className="btn sm danger" pendingText="Deleting…">Delete {group.name}</Submit>
            </ActionForm>
          </details>
        </div>
      )}
      {member && !isOwner && (
        <ActionForm action={groupAction} hidden={{ groupId: group.id, op: "leave" }}>
          <Submit className="btn ghost" pendingText="Leaving…">Leave group</Submit>
        </ActionForm>
      )}
    </div>
  );
}
