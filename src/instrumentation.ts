/**
 * Starts the in-process scheduler (weekly payouts, request expiry, daily backups) when the Node
 * server boots. Disable with SCHEDULER=off when an external cron calls /api/cron instead (Vercel).
 *
 * The Node-only code lives in instrumentation-node.ts; the `if` must test NEXT_RUNTIME directly so
 * the edge build drops the import (it uses node:crypto / node:fs).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("./instrumentation-node");
}
