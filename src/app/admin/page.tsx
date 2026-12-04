import Link from "next/link";
import { db } from "@/lib/db";
import { formatCents } from "@/lib/pricing";
import { AdminMap } from "@/components/AdminMap";
import { liveRunners } from "@/lib/admin/live";
import { StatusPill, relTime } from "@/components/ui";

const IN_TRANSIT = ["SHOPPING", "FOUND", "ALT_PROPOSED", "ALT_APPROVED", "PICKED_UP", "RETURNING"];
const FAILED = ["CANCELLED", "REFUNDED", "NOT_FOUND"];

async function dashboard() {
  const now = Date.now();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const since30 = new Date(now - 30 * 86400_000);
  const [delivered, failed, inTransit, returning, staleTrips, completed, latest, settled, runners] = await Promise.all([
    db.order.count({ where: { status: "COMPLETED", completedAt: { gte: monthStart } } }),
    db.order.count({ where: { status: { in: FAILED }, updatedAt: { gte: monthStart }, holding: { isNot: null } } }),
    db.order.count({ where: { status: { in: IN_TRANSIT } } }),
    db.order.findMany({ where: { status: "RETURNING" }, select: { updatedAt: true, etaMinutes: true } }),
    db.trip.count({ where: { status: "IN_PROGRESS", departureAt: { lt: new Date(now - 3 * 3600_000) } } }),
    db.order.findMany({ where: { status: "COMPLETED", completedAt: { gte: monthStart } }, select: { completedAt: true, trip: { select: { departureAt: true } } }, take: 2000 }),
    db.order.findFirst({ where: { tripId: { not: null }, status: { notIn: ["AWAITING_PAYMENT"] } }, orderBy: { createdAt: "desc" }, include: { requester: true, trip: { include: { runner: true, locations: { orderBy: { recordedAt: "desc" }, take: 1 } } } } }),
    db.holding.findMany({ where: { status: { in: ["SETTLED", "REFUNDED"] }, updatedAt: { gte: since30 } }, select: { capturedCents: true, platformFeeCents: true, updatedAt: true } }),
    liveRunners(),
  ]);
  const delayed = returning.filter((o) => o.updatedAt.getTime() + (o.etaMinutes ?? 30) * 60_000 < now).length + staleTrips;
  const mins = completed.filter((o) => o.completedAt && o.trip).map((o) => (o.completedAt!.getTime() - o.trip!.departureAt.getTime()) / 60_000).filter((m) => m > 0 && m < 24 * 60);
  const avgMin = mins.length ? Math.round(mins.reduce((a, b) => a + b, 0) / mins.length) : null;
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(now - (29 - i) * 86400_000);
    return { key: d.toISOString().slice(0, 10), label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), gmv: 0, fees: 0 };
  });
  for (const h of settled) {
    const day = days.find((d) => d.key === h.updatedAt.toISOString().slice(0, 10));
    if (day) { day.gmv += h.capturedCents; day.fees += h.platformFeeCents; }
  }
  return { delivered, success: delivered + failed ? Math.round((delivered / (delivered + failed)) * 100) : null, inTransit, delayed, avgMin, latest, days, runners };
}

