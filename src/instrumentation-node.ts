/** Node-only half of src/instrumentation.ts. */
import { runDueJobs } from "./lib/jobs";

if (process.env.SCHEDULER !== "off" && !process.env.VERCEL) {
  const tick = () => runDueJobs().catch((e) => console.error("[jobs]", e instanceof Error ? e.message : e));
  setTimeout(tick, 15_000);
  setInterval(tick, 5 * 60_000).unref?.();
}
