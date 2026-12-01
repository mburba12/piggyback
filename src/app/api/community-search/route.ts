import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(request: Request) {
  const q =
    new URL(request.url).searchParams.get("q")?.trim() ?? "";

  if (!q) {
    return NextResponse.json([]);
  }

  const results = await db.community.findMany({
    where: {
      active: true,
      OR: [
        {
          name: {
            contains: q,
            mode: "insensitive",
          },
        },
        {
          city: {
            contains: q,
            mode: "insensitive",
          },
        },
        {
          slug: {
            contains: q,
            mode: "insensitive",
          },
        },
      ],
    },
    include: {
      subgroups: true,
    },
    take: 20,
  });

  return NextResponse.json(results);
}