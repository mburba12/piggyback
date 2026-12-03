import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { liveRunners } from "@/lib/admin/live";

export async function GET() {
  const user = await currentUser();
  // Same answer as any unknown route for non-admins.
  if (!user || user.role !== "ADMIN" || user.suspended) return new NextResponse("Not found", { status: 404 });
  return NextResponse.json(await liveRunners(), { headers: { "Cache-Control": "no-store" } });
}
