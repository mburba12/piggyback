import { db } from "@/lib/db";
import { ratingFor } from "@/lib/stats";
import { ActionForm, Submit } from "@/components/ActionForm";
import { setRoleAction, setSuspendedAction, setVerifiedAction } from "@/lib/actions/admin";

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string }> }) {
  const { q, filter } = await searchParams;
  const users = await db.user.findMany({
    where: {
      ...(q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }] } : {}),
      ...(filter === "suspended" ? { suspended: true } : {}),
    },
    include: {
      membership: { include: { community: true, subgroup: true } },
      _count: { select: { tripsRun: true, ordersRequested: true, reportsAgainst: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  const ratings = await ratingFor(users.map((u) => u.id));
  return (
    <>
      <h1>Users</h1>
      <form className="inline-form" style={{ margin: "12px 0" }}>
        <input name="q" defaultValue={q} placeholder="Search name or email" />
        <select name="filter" defaultValue={filter ?? ""}><option value="">All</option><option value="suspended">Suspended</option></select>
        <button className="btn sm">Filter</button>
      </form>
      <table className="data">
        <thead><tr><th>Member</th><th>Community</th><th>Rating</th><th>Trips / Orders</th><th>Reports</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          {users.map((u) => {
            const r = ratings.get(u.id)!;
            return (
              <tr key={u.id}>
                <td><a href={`/admin/users/${u.id}`}><b>{u.name}</b></a>{u.role === "ADMIN" && <span className="pill brand" style={{ marginLeft: 6 }}>admin</span>}<div className="muted">{u.email}</div></td>
                <td>{u.membership ? <>{u.membership.community.name}<div className="muted">{u.membership.subgroup.name}</div></> : <span className="muted">—</span>}</td>
                <td>{r.count ? `★ ${r.avg!.toFixed(1)} (${r.count})` : "—"}</td>
                <td>{u._count.tripsRun} / {u._count.ordersRequested}</td>
                <td>{u._count.reportsAgainst || "—"}</td>
                <td>
                  {u.suspended ? <span className="pill bad" title={u.suspendedReason ?? ""}>suspended</span> : <span className="pill ok">active</span>}{" "}
                  {u.emailVerified ? <span className="pill ok">verified</span> : <span className="pill warn">unverified</span>}
                </td>
                <td>
                  <div className="stack">
                    <ActionForm action={setSuspendedAction} hidden={{ userId: u.id, suspend: u.suspended ? "0" : "1" }} className="inline-form">
                      {!u.suspended && <input name="reason" placeholder="Reason" />}
                      <Submit className={`btn sm ${u.suspended ? "secondary" : "danger"}`}>{u.suspended ? "Reinstate" : "Suspend"}</Submit>
                    </ActionForm>
                    <div className="inline-form">
                      <form action={setVerifiedAction.bind(null, u.id, !u.emailVerified)}><button className="btn sm secondary">{u.emailVerified ? "Unverify" : "Verify"}</button></form>
                      <form action={setRoleAction.bind(null, u.id, u.role === "ADMIN" ? "MEMBER" : "ADMIN")}><button className="btn sm ghost">{u.role === "ADMIN" ? "Remove admin" : "Make admin"}</button></form>
                    </div>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
