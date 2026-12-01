import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(request: Request) {
  const q =
    new URL(request.url)
      .searchParams
      .get("q")
      ?.trim() ?? "";

  if (q.length < 2) {
    return NextResponse.json([]);
  }

  const results = await db.community.findMany({
    where: {
      active: true,
      OR: [
        {
          name: {
            contains: q,
          },
        },
        {
          city: {
            contains: q,
          },
        },
        {
          slug: {
            contains: q,
          },
        },
      ],
    },
    take: 20,
    orderBy: {
      name: "asc",
    },
    include: {
      subgroups: true,
    },
  });

  return NextResponse.json(results);
}