import { db } from "./db";

export async function ratingFor(userIds: string[]) {
  if (userIds.length === 0) return new Map<string, { avg: number | null; count: number }>();
  const rows = await db.rating.groupBy({
    by: ["toId"],
    where: { toId: { in: userIds }, hidden: false },
    _avg: { stars: true },
    _count: { _all: true },
  });
  const map = new Map<string, { avg: number | null; count: number }>();
  for (const id of userIds) map.set(id, { avg: null, count: 0 });
  for (const r of rows) map.set(r.toId, { avg: r._avg.stars, count: r._count._all });
  return map;
}

export async function profileStats(userId: string) {
  const [rating, tripsCompleted, requestsCompleted, deliveriesMade] = await Promise.all([
    ratingFor([userId]).then((m) => m.get(userId)!),
    db.trip.count({ where: { runnerId: userId, status: "COMPLETED" } }),
    db.order.count({ where: { requesterId: userId, status: "COMPLETED" } }),
    db.order.count({ where: { trip: { runnerId: userId }, status: "COMPLETED" } }),
  ]);
  return { rating, tripsCompleted, requestsCompleted, deliveriesMade };
}
