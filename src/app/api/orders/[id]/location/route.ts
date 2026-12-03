import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { orderLocation } from "@/lib/trips/tracking";
import { OrderError } from "@/lib/orders/service";

/** The customer's order page polls this for the runner's position. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Sign in" }, { status: 401 });
  const { id } = await ctx.params;
  try {
    return NextResponse.json(await orderLocation(user.id, id, user.role === "ADMIN"), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof OrderError) return NextResponse.json({ error: "Not found" }, { status: 404 });
    throw e;
  }
}
