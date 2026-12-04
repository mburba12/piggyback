/**
 * Account types, trust level and marketplace limits.
 *
 *  BROWSER          signed in with a verified email, but no payment account yet.
 *                   Can browse schools, halls, groups, requests and runs.
 *  VERIFIED MEMBER  email verified + payment account connected (how they pay AND how they get
 *                   paid). Can place orders, accept runs, post requests, earn and cash out.
 *
 *  NEW vs TRUSTED   new accounts get lower limits until they have a track record.
 */
import { db } from "./db";
import { ACTIVE_ORDER_STATUSES } from "./constants";

export class AccountError extends Error {}

type PaymentFields = { emailVerified: boolean; paymentMethodId: string | null; payoutsEnabled: boolean; suspended?: boolean };

export function paymentConnected(u: Pick<PaymentFields, "paymentMethodId" | "payoutsEnabled">) {
  return Boolean(u.paymentMethodId) && u.payoutsEnabled;
}

export function accountType(u: PaymentFields): "BROWSER" | "VERIFIED" {
  return u.emailVerified && paymentConnected(u) ? "VERIFIED" : "BROWSER";
}

export const DRIVER_MIN_AGE = 18;

/** Whole years old on `now`. */
export function ageOn(birth: Date, now = new Date()): number {
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const m = now.getUTCMonth() - birth.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < birth.getUTCDate())) age--;
  return age;
}

/** Drivers (posting runs, accepting requests) must be 18+. null = OK. */
export function driverAgeProblem(u: { birthDate: Date | null }): "NEEDS_BIRTHDATE" | "UNDER_18" | null {
  if (!u.birthDate) return "NEEDS_BIRTHDATE";
  return ageOn(u.birthDate) >= DRIVER_MIN_AGE ? null : "UNDER_18";
}

export const UNDER_18_MESSAGE = "You must be 18 or older to drive on Piggyback. You can still order.";

export const TRUST_RULES = { minCompleted: 5, minAgeDays: 14 };

export const LIMITS = {
  NEW: { activeOrders: 3, activeRuns: 3, instantPerDayCents: 100_00, weeklyPayoutCents: 500_00 },
  TRUSTED: { activeOrders: 10, activeRuns: 10, instantPerDayCents: 500_00, weeklyPayoutCents: 5_000_00 },
} as const;

export async function trustLevel(userId: string): Promise<"NEW" | "TRUSTED"> {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { createdAt: true, trustOverride: true } });
  if (u.trustOverride === "TRUSTED" || u.trustOverride === "NEW") return u.trustOverride;
  const ageDays = (Date.now() - u.createdAt.getTime()) / 86_400_000;
  if (ageDays < TRUST_RULES.minAgeDays) return "NEW";
  const [asRequester, asRunner, openFlags] = await Promise.all([
    db.order.count({ where: { requesterId: userId, status: "COMPLETED" } }),
    db.order.count({ where: { trip: { runnerId: userId }, status: "COMPLETED" } }),
    db.fraudFlag.count({ where: { userId, status: "OPEN" } }),
  ]);
  return asRequester + asRunner >= TRUST_RULES.minCompleted && openFlags === 0 ? "TRUSTED" : "NEW";
}

export async function limitsFor(userId: string) {
  const level = await trustLevel(userId);
  return { level, ...LIMITS[level] };
}

/** Throws unless the member may place orders / accept runs / post requests / earn money. */
export async function assertCanTransact(userId: string) {
  const u = await db.user.findUnique({ where: { id: userId } });
  if (!u) throw new AccountError("Account not found");
  if (u.suspended) throw new AccountError("Your account is suspended");
  if (!u.emailVerified) throw new AccountError("Verify your email first");
  if (!paymentConnected(u)) throw new AccountError("Connect your payment account first — it takes a minute, and it's how you pay and get paid.");
  return u;
}

export async function activeOrderCount(userId: string) {
  return db.order.count({ where: { requesterId: userId, status: { in: ACTIVE_ORDER_STATUSES } } });
}
export async function activeRunCount(userId: string) {
  return db.trip.count({ where: { runnerId: userId, status: { in: ["OPEN", "FULL", "IN_PROGRESS"] } } });
}

export async function assertOrderLimit(userId: string) {
  const { level, activeOrders } = await limitsFor(userId);
  if ((await activeOrderCount(userId)) >= activeOrders) {
    throw new AccountError(
      level === "NEW"
        ? `New accounts can have ${activeOrders} active orders at a time. Finish one first — limits go up after ${TRUST_RULES.minCompleted} completed orders.`
        : `You can have ${activeOrders} active orders at a time.`,
    );
  }
}

export async function assertRunLimit(userId: string) {
  const { level, activeRuns } = await limitsFor(userId);
  if ((await activeRunCount(userId)) >= activeRuns) {
    throw new AccountError(
      level === "NEW"
        ? `New accounts can have ${activeRuns} active runs at a time. Finish one first — limits go up after ${TRUST_RULES.minCompleted} completed runs.`
        : `You can have ${activeRuns} active runs at a time.`,
    );
  }
}
