/**
 * Spend guard for paid AI calls (screenshot checks, receipt reads).
 * Each call is logged as an AI_CALL audit row before it runs, so a script that keeps
 * retrying an order can't run up the Anthropic bill. Two caps, both set by env:
 *   AI_DAILY_PER_USER  (default 25)   calls per member per 24 hours
 *   AI_DAILY_TOTAL     (default 1500) calls across everyone per 24 hours: a kill switch
 * Also set a monthly spend limit in the Anthropic console; this is the in-app backstop.
 */
import { db } from "../db";
import { audit } from "../audit";

const num = (v: string | undefined, d: number) => (v && Number.isFinite(+v) && +v >= 0 ? Math.floor(+v) : d);

/** Returns a message to show when over a cap; otherwise logs the call and returns null. */
export async function takeAiQuota(userId: string, what: string): Promise<string | null> {
  const since = new Date(Date.now() - 24 * 3600_000);
  const [mine, all] = await Promise.all([
    db.auditLog.count({ where: { action: "AI_CALL", userId, createdAt: { gt: since } } }),
    db.auditLog.count({ where: { action: "AI_CALL", createdAt: { gt: since } } }),
  ]);
  if (mine >= num(process.env.AI_DAILY_PER_USER, 25)) return "You've hit today's limit for screenshot checks. Try again tomorrow.";
  if (all >= num(process.env.AI_DAILY_TOTAL, 1500)) return "Screenshot checks are paused for today. Try again later.";
  await audit("AI_CALL", { userId, detail: what });
  return null;
}
