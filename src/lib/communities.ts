import { db } from "./db";

/**
 * Every community has at least one subgroup; most (all ZIP areas) have just "General".
 * Subgroups stay in the data model (memberships, groups, profiles use them) but signup only
 * asks for the community and uses its default subgroup.
 */
export async function defaultSubgroupFor(communityId: string): Promise<{ label: string; subgroupId: string } | null> {
  const c = await db.community.findUnique({ where: { id: communityId }, include: { subgroups: { orderBy: { name: "asc" } } } });
  if (!c) return null;
  let sub = c.subgroups.find((s) => s.name === "General") ?? c.subgroups[0];
  if (!sub) sub = await db.subgroup.create({ data: { communityId, name: "General" } });
  return { label: c.name, subgroupId: sub.id };
}