function SalesChart({ days }: { days: { label: string; gmv: number; fees: number }[] }) {
  const max = Math.max(1, ...days.map((d) => d.gmv));
  const W = 600, H = 160, bw = W / days.length;
  const total = days.reduce((s, d) => s + d.gmv, 0), fees = days.reduce((s, d) => s + d.fees, 0);
  return (
    <div className="dash-card">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div><div className="dash-l">Sales · last 30 days</div><div className="dash-v">{formatCents(total)}</div></div>
        <div style={{ textAlign: "right" }}><div className="dash-l">Piggyback fees</div><div className="dash-v" style={{ fontSize: 18 }}>{formatCents(fees)}</div></div>
      </div>
      <svg viewBox={`0 0 ${W} ${H + 18}`} width="100%" role="img" aria-label="Daily sales, last 30 days">
        {days.map((d, i) => {
          const h = Math.round((d.gmv / max) * H);
          return (
            <g key={i}>
              <title>{`${d.label}: ${formatCents(d.gmv)}`}</title>
              <rect x={i * bw + 2} y={H - h} width={bw - 4} height={Math.max(h, 1)} rx={3} fill={i === days.length - 1 ? "#FFC72C" : "#e85d9a"} opacity={d.gmv ? 1 : 0.25} />
              {i % 5 === 0 && <text x={i * bw + bw / 2} y={H + 14} fontSize="10" textAnchor="middle" fill="#9a9aa5">{d.label}</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default async function AdminOverview() {
  const dash = await dashboard();
  const L = dash.latest;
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
  // Revenue by pricing tier (decision 121), completed orders.
  const tierRows = await db.order.groupBy({
    by: ["kind"],
    where: { status: "COMPLETED" },
    _count: { _all: true },
    _sum: { runnerFeeCents: true, platformFeeCents: true, actualSpendCents: true },
  });
  const tiers = ["RESTAURANT", "STORE"].map((k) => {
    const r = tierRows.find((t) => t.kind === k);
    const n = r?._count._all ?? 0;
    const platform = r?._sum.platformFeeCents ?? 0;
    return { k, n, driver: r?._sum.runnerFeeCents ?? 0, platform, receipts: r?._sum.actualSpendCents ?? 0, avgPlatform: n ? Math.round(platform / n) : 0 };
  });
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
      <div className="dash">
        <div className="dash-map"><AdminMap initial={dash.runners} /></div>
        <div className="dash-kpis">
          <div className="dash-card"><div className="dash-l">Delivered this month</div><div className="dash-v">{dash.delivered}</div></div>
          <div className="dash-card"><div className="dash-l">Success rate</div><div className="dash-v">{dash.success == null ? "—" : `${dash.success}%`}</div></div>
          <div className="dash-card"><div className="dash-l">Orders in transit</div><div className="dash-v">{dash.inTransit}</div></div>
          <div className="dash-card"><div className="dash-l">Delayed</div><div className="dash-v" style={{ color: dash.delayed ? "#ff7a7a" : undefined }}>{dash.delayed}</div></div>
          <div className="dash-card"><div className="dash-l">Avg delivery time</div><div className="dash-v">{dash.avgMin == null ? "—" : `${dash.avgMin} min`}</div></div>
        </div>
        <div className="dash-card dash-latest">
          <div className="dash-l">Latest order</div>
          {L ? (
            <Link href={`/admin/orders?q=${L.id}`} style={{ color: "inherit" }}>
              <div className="row" style={{ justifyContent: "space-between", margin: "6px 0" }}>
                <b>{L.productName ?? `${L.trip?.destination} pickup`}</b><StatusPill status={L.status} />
              </div>
              <div className="dash-l">{L.requester.name} ← {L.trip?.runner.name} · {L.trip?.destination} · {relTime(L.createdAt)}</div>
              {L.trip?.locations[0] && <div style={{ marginTop: 8 }}><AdminMap initial={[]} height={140} focus={{ lat: L.trip.locations[0].lat, lng: L.trip.locations[0].lng }} /></div>}
            </Link>
          ) : <p className="dash-l">No orders yet.</p>}
        </div>
        <div className="dash-sales"><SalesChart days={dash.days} /></div>
      </div>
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
      <h2>Revenue by tier</h2>
      <p className="muted" style={{ marginTop: 0 }}>Completed orders. Fast food: $8 flat ($5 driver, $3 Piggyback). Store: receipt + $5.50 driver fee + $2.50 + 5% of (receipt + $5.50).</p>
      <table className="data" style={{ marginBottom: 20 }}>
        <thead><tr><th>Tier</th><th>Orders</th><th>Receipts reimbursed</th><th>Driver fees</th><th>Piggyback fees</th><th>Avg Piggyback fee</th></tr></thead>
        <tbody>
          {tiers.map((t) => (
            <tr key={t.k}>
              <td>{t.k === "STORE" ? "Grocery / big-box" : "Fast food / drive-thru"}</td>
              <td>{t.n}</td>
              <td>{t.k === "STORE" ? formatCents(t.receipts) : "— (prepaid)"}</td>
              <td>{formatCents(t.driver)}</td>
              <td>{formatCents(t.platform)}</td>
              <td>{formatCents(t.avgPlatform)}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
