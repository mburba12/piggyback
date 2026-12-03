"use server";
/**
 * Admin actions. Every one is recorded in the audit log (ADMIN_*). Admins can suspend members,
 * review disputes, reports, flags, chargebacks and withdrawals — but can never see passwords or
 * card/bank numbers (Piggyback doesn't have them).
 */
import { revalidatePath } from "next/cache";
import { db } from "../db";
import { requireAdmin } from "../auth";
import { audit } from "../audit";
import { adminRefund, cancelOrder, runnerCancelTrip } from "../orders/service";
import { cardIssuer } from "../cards/issuer";
import { approvePayout, failPayout, releaseOrderHolds, runWeeklyPayouts } from "../wallet";
import { runBackup } from "../backup";
import { formatCents } from "../pricing";
import { notify } from "../notify";
import type { FormState } from "./member";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
const err = (e: unknown): FormState => ({ error: e instanceof Error ? e.message : "Failed" });

export async function createCommunityAction(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const name = str(fd, "name");
  if (name.length < 3) return { error: "Name is too short" };
  const slug = slugify(name);
  if (await db.community.findUnique({ where: { slug } })) return { error: "A community with that name exists" };
  const subgroups = str(fd, "subgroups").split(",").map((s) => s.trim()).filter(Boolean);
  await db.community.create({
    data: {
      name, slug, kind: str(fd, "kind") || "OTHER", emailDomain: str(fd, "emailDomain").replace(/^@/, "") || null, city: str(fd, "city") || null,
      subgroups: { create: (subgroups.length ? subgroups : ["General"]).map((n) => ({ name: n })) },
    },
  });
  await audit("ADMIN_COMMUNITY_CREATED", { actorId: admin.id, detail: name });
  revalidatePath("/admin/communities");
  return { ok: `Created ${name}` };
}

export async function addSubgroupAction(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const communityId = str(fd, "communityId");
  const name = str(fd, "name");
  if (!name) return { error: "Name required" };
  try {
    await db.subgroup.create({ data: { communityId, name } });
  } catch {
    return { error: "That group already exists" };
  }
  await audit("ADMIN_SUBGROUP_ADDED", { actorId: admin.id, detail: name });
  revalidatePath("/admin/communities");
  return { ok: "Added" };
}

export async function toggleCommunityAction(id: string) {
  const admin = await requireAdmin();
  const c = await db.community.findUniqueOrThrow({ where: { id } });
  await db.community.update({ where: { id }, data: { active: !c.active } });
  await audit("ADMIN_COMMUNITY_TOGGLED", { actorId: admin.id, detail: `${c.name} → ${c.active ? "inactive" : "active"}` });
  revalidatePath("/admin/communities");
}

