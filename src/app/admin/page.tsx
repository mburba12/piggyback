import Link from "next/link";
import { db } from "@/lib/db";
import { formatCents } from "@/lib/pricing";

export default async function AdminOverview() {
  const since = new Date(Date.now() - 7 * 86400_000);
  const [users, communities, openTrips, openRequests, activeOrders, completed7d, gmv, fees, payouts, held, openDisputes, openReports, suspended, cards] = await Promise.all([
    db.user.count(),
    db.community.count({ where: { active: true } }),
    db.trip.count({ where: { status: { in: ["OPEN", "FULL", "IN_PROGRESS"] } } }),
    db.openRequest.count({ where: { status: "OPEN" } }),
    db.order.count({ where: { status: { notIn: ["COMPLETED", "CANCELLED", "REFUNDED", "NOT_FOUND"] } } }),
    db.order.count({ where: { status: "COMPLETED", completedAt: { gte: since } } }),
    db.holding.aggregate({ where: { status: { in: ["SETTLED", "REFUNDED"] } }, _sum: { capturedCents: true } }),
    db.holding.aggregate({ where: { status: "SETTLED" }, _sum: { platformFeeCents: true } }),
    db.holding.aggregate({ where: { status: "SETTLED" }, _sum: { runnerPayoutCents: true } }),
    db.holding.aggregate({ where: { status: { in: ["CHARGED", "PROCESSING"] } }, _sum: { authorizedCents: true } }),
    db.dispute.count({ where: { status: "OPEN" } }),
    db.report.count({ where: { status: "OPEN" } }),
    db.user.count({ where: { suspended: true } }),
    db.virtualCard.count({ where: { status: "ACTIVE" } }),
  ]);
  // Only communities with members (there are 40k+ ZIP areas).
  const byCommunity = await db.community.findMany({
    where: { memberships: { some: {} } },
    include: { _count: { select: { memberships: true, trips: true, openRequests: true } } },
    orderBy: { memberships: { _count: "desc" } },
    take: 50,
  });

  const kpi = (v: string | number, l: string, href?: string) => {
    const body = <div className="kpi"><div className="v">{v}</div><div className="l">{l}</div></div>;
    return href ? <Link href={href}>{body}</Link> : body;
  };

  return (
    <>
      <h1>Overview</h1>
      <p className="muted" style={{ marginBottom: 16 }}>Live across all communities.</p>
      <div className="kpis">
        {kpi(users, "Members", "/admin/users")}
        {kpi(communities, "Active communities", "/admin/communities")}
        {kpi(openTrips, "Trips open / underway", "/admin/trips")}
        {kpi(openRequests, "Open requests", "/admin/requests")}
        {kpi(activeOrders, "Orders in progress", "/admin/orders")}
        {kpi(completed7d, "Completed (7 days)")}
        {kpi(formatCents(gmv._sum.capturedCents ?? 0), "Total charged")}
        {kpi(formatCents(fees._sum.platformFeeCents ?? 0), "Piggyback fees earned")}
        {kpi(formatCents(payouts._sum.runnerPayoutCents ?? 0), "Runner earnings", "/admin/payouts")}
        {kpi(formatCents(held._sum.authorizedCents ?? 0), "Paid, awaiting delivery", "/admin/orders")}
        {kpi(cards, "Active virtual cards", "/admin/cards")}
        {kpi(openDisputes, "Open disputes", "/admin/disputes")}
        {kpi(openReports, "Open reports", "/admin/reports")}
        {kpi(suspended, "Suspended users", "/admin/users?filter=suspended")}
      </div>
      <h2>Communities</h2>
      <table className="data">
        <thead><tr><th>Community</th><th>Members</th><th>Trips</th><th>Requests</th></tr></thead>
        <tbody>
          {byCommunity.map((c) => (
            <tr key={c.id}><td>{c.name}{!c.active && <span className="pill bad" style={{ marginLeft: 6 }}>inactive</span>}</td><td>{c._count.memberships}</td><td>{c._count.trips}</td><td>{c._count.openRequests}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
