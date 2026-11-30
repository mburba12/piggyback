/**
 * Blocking. A block works both ways: neither member sees the other's trips or requests, and they
 * can't join, accept or order from each other.
 */
import { db } from "./db";
import { audit } from "./audit";

export async function blockedIds(userId: string): Promise<string[]> {
  const rows = await db.block.findMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } });
  return [...new Set(rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId)))];
}

export async function isBlockedBetween(a: string, b: string) {
  return Boolean(await db.block.findFirst({ where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] } }));
}

export async function block(userId: string, targetId: string) {
  if (userId === targetId) throw new Error("You can't block yourself");
  await db.block.upsert({ where: { blockerId_blockedId: { blockerId: userId, blockedId: targetId } }, create: { blockerId: userId, blockedId: targetId }, update: {} });
  await audit("USER_BLOCKED", { userId, detail: targetId });
}

export async function unblock(userId: string, targetId: string) {
  await db.block.deleteMany({ where: { blockerId: userId, blockedId: targetId } });
  await audit("USER_UNBLOCKED", { userId, detail: targetId });
}
