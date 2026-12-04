/**
 * Scheduled jobs. Each run is keyed (e.g. "weekly-payouts:2026-11-27") in JobRun so it happens at
 * most once even with several servers or restarts. Triggered by the in-process scheduler
 * (src/instrumentation.ts, every 5 minutes) and/or an external cron calling /api/cron.
 */
import { db } from "./db";
import { runWeeklyPayouts, PAYOUT_WEEKDAY, PAYOUT_HOUR } from "./wallet";
import { runBackup } from "./backup";
import { expireRequests } from "./orders/service";

const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Runs `fn` once per key. Returns null if it already ran. */
export async function once<T>(key: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    await db.jobRun.create({ data: { key } });
  } catch {
    return null; // someone else has it
  }
  try {
    const result = await fn();
    await db.jobRun.update({ where: { key }, data: { finishedAt: new Date(), result: JSON.stringify(result).slice(0, 1000) } });
    return result;
  } catch (e) {
    await db.jobRun.update({ where: { key }, data: { finishedAt: new Date(), result: `error: ${e instanceof Error ? e.message : e}` } });
    throw e;
  }
}

export async function runDueJobs(now = new Date()) {
  const out: Record<string, unknown> = {};
  out.expired = await expireRequests(now);
  if (now.getDay() === PAYOUT_WEEKDAY && now.getHours() >= PAYOUT_HOUR) {
    out.weekly = await once(`weekly-payouts:${day(now)}`, () => runWeeklyPayouts(day(now)));
  }
  out.gpsPurged = await purgeOldTripLocations(now);
  if (now.getHours() >= 3) out.backup = await once(`backup:${day(now)}`, () => runBackup(now));
  return out;
}

/** Privacy Policy promise: trip GPS points are kept up to 90 days, longer only while an order on the trip has an open dispute. */
export const GPS_RETENTION_DAYS = 90;
export async function purgeOldTripLocations(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - GPS_RETENTION_DAYS * 86_400_000);
  const { count } = await db.tripLocation.deleteMany({
    where: { recordedAt: { lt: cutoff }, trip: { orders: { none: { disputes: { some: { status: "OPEN" } } } } } },
  });
  return count;
}
