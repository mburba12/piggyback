import { NextResponse } from "next/server";
import { runDueJobs } from "@/lib/jobs";

/** External scheduler hook: `curl -H "Authorization: Bearer $CRON_SECRET" https://…/api/cron` */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.json(await runDueJobs());
}