/** Suspend: blocks sign-in to the member app, cancels their open trips/requests (with refunds). */
export async function setSuspendedAction(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const userId = str(fd, "userId");
  if (userId === admin.id) return { error: "You can't suspend yourself" };
  const suspend = str(fd, "suspend") === "1";
  const reason = str(fd, "reason") || "Suspended by admin";
  try {
    await db.user.update({ where: { id: userId }, data: { suspended: suspend, suspendedReason: suspend ? reason : null } });
    if (suspend) {
      const trips = await db.trip.findMany({ where: { runnerId: userId, status: { in: ["OPEN", "FULL"] } } });
      for (const t of trips) await runnerCancelTrip(admin.id, t.id, true);
      const orders = await db.order.findMany({ where: { requesterId: userId, status: { in: ["AWAITING_PAYMENT", "PAID"] }, OR: [{ tripId: null }, { trip: { status: { in: ["OPEN", "FULL"] } } }] } });
      for (const o of orders) await cancelOrder(admin.id, o.id, true);
      await db.payout.updateMany({ where: { userId, status: "PENDING_REVIEW" }, data: { reviewReason: "Account suspended — review before paying" } });
    }
    await audit(suspend ? "ADMIN_SUSPENDED" : "ADMIN_REINSTATED", { userId, actorId: admin.id, detail: suspend ? reason : undefined });
  } catch (e) {
    return err(e);
  }
  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${userId}`);
  return { ok: suspend ? "Suspended" : "Reinstated" };
}

export async function setVerifiedAction(userId: string, verified: boolean) {
  const admin = await requireAdmin();
  await db.user.update({ where: { id: userId }, data: { emailVerified: verified, emailVerifiedAt: verified ? new Date() : null } });
  await audit(verified ? "ADMIN_EMAIL_VERIFIED" : "ADMIN_EMAIL_UNVERIFIED", { userId, actorId: admin.id });
  revalidatePath("/admin/users");
}

export async function setRoleAction(userId: string, role: "ADMIN" | "MEMBER") {
  const admin = await requireAdmin();
  if (userId === admin.id) return;
  await db.user.update({ where: { id: userId }, data: { role } });
  await audit("ADMIN_ROLE_CHANGED", { userId, actorId: admin.id, detail: role });
  revalidatePath("/admin/users");
}

export async function unlockUserAction(userId: string) {
  const admin = await requireAdmin();
  await db.user.update({ where: { id: userId }, data: { lockedUntil: null, failedLogins: 0 } });
  await audit("ADMIN_UNLOCKED", { userId, actorId: admin.id });
  revalidatePath("/admin/review");
  revalidatePath(`/admin/users/${userId}`);
}

export async function setTrustAction(userId: string, level: string) {
  const admin = await requireAdmin();
  const value = level === "TRUSTED" || level === "NEW" ? level : null;
  await db.user.update({ where: { id: userId }, data: { trustOverride: value } });
  await audit("ADMIN_TRUST_SET", { userId, actorId: admin.id, detail: value ?? "automatic" });
  revalidatePath(`/admin/users/${userId}`);
}

/** Manual ledger correction. Adds a new ADJUSTMENT entry; nothing is edited or deleted. */
export async function walletAdjustmentAction(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const userId = str(fd, "userId");
  const cents = Math.round(Number(str(fd, "amount")) * 100);
  const memo = str(fd, "memo");
  if (!cents) return { error: "Enter an amount (negative to deduct)" };
  if (memo.length < 5) return { error: "Explain the adjustment (it's permanent and visible to the member)" };
  await db.walletEntry.create({ data: { userId, type: "ADJUSTMENT", amountCents: cents, memo, availableAt: new Date(), createdById: admin.id } });
  await audit("ADMIN_WALLET_ADJUSTMENT", { userId, actorId: admin.id, detail: `${cents > 0 ? "+" : "−"}${formatCents(Math.abs(cents))}: ${memo}` });
  await notify(userId, "Earnings adjusted", `${cents > 0 ? "+" : "−"}${formatCents(Math.abs(cents))}: ${memo}`, "/wallet");
  revalidatePath(`/admin/users/${userId}`);
  return { ok: "Adjustment recorded" };
}

export async function cancelTripAdminAction(tripId: string) {
  const admin = await requireAdmin();
  await runnerCancelTrip(admin.id, tripId, true);
  await audit("ADMIN_TRIP_CANCELLED", { actorId: admin.id, detail: tripId });
  revalidatePath("/admin/trips");
}

export async function cancelRequestAdminAction(id: string) {
  const admin = await requireAdmin();
  const req = await db.openRequest.findUniqueOrThrow({ where: { id }, include: { order: true } });
  if (req.order && !["COMPLETED", "CANCELLED", "REFUNDED", "NOT_FOUND"].includes(req.order.status)) await cancelOrder(admin.id, req.order.id, true);
  await db.openRequest.update({ where: { id }, data: { status: "CANCELLED" } });
  await audit("ADMIN_REQUEST_CANCELLED", { userId: req.creatorId, actorId: admin.id, detail: req.title });
  revalidatePath("/admin/requests");
}

export async function freezeCardAction(cardId: string) {
  const admin = await requireAdmin();
  const card = await db.virtualCard.findUniqueOrThrow({ where: { id: cardId } });
  await cardIssuer().cancel(card.providerRef);
  await db.virtualCard.update({ where: { id: cardId }, data: { status: "CANCELLED" } });
  const orderIds = card.orderId ? [card.orderId] : (await db.order.findMany({ where: { tripId: card.tripId ?? "-" }, select: { id: true } })).map((o) => o.id);
  for (const orderId of orderIds) await db.orderEvent.create({ data: { orderId, type: "CARD_FROZEN", detail: "Cancelled by admin" } });
  await audit("ADMIN_CARD_FROZEN", { actorId: admin.id, detail: `•${card.last4} (${card.tripId ? `trip ${card.tripId}` : `order ${card.orderId}`})` });
  revalidatePath("/admin/cards");
}

export async function toggleRatingHiddenAction(id: string) {
  const admin = await requireAdmin();
  const r = await db.rating.findUniqueOrThrow({ where: { id } });
  await db.rating.update({ where: { id }, data: { hidden: !r.hidden } });
  await audit("ADMIN_RATING_TOGGLED", { userId: r.toId, actorId: admin.id, detail: r.hidden ? "restored" : "hidden" });
  revalidatePath("/admin/ratings");
}

export async function setReportStatusAction(id: string, status: string) {
  const admin = await requireAdmin();
  const r = await db.report.update({ where: { id }, data: { status } });
  await audit("ADMIN_REPORT_STATUS", { userId: r.subjectId, actorId: admin.id, detail: status });
  revalidatePath("/admin/reports");
  revalidatePath("/admin/review");
}

/**
 * Dispute decision:
 *  - refund: refund the customer (amount, capped) and optionally take it back from the runner's earnings
 *  - release: no refund, the runner's held earnings are released
 *  - dismiss: same as release, marked dismissed
 */
export async function resolveDisputeAction(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const dispute = await db.dispute.findUniqueOrThrow({ where: { id: str(fd, "disputeId") }, include: { order: { include: { holding: true } } } });
  const outcome = str(fd, "outcome");
  const note = str(fd, "note") || "Resolved by admin";
  try {
    if (outcome === "refund") {
      const dollars = Number(str(fd, "amount"));
      const h = dispute.order.holding;
      const max = h ? h.authorizedCents - h.releasedCents : 0;
      const cents = Number.isFinite(dollars) && dollars > 0 ? Math.min(Math.round(dollars * 100), max) : max;
      await adminRefund(admin.id, dispute.orderId, cents, note, { reverseRunner: fd.get("reverseRunner") === "on" });
    }
    await releaseOrderHolds(dispute.orderId); // reversed earnings are already offset; the rest is released
    await db.dispute.update({
      where: { id: dispute.id },
      data: { status: outcome === "refund" ? "RESOLVED_REFUND" : outcome === "release" ? "RESOLVED_RELEASE" : "DISMISSED", resolution: note, resolvedAt: new Date() },
    });
    await db.orderEvent.create({ data: { orderId: dispute.orderId, actorId: admin.id, type: "DISPUTE_RESOLVED", detail: `${outcome}: ${note}` } });
    await audit("ADMIN_DISPUTE_RESOLVED", { actorId: admin.id, detail: `${dispute.orderId} ${outcome}: ${note}` });
  } catch (e) {
    return err(e);
  }
  revalidatePath("/admin/disputes");
  return { ok: "Resolved" };
}

// ───────── review queue ─────────

export async function reviewFlagAction(flagId: string, outcome: "CLEARED" | "ACTIONED") {
  const admin = await requireAdmin();
  const f = await db.fraudFlag.update({ where: { id: flagId }, data: { status: outcome, reviewedById: admin.id, reviewedAt: new Date() } });
  await audit("ADMIN_FLAG_REVIEWED", { userId: f.userId, actorId: admin.id, detail: `${f.kind} → ${outcome}` });
  revalidatePath("/admin/review");
}

export async function approvePayoutAction(payoutId: string) {
  const admin = await requireAdmin();
  await approvePayout(payoutId, admin.id);
  revalidatePath("/admin/review");
  revalidatePath("/admin/payouts");
}

export async function rejectPayoutAction(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const reason = str(fd, "reason") || "Not approved by review";
  await failPayout(str(fd, "payoutId"), reason, "REJECTED", admin.id);
  await audit("ADMIN_PAYOUT_REJECTED", { actorId: admin.id, detail: `${str(fd, "payoutId")}: ${reason}` });
  revalidatePath("/admin/review");
  revalidatePath("/admin/payouts");
  return { ok: "Rejected — the money is back in the member's balance" };
}

export async function setChargebackStatusAction(id: string, status: "WON" | "LOST" | "ACCEPTED") {
  const admin = await requireAdmin();
  const c = await db.chargeback.update({ where: { id }, data: { status } });
  if (status !== "LOST" && c.orderId) {
  await releaseOrderHolds(c.orderId);
}
  await audit("ADMIN_CHARGEBACK", { userId: c.userId, actorId: admin.id, detail: `${c.providerRef} → ${status}` });
  revalidatePath("/admin/review");
}

export async function runWeeklyPayoutsNowAction(): Promise<FormState> {
  const admin = await requireAdmin();
  const key = `manual-${new Date().toISOString().slice(0, 16)}`;
  const r = await runWeeklyPayouts(key);
  await audit("ADMIN_WEEKLY_PAYOUTS_RUN", { actorId: admin.id, detail: JSON.stringify(r) });
  revalidatePath("/admin/payouts");
  return { ok: `Paid ${r.paid} member(s), ${r.review} sent to review, ${r.skipped} skipped (nothing available or not connected).` };
}

export async function runBackupNowAction(): Promise<FormState> {
  const admin = await requireAdmin();
  try {
    const r = await runBackup();
    await audit("ADMIN_BACKUP_RUN", { actorId: admin.id, detail: JSON.stringify(r) });
    revalidatePath("/admin/backups");
    return "skipped" in r ? { error: `Skipped: ${r.skipped}` } : { ok: `Encrypted backup written (${Math.round(r.bytes / 1024)} KB)` };
  } catch (e) {
    return err(e);
  }
}
