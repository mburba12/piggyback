import { NextResponse } from "next/server";
import { z } from "zod";
import { currentUserId } from "@/lib/auth";
import { db } from "@/lib/db";

const Body = z.object({ token: z.string().min(20).max(4096), platform: z.enum(["android", "ios"]) });

/** The store app sends its push token here after the member allows notifications. A token moves to whoever signed in last on that phone. */
export async function POST(req: Request) {
  const userId = await currentUserId();
  if (!userId) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad token" }, { status: 400 });
  const { token, platform } = parsed.data;
  await db.pushDevice.upsert({ where: { token }, create: { token, platform, userId }, update: { platform, userId } });
  return NextResponse.json({ ok: true });
}

/** Signing out on the phone: stop sending this member's pushes to it. */
export async function DELETE(req: Request) {
  const userId = await currentUserId();
  const parsed = Body.pick({ token: true }).safeParse(await req.json().catch(() => null));
  if (!userId || !parsed.success) return NextResponse.json({ ok: true });
  await db.pushDevice.deleteMany({ where: { token: parsed.data.token, userId } });
  return NextResponse.json({ ok: true });
}
