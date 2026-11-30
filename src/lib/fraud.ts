/**
 * Automatic fraud flags for the admin review queue. Flags never block anyone by themselves —
 * an admin decides (clear, or act: suspend / reverse / reject payout). One open flag per kind
 * per member, so repeated triggers don't flood the queue.
 */
import { db } from "./db";

export type FlagKind = "EXCESSIVE_ORDERS" | "EXCESSIVE_CANCELLATIONS" | "SHARED_SOURCE" | "UNUSUAL_PAYOUT" | "PAYMENT_FAILED" | "CHARGEBACK";

export const THRESHOLDS = {
  ordersPer24h: 10,
  cancellationsPer7d: 3,
  accountsPerSource: 3,
};

export async function flag(userId: string, kind: FlagKind, detail: string) {
  const open = await db.fraudFlag.findFirst({ where: { userId, kind, status: "OPEN" } });
  if (open) {
    await db.fraudFlag.update({ where: { id: open.id }, data: { detail: `${open.detail}\n${new Date().toISOString().slice(0, 16)} ${detail}`.slice(-2000) } });
    return open;
  }
  return db.fraudFlag.create({ data: { userId, kind, detail } });
}

export async function checkOrderVelocity(userId: string) {
  const n = await db.order.count({ where: { requesterId: userId, createdAt: { gt: new Date(Date.now() - 86_400_000) } } });
  if (n > THRESHOLDS.ordersPer24h) await flag(userId, "EXCESSIVE_ORDERS", `${n} orders in 24 hours`);
}

export async function checkCancellations(userId: string) {
  const n = await db.orderEvent.count({ where: { actorId: userId, type: { in: ["CANCELLED", "REQUEST_CANCELLED"] }, createdAt: { gt: new Date(Date.now() - 7 * 86_400_000) } } });
  if (n >= THRESHOLDS.cancellationsPer7d) await flag(userId, "EXCESSIVE_CANCELLATIONS", `${n} cancellations in 7 days`);
}

const LOCAL_IP = /^(127\.|::1$|::ffff:127\.|localhost)/;

/** Several accounts created from the same network address or the same device. */
export async function checkSharedSource(user: { id: string; signupIp: string | null; deviceId: string | null }) {
  const ors = [
    ...(user.signupIp && !LOCAL_IP.test(user.signupIp) ? [{ signupIp: user.signupIp }] : []),
    ...(user.deviceId ? [{ deviceId: user.deviceId }] : []),
  ];
  if (!ors.length) return;
  const others = await db.user.findMany({ where: { id: { not: user.id }, OR: ors }, select: { id: true, email: true } });
  if (others.length + 1 >= THRESHOLDS.accountsPerSource) {
    await flag(user.id, "SHARED_SOURCE", `${others.length + 1} accounts from the same device or network: ${others.map((o) => o.email).join(", ")}`);
  }
}
