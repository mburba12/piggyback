import { NextResponse } from "next/server";
import { currentUserId } from "@/lib/auth";
import { db } from "@/lib/db";
import { readUpload } from "@/lib/storage";

/** Screenshots are private: only the order's requester, runner, or an admin can view them. */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const userId = await currentUserId();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const [user, order] = await Promise.all([
    db.user.findUnique({ where: { id: userId } }),
    db.order.findFirst({ where: { screenshotPath: name }, include: { trip: true } }),
  ]);
  const allowed = user?.role === "ADMIN" || (order && (order.requesterId === userId || order.trip?.runnerId === userId));
  if (!allowed) return new NextResponse("Not found", { status: 404 });
  const file = await readUpload(name);
  if (!file) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(file.data), { headers: { "Content-Type": file.type, "Cache-Control": "private, max-age=3600" } });
}
