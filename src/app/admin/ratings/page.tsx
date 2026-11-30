import { db } from "@/lib/db";
import { toggleRatingHiddenAction } from "@/lib/actions/admin";

export default async function AdminRatings() {
  const ratings = await db.rating.findMany({ include: { from: true, to: true, order: { include: { trip: true } } }, orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <>
      <h1>Ratings</h1>
      <table className="data" style={{ marginTop: 12 }}>
        <thead><tr><th>Stars</th><th>From → To</th><th>Comment</th><th>Trip</th><th></th></tr></thead>
        <tbody>
          {ratings.map((r) => (
            <tr key={r.id} style={{ opacity: r.hidden ? 0.5 : 1 }}>
              <td>{"★".repeat(r.stars)}</td>
              <td>{r.from.name} → {r.to.name}</td>
              <td>{r.comment ?? <span className="muted">—</span>}</td>
              <td>{r.order.trip?.destination}</td>
              <td><form action={toggleRatingHiddenAction.bind(null, r.id)}><button className="btn sm secondary">{r.hidden ? "Restore" : "Hide"}</button></form></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
