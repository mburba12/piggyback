/**
 * Member earnings ("wallet") and payouts.
 *
 *   Delivery confirmed → EARNING (pending) → 24-hour review → available → payout
 *
 * - Free weekly payout every Friday (all available earnings) or instant cash out (1%, min $0.50)
 *   to a linked debit card.
 * - The ledger is append-only: every dollar is an entry, nothing is deleted. A balance is the sum
 *   of entries. Reversals and returned payouts are new entries, never edits to old ones.
 * - Disputes and chargebacks put an order's pending earnings on hold until an admin decides.
 * - Withdrawal limits depend on trust level; anything over the limit (or unusual) waits for
 *   admin review.
 */
import { db } from "./db";
import { audit } from "./audit";
import { notify } from "./notify";
import { formatCents } from "./pricing";
import { flag } from "./fraud";
import { limitsFor } from "./account";
import { payoutsProvider } from "./payments/payouts";

export class WalletError extends Error {}

export const REVIEW_HOURS = 24;
export const INSTANT_FEE_RATE = 0.01;
export const INSTANT_FEE_MIN_CENTS = 50;
export const MIN_PAYOUT_CENTS = 100;
export const PAYOUT_WEEKDAY = 5; // Friday
export const PAYOUT_HOUR = 9; // 9 AM server time

export function instantFeeCents(amountCents: number) {
  return Math.max(INSTANT_FEE_MIN_CENTS, Math.ceil(amountCents * INSTANT_FEE_RATE));
}

/** Next Friday payout moment (today if it's Friday before 9 AM). */
export function nextFreePayout(now = new Date()) {
  const d = new Date(now);
  d.setHours(PAYOUT_HOUR, 0, 0, 0);
  let add = (PAYOUT_WEEKDAY - d.getDay() + 7) % 7;
  if (add === 0 && now >= d) add = 7;
  d.setDate(d.getDate() + add);
  return d;
}

export async function balances(userId: string, now = new Date()) {
  const entries = await db.walletEntry.findMany({ where: { userId } });
  let total = 0, pending = 0, lifetime = 0;
  for (const e of entries) {
    total += e.amountCents;
    if (e.type === "EARNING" && (e.onHold || e.availableAt > now)) pending += e.amountCents;
    if (e.type === "EARNING" || e.type === "REVERSAL") lifetime += e.amountCents;
  }
  const completedRuns = await db.order.count({ where: { trip: { runnerId: userId }, status: "COMPLETED" } });
  const onHold = entries.filter((e) => e.type === "EARNING" && e.onHold).reduce((s, e) => s + e.amountCents, 0);
  return { availableCents: total - pending, pendingCents: pending, onHoldCents: onHold, lifetimeCents: lifetime, completedRuns, nextFreePayout: nextFreePayout(now) };
}

/** Runner earnings for a delivered order; clears the 24-hour review automatically. */
export async function creditEarning(userId: string, orderId: string, amountCents: number, memo: string, at = new Date()) {
  if (amountCents <= 0) return;
  const exists = await db.walletEntry.findFirst({ where: { orderId, userId, type: "EARNING" } });
  if (exists) return; // idempotent
  await db.walletEntry.create({
    data: { userId, orderId, type: "EARNING", amountCents, memo, availableAt: new Date(at.getTime() + REVIEW_HOURS * 3600_000) },
  });
}

/** Dispute / chargeback: freeze the order's earnings that are still in review. */
export async function holdOrderEarnings(orderId: string, reason: string) {
  const r = await db.walletEntry.updateMany({ where: { orderId, type: "EARNING", onHold: false, availableAt: { gt: new Date() } }, data: { onHold: true, holdReason: reason } });
  return r.count;
}

export async function releaseOrderHolds(orderId: string) {
  await db.walletEntry.updateMany({ where: { orderId, type: "EARNING", onHold: true }, data: { onHold: false, holdReason: null } });
}

/** Take back a runner's earning (refund decided against the runner). Adds a REVERSAL entry. */
export async function reverseOrderEarnings(orderId: string, reason: string, maxCents?: number) {
  const earnings = await db.walletEntry.findMany({ where: { orderId, type: "EARNING" } });
  for (const e of earnings) {
    const already = await db.walletEntry.aggregate({ where: { orderId, userId: e.userId, type: "REVERSAL" }, _sum: { amountCents: true } });
    const left = e.amountCents + (already._sum.amountCents ?? 0);
    const amount = Math.min(left, maxCents ?? left);
    if (amount <= 0) continue;
    // The original stays in the ledger (and becomes "available"); the reversal offsets it.
    await db.walletEntry.update({ where: { id: e.id }, data: { onHold: false, holdReason: `Reversed: ${reason}`, availableAt: new Date() } });
    await db.walletEntry.create({ data: { userId: e.userId, orderId, type: "REVERSAL", amountCents: -amount, memo: reason, availableAt: new Date() } });
    await notify(e.userId, "Earnings adjusted", `${formatCents(amount)} was taken back after a dispute: ${reason}`, "/wallet");
  }
}

