import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { recordLocation } from "@/lib/trips/tracking";
import { OrderError } from "@/lib/orders/service";

/** The runner's phone posts its position here while a trip is active. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });
  const { id } = await ctx.params;
  const b = (await req.json().catch(() => null)) as { lat?: number; lng?: number; accuracy?: number; heading?: number; speed?: number } | null;
  if (!b || typeof b.lat !== "number" || typeof b.lng !== "number") return NextResponse.json({ error: "lat/lng required" }, { status: 400 });
  try {
    return NextResponse.json(await recordLocation(user.id, id, { lat: b.lat, lng: b.lng, accuracyM: b.accuracy ?? null, heading: b.heading ?? null, speedMps: b.speed ?? null }));
  } catch (e) {
    if (e instanceof OrderError) return NextResponse.json({ error: e.message }, { status: 403 });
    throw e;
  }
}
