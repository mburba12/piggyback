import { db } from "../db";

/** Latest GPS point of every active trip (admin map). */
export async function liveRunners() {
  const trips = await db.trip.findMany({
    where: { status: "IN_PROGRESS" },
    include: { runner: { select: { name: true } }, locations: { orderBy: { recordedAt: "desc" }, take: 1 }, _count: { select: { orders: true } } },
    take: 500,
  });
  return trips
    .filter((t) => t.locations.length)
    .map((t) => ({ tripId: t.id, runner: t.runner.name, destination: t.destination, orders: t._count.orders, arrived: !!t.arrivedAt, lat: t.locations[0].lat, lng: t.locations[0].lng, at: t.locations[0].recordedAt.toISOString() }));
}
export type LiveRunner = Awaited<ReturnType<typeof liveRunners>>[number];
