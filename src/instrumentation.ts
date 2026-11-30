/**
 * Starts the in-process scheduler (weekly payouts, request expiry, daily backups) when the Node
 * server boots. Disable with SCHEDULER=off when an external cron calls /api/cron instead.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.SCHEDULER === "off") return;
  const { runDueJobs } = await import("./lib/jobs");
  const tick = () => runDueJobs().catch((e) => console.error("[jobs]", e instanceof Error ? e.message : e));
  setTimeout(tick, 15_000);
  setInterval(tick, 5 * 60_000).unref?.();
}
