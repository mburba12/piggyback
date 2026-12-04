import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/**
 * Community search for signup and onboarding: school name, city, "city ST", or ZIP.
 *
 *   GET /api/community-search?q=olivet  →  [{ id, name, city, zipCode, kind, subgroupId }]
 *
 * - Case-insensitive. (Postgres `contains` is case-sensitive unless mode: "insensitive" —
 *   that is why "olivet" used to find nothing.)
 * - Digits search ZIP codes ("609" → every 609xx area, "60914" → that ZIP first).
 * - Several words must all appear in the name: "chicago il", "olivet university".
 * - Ranked: exact ZIP/name → schools & named places that start with the text → ZIP areas.
 * - Each result carries its default subgroup ("General", else the first) so the form can
 *   submit a subgroupId without showing subgroups.
 */
export const dynamic = "force-dynamic";

const isZipArea = (slug: string) => slug.startsWith("zip-");

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("q") ?? "";
  const q = raw.replace(/,/g, " ").trim().replace(/\s+/g, " ").slice(0, 80);
  if (q.length < 2) return NextResponse.json([]);

  try {
    const ci = (v: string) => ({ contains: v, mode: "insensitive" as const });
    const words = q.split(" ");
    const digits = /^\d{2,5}$/.test(q);

    const rows = await db.community.findMany({
      where: {
        active: true,
        OR: digits
          ? [{ zipCode: { startsWith: q } }, { slug: { startsWith: `zip-${q}` } }]
          : [{ name: ci(q) }, { city: ci(q) }, ...(words.length > 1 ? [{ AND: words.map((w) => ({ name: ci(w) })) }] : [])],
      },
      select: { id: true, name: true, slug: true, city: true, zipCode: true, kind: true, subgroups: { select: { id: true, name: true }, orderBy: { name: "asc" } } },
      take: 80,
    });

    // Imported communities (colleges, ZIP areas) start with no subgroups: give them "General" on first find.
    const bare = rows.filter((r) => r.subgroups.length === 0);
    if (bare.length) {
      await db.subgroup.createMany({ data: bare.map((r) => ({ communityId: r.id, name: "General" })), skipDuplicates: true });
      const made = await db.subgroup.findMany({ where: { communityId: { in: bare.map((r) => r.id) }, name: "General" }, select: { id: true, name: true, communityId: true } });
      for (const r of bare) r.subgroups = made.filter((m) => m.communityId === r.id).map(({ id, name }) => ({ id, name }));
    }

    const lower = q.toLowerCase();
    const score = (r: (typeof rows)[number]) => {
      const name = r.name.toLowerCase();
      const zip = r.zipCode ?? r.slug.replace(/^zip-/, "");
      if (zip === q || name === lower) return 0;
      if (!isZipArea(r.slug) && name.startsWith(lower)) return 1;
      if (!isZipArea(r.slug)) return 2;
      if (name.startsWith(lower) || (r.city ?? "").toLowerCase() === lower) return 3;
      return 4;
    };

    const results = rows
      .sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name))
      .slice(0, 20)
      .map((r) => ({
        id: r.id,
        name: r.name,
        city: r.city,
        zipCode: r.zipCode ?? (isZipArea(r.slug) ? r.slug.slice(4) : null),
        kind: isZipArea(r.slug) ? "ZIP" : r.kind,
        subgroupId: (r.subgroups.find((s) => s.name === "General") ?? r.subgroups[0])?.id ?? null,
      }))
      .filter((r) => r.subgroupId);

    return NextResponse.json(results);
  } catch (e) {
    console.error("[community-search]", e);
    return NextResponse.json({ error: "Search isn't available right now. Try again in a moment." }, { status: 500 });
  }
}
