import { db } from "@/lib/db";
import { cancelTripAdminAction } from "@/lib/actions/admin";

export default async function AdminTrips() {
  const trips = await db.trip.findMany({
    include: { runner: true, community: true, orders: { select: { status: true } } },
    orderBy: { departureAt: "desc" },
    take: 200,
  });
  return (
    <>
      <h1>Trips</h1>
      <table className="data" style={{ marginTop: 12 }}>
        <thead><tr><th>Destination</th><th>Runner</th><th>Community</th><th>Departs</th><th>Slots</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {trips.map((t) => (
            <tr key={t.id}>
              <td><b>{t.destination}</b><div className="muted">{t.kind.toLowerCase()}{t.fromRequestId ? " · from request" : ""}</div></td>
              <td>{t.runner.name}</td>
              <td>{t.community.name}</td>
              <td>{t.departureAt.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td>
              <td>{t.orders.filter((o) => !["CANCELLED", "REFUNDED", "NOT_FOUND"].includes(o.status)).length}/{t.maxSlots}</td>
              <td><span className="pill">{t.status.toLowerCase()}</span></td>
              <td>{["OPEN", "FULL", "IN_PROGRESS"].includes(t.status) && <form action={cancelTripAdminAction.bind(null, t.id)}><button className="btn sm danger">Cancel + refund</button></form>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