async function payoutReady(userId: string) {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId } });
  if (!u.payoutsEnabled || !u.stripeAccountId) throw new WalletError("Connect your payment account to get paid");
  if (u.suspended) throw new WalletError("Your account is suspended");
  return u;
}

async function paidInWindow(userId: string, method: "STANDARD" | "INSTANT", sinceMs: number) {
  const r = await db.payout.aggregate({
    where: { userId, method, status: { in: ["PROCESSING", "PAID", "PENDING_REVIEW"] }, createdAt: { gt: new Date(Date.now() - sinceMs) } },
    _sum: { amountCents: true, feeCents: true },
    _count: true,
  });
  return { cents: (r._sum.amountCents ?? 0) + (r._sum.feeCents ?? 0), count: r._count };
}

/**
 * Creates a payout: reserves the money in the ledger first (so it can't be spent twice), then
 * sends it — unless it needs admin review.
 */
async function createPayout(userId: string, method: "STANDARD" | "INSTANT", grossCents: number, idempotencyKey: string, reviewReason: string | null) {
  const u = await payoutReady(userId);
  const fee = method === "INSTANT" ? instantFeeCents(grossCents) : 0;
  const net = grossCents - fee;
  if (net <= 0) throw new WalletError("Amount is too small to cash out");
  const provider = payoutsProvider();

  const payout = await db.$transaction(async (tx) => {
    const existing = await tx.payout.findUnique({ where: { idempotencyKey } });
    if (existing) return existing; // duplicate request
    // Re-check the balance inside the transaction.
    const now = new Date();
    const entries = await tx.walletEntry.findMany({ where: { userId } });
    const available = entries.reduce((s, e) => s + e.amountCents, 0) - entries.filter((e) => e.type === "EARNING" && (e.onHold || e.availableAt > now)).reduce((s, e) => s + e.amountCents, 0);
    if (grossCents > available) throw new WalletError(`You have ${formatCents(Math.max(0, available))} available`);
    const p = await tx.payout.create({
      data: {
        userId, method, amountCents: net, feeCents: fee, idempotencyKey, provider: provider.name,
        status: reviewReason ? "PENDING_REVIEW" : "PROCESSING", reviewReason, destinationLabel: u.payoutLabel,
      },
    });
    await tx.walletEntry.create({ data: { userId, payoutId: p.id, type: "WITHDRAWAL", amountCents: -net, memo: method === "INSTANT" ? "Instant cash out" : "Weekly payout", availableAt: now } });
    if (fee) await tx.walletEntry.create({ data: { userId, payoutId: p.id, type: "INSTANT_FEE", amountCents: -fee, memo: "Instant cash out fee (1%, min $0.50)", availableAt: now } });
    return p;
  });

  await audit("WITHDRAWAL", { userId, detail: `${method} ${formatCents(net)}${fee ? ` + ${formatCents(fee)} fee` : ""}${reviewReason ? ` — held for review: ${reviewReason}` : ""}` });
  if (payout.status === "PROCESSING") await sendPayout(payout.id);
  return db.payout.findUniqueOrThrow({ where: { id: payout.id } });
}

/** Sends an approved payout through Stripe (or the simulator). Failures return the money. */
export async function sendPayout(payoutId: string) {
  const p = await db.payout.findUniqueOrThrow({ where: { id: payoutId }, include: { user: true } });
  if (!["PROCESSING"].includes(p.status) || p.providerRef) return p;
  try {
    const res = await payoutsProvider().send({ accountId: p.user.stripeAccountId!, amountCents: p.amountCents, method: p.method as "STANDARD" | "INSTANT", idempotencyKey: p.idempotencyKey, payoutId: p.id });
    await db.payout.update({ where: { id: p.id }, data: { providerRef: res.ref, ...(res.status === "paid" ? { status: "PAID", paidAt: new Date() } : {}) } });
    await notify(p.userId, p.method === "INSTANT" ? "Cash out sent" : "Weekly payout sent", `${formatCents(p.amountCents)} is on its way to ${p.destinationLabel ?? "your account"}.`, "/wallet");
  } catch (e) {
    await failPayout(p.id, e instanceof Error ? e.message : "Payout failed");
  }
}

