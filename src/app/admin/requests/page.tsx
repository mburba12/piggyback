import { db } from "@/lib/db";
import { cancelRequestAdminAction } from "@/lib/actions/admin";

export default async function AdminRequests() {
  const reqs = await db.openRequest.findMany({ include: { creator: true, community: true, trip: { include: { runner: true } } }, orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <>
      <h1>Open requests</h1>
      <table className="data" style={{ marginTop: 12 }}>
        <thead><tr><th>Request</th><th>From</th><th>Community</th><th>Needed by</th><th>Status</th><th>Accepted by</th><th></th></tr></thead>
        <tbody>
          {reqs.map((r) => (
            <tr key={r.id}>
              <td><b>{r.title}</b><div className="muted">{r.destination} · {r.kind.toLowerCase()}</div></td>
              <td>{r.creator.name}</td>
              <td>{r.community.name}</td>
              <td>{r.neededBy.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</td>
              <td><span className="pill">{r.status.toLowerCase()}</span></td>
              <td>{r.trip?.runner.name ?? "—"}</td>
              <td>{r.status === "OPEN" && <form action={cancelRequestAdminAction.bind(null, r.id)}><button className="btn sm danger">Remove</button></form>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
