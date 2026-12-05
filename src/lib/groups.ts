/**
 * Member-made groups inside a community.
 *  - PUBLIC: listed for everyone in the community; anyone there can join.
 *  - PRIVATE: hidden; joined only with the invite link, which only the owner sees.
 * Trips and requests posted to a group are visible only to its members.
 */
import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { db } from "./db";
import { lanAddresses } from "./lan";

export class GroupError extends Error {}

export const GROUP_VISIBILITIES = ["PUBLIC", "PRIVATE"] as const;
export type GroupVisibility = (typeof GROUP_VISIBILITIES)[number];

const newInviteCode = () => randomBytes(9).toString("base64url"); // 12 chars, unguessable

/** Prisma `where` for trips/requests a member may see: community-wide ones plus their groups'. */
export function visibleTo(userId: string, communityId: string) {
  return { communityId, OR: [{ groupId: null }, { group: { members: { some: { userId } } } }] };
}

/** Can this member see a trip/request in this community, given its groupId? */
export async function canSee(userId: string, communityId: string, item: { communityId: string; groupId: string | null }) {
  if (item.communityId !== communityId) return false;
  if (!item.groupId) return true;
  return isMember(item.groupId, userId);
}

export async function isMember(groupId: string, userId: string) {
  return Boolean(await db.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } } }));
}

/** Throws unless the user belongs to the group (used when posting to a group). */
export async function assertCanPostTo(groupId: string | null, userId: string, communityId: string) {
  if (!groupId) return null;
  const g = await db.group.findUnique({ where: { id: groupId } });
  if (!g || g.communityId !== communityId || !(await isMember(groupId, userId))) throw new GroupError("You can only post to groups you're in");
  return g;
}

export async function myGroups(userId: string) {
  return db.group.findMany({
    where: { members: { some: { userId } } },
    include: { _count: { select: { members: true } } },
    orderBy: { name: "asc" },
  });
}

export async function createGroup(p: { userId: string; communityId: string; name: string; description?: string | null; visibility: string }) {
  const name = p.name.trim();
  if (name.length < 2 || name.length > 60) throw new GroupError("Group name must be 2–60 characters");
  if (!GROUP_VISIBILITIES.includes(p.visibility as GroupVisibility)) throw new GroupError("Choose public or private");
  const owned = await db.group.count({ where: { ownerId: p.userId } });
  if (owned >= 20) throw new GroupError("You can own up to 20 groups");
  const clash = await db.group.findFirst({ where: { communityId: p.communityId, name } });
  if (clash) throw new GroupError("There's already a group with that name in your community");
  return db.group.create({
    data: {
      communityId: p.communityId,
      name,
      description: p.description?.trim().slice(0, 300) || null,
      visibility: p.visibility,
      ownerId: p.userId,
      inviteCode: newInviteCode(),
      members: { create: { userId: p.userId, role: "OWNER" } },
    },
  });
}

/** Join a PUBLIC group from the group list. Private groups need the invite link. */
export async function joinPublicGroup(userId: string, communityId: string, groupId: string) {
  const g = await db.group.findUnique({ where: { id: groupId } });
  if (!g || g.communityId !== communityId) throw new GroupError("Group not found");
  if (g.visibility !== "PUBLIC") throw new GroupError("This group is private — ask the owner for an invite link");
  await addMember(g.id, userId);
  return g;
}

/** Join with an invite link (works for public and private groups). */
export async function joinByInvite(userId: string, communityId: string, code: string) {
  const g = await db.group.findUnique({ where: { inviteCode: code }, include: { community: true } });
  if (!g) throw new GroupError("This invite link is no longer valid — ask for a new one");
  if (g.communityId !== communityId) throw new GroupError(`This group is in ${g.community.name}. Switch your community to join it.`);
  await addMember(g.id, userId);
  return g;
}

async function addMember(groupId: string, userId: string) {
  await db.groupMember.upsert({ where: { groupId_userId: { groupId, userId } }, create: { groupId, userId }, update: {} });
}