/** Payout failed or was rejected: put the money back in the member's balance (new entry). */
export async function failPayout(payoutId: string, reason: string, status: "FAILED" | "REJECTED" = "FAILED", reviewerId?: string) {
  const p = await db.payout.findUniqueOrThrow({ where: { id: payoutId } });
  if (["FAILED", "REJECTED", "PAID"].includes(p.status)) return;
  await db.payout.update({ where: { id: p.id }, data: { status, failureReason: reason, reviewedById: reviewerId ?? p.reviewedById } });
  await db.walletEntry.create({ data: { userId: p.userId, payoutId: p.id, type: "WITHDRAWAL_RETURNED", amountCents: p.amountCents + p.feeCents, memo: `${status === "REJECTED" ? "Payout not approved" : "Payout failed"}: ${reason}`, availableAt: new Date() } });
  await audit("WITHDRAWAL_FAILED", { userId: p.userId, actorId: reviewerId ?? null, detail: `${formatCents(p.amountCents)}: ${reason}` });
  await notify(p.userId, "Payout didn't go through", `${formatCents(p.amountCents + p.feeCents)} is back in your available balance. ${reason}`, "/wallet");
}

export async function approvePayout(payoutId: string, adminId: string) {
  const p = await db.payout.findUniqueOrThrow({ where: { id: payoutId } });
  if (p.status !== "PENDING_REVIEW") throw new WalletError("This payout isn't waiting for review");
  await db.payout.update({ where: { id: p.id }, data: { status: "PROCESSING", reviewedById: adminId } });
  await audit("ADMIN_PAYOUT_APPROVED", { userId: p.userId, actorId: adminId, detail: formatCents(p.amountCents) });
  await sendPayout(p.id);
}

/** Instant cash out to the member's linked debit card. */
export async function instantCashOut(userId: string, grossCents: number, requestKey: string) {
  const u = await payoutReady(userId);
  if (!u.instantPayoutsEnabled) throw new WalletError("Instant cash out needs a debit card on file. Your weekly payout is free.");
  if (grossCents < MIN_PAYOUT_CENTS) throw new WalletError(`Minimum cash out is ${formatCents(MIN_PAYOUT_CENTS)}`);
  const { level, instantPerDayCents } = await limitsFor(userId);
  const today = await paidInWindow(userId, "INSTANT", 86_400_000);

  let review: string | null = null;
  if (today.cents + grossCents > instantPerDayCents) review = `Over the ${level.toLowerCase()} instant limit of ${formatCents(instantPerDayCents)}/day`;
  if (today.count >= 3) {
    review = "More than 3 instant cash outs in 24 hours";
    await flag(userId, "UNUSUAL_PAYOUT", review);
  }
  if (u.paymentConnectedAt && Date.now() - u.paymentConnectedAt.getTime() < 48 * 3600_000 && grossCents >= 50_00) {
    review = "Cash out within 48 hours of changing payout details";
    await flag(userId, "UNUSUAL_PAYOUT", `${review} (${formatCents(grossCents)})`);
  }
  return createPayout(userId, "INSTANT", grossCents, `instant-${userId}-${requestKey}`, review);
}

/** Free weekly payout for one member (all available earnings). */
export async function weeklyPayoutFor(userId: string, weekKey: string) {
  const { availableCents } = await balances(userId);
  if (availableCents < MIN_PAYOUT_CENTS) return null;
  const { level, weeklyPayoutCents } = await limitsFor(userId);
  const review = availableCents > weeklyPayoutCents ? `Over the ${level.toLowerCase()} weekly limit of ${formatCents(weeklyPayoutCents)}` : null;
  return createPayout(userId, "STANDARD", availableCents, `weekly-${userId}-${weekKey}`, review);
}

/** Friday job: pay everyone with an available balance and a connected payout account. */
export async function runWeeklyPayouts(weekKey: string) {
  const users = await db.user.findMany({ where: { payoutsEnabled: true, suspended: false, walletEntries: { some: {} } }, select: { id: true } });
  let paid = 0, review = 0, skipped = 0;
  for (const u of users) {
    try {
      const p = await weeklyPayoutFor(u.id, weekKey);
      if (!p) skipped++;
      else if (p.status === "PENDING_REVIEW") review++;
      else paid++;
    } catch {
      skipped++;
    }
  }
  return { paid, review, skipped };
}

/**
 * Driver earnings per calendar year (UTC): earnings minus dispute reversals; payouts and fees aren't
 * earnings. Always includes the current year. Newest year first.
 */
export async function earningsByYear(userId: string, now = new Date()): Promise<{ year: number; cents: number; orders: number }[]> {
  const entries = await db.walletEntry.findMany({ where: { userId, type: { in: ["EARNING", "REVERSAL"] } }, select: { type: true, amountCents: true, createdAt: true } });
  const by = new Map<number, { cents: number; orders: number }>([[now.getUTCFullYear(), { cents: 0, orders: 0 }]]);
  for (const e of entries) {
    const y = e.createdAt.getUTCFullYear();
    const row = by.get(y) ?? { cents: 0, orders: 0 };
    row.cents += e.amountCents;
    if (e.type === "EARNING") row.orders += 1;
    by.set(y, row);
  }
  return [...by.entries()].map(([year, r]) => ({ year, ...r })).sort((a, b) => b.year - a.year);
}