export async function leaveGroup(userId: string, groupId: string) {
  const m = await db.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } } });
  if (!m) return;
  if (m.role === "OWNER") throw new GroupError("You own this group — delete it instead of leaving");
  await db.groupMember.delete({ where: { id: m.id } });
}

async function ownedGroup(userId: string, groupId: string) {
  const g = await db.group.findUnique({ where: { id: groupId } });
  if (!g || g.ownerId !== userId) throw new GroupError("Only the group's owner can do that");
  return g;
}

export async function setVisibility(userId: string, groupId: string, visibility: string) {
  await ownedGroup(userId, groupId);
  if (!GROUP_VISIBILITIES.includes(visibility as GroupVisibility)) throw new GroupError("Choose public or private");
  return db.group.update({ where: { id: groupId }, data: { visibility } });
}

/** New invite link; the old one stops working. */
export async function resetInvite(userId: string, groupId: string) {
  await ownedGroup(userId, groupId);
  return db.group.update({ where: { id: groupId }, data: { inviteCode: newInviteCode() } });
}

export async function removeMember(ownerId: string, groupId: string, userId: string) {
  await ownedGroup(ownerId, groupId);
  if (userId === ownerId) throw new GroupError("You can't remove yourself");
  await db.groupMember.deleteMany({ where: { groupId, userId } });
}

/**
 * Delete a group. Its open trips and requests are cancelled (never turned community-wide, so
 * private posts don't leak). Blocked while any of its trips has an order in progress.
 */
export async function deleteGroup(userId: string, groupId: string) {
  await ownedGroup(userId, groupId);
  const active = await db.trip.count({ where: { groupId, status: { in: ["OPEN", "FULL", "IN_PROGRESS"] }, orders: { some: { status: { notIn: ["CANCELLED", "REFUNDED", "NOT_FOUND", "COMPLETED"] } } } } });
  if (active) throw new GroupError("This group has trips with active orders. Finish or cancel them first.");
  await db.openRequest.updateMany({ where: { groupId, status: "OPEN" }, data: { status: "CANCELLED" } });
  await db.trip.updateMany({ where: { groupId, status: { in: ["OPEN", "FULL"] } }, data: { status: "CANCELLED" } });
  // Keep order history: past (closed) posts are detached from the group; feeds only show open ones.
  await db.trip.updateMany({ where: { groupId }, data: { groupId: null } });
  await db.openRequest.updateMany({ where: { groupId }, data: { groupId: null } });
  await db.group.delete({ where: { id: groupId } });
}

/**
 * Absolute invite URL. PUBLIC_URL wins in production. Locally, a localhost address is swapped
 * for this PC's Wi-Fi address so the link works when sent to someone's phone.
 */
export async function inviteUrl(code: string) {
  if (process.env.PUBLIC_URL) return `${process.env.PUBLIC_URL.replace(/\/$/, "")}/join/${code}`;
  const h = await headers();
  const proto = h.get("x-forwarded-proto")?.split(",")[0].trim() || "http";
  let host = h.get("x-forwarded-host") || h.get("host") || "localhost:3400";
  const [hostname, port] = host.split(":");
  if (["localhost", "127.0.0.1", "[::1]"].includes(hostname)) {
    const ip = lanAddresses()[0];
    if (ip) host = port ? `${ip}:${port}` : ip;
  }
  return `${proto}://${host}/join/${code}`;
}

/**
 * Runs / Requests scope. Default is the member's first group; `g=all` shows everything they may
 * see in the community; `g=<id>` shows one of their groups. Members with no groups see the community.
 */
export async function feedScope(userId: string, communityId: string, g: string | undefined) {
  const groups = await db.group.findMany({ where: { communityId, members: { some: { userId } } }, select: { id: true, name: true }, orderBy: { name: "asc" } });
  const picked = g && g !== "all" ? groups.find((x) => x.id === g) : undefined;
  const current = picked ? picked.id : g === "all" || !groups.length ? "all" : groups[0].id;
  const where = current === "all" ? visibleTo(userId, communityId) : { communityId, groupId: current };
  return { groups, current, where };
}
