import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { ACTIVE_ORDER_STATUSES } from "@/lib/constants";
import { DestLogo, StatusPill, relTime } from "@/components/ui";
import { AutoRefresh } from "@/components/AutoRefresh";
import { markNotificationsReadAction } from "@/lib/actions/member";

export default async function ActivityPage() {
  const me = await requireMember();
  const [myOrders, myTrips, notes] = await Promise.all([
    db.order.findMany({ where: { requesterId: me.id }, include: { trip: true, openRequest: true }, orderBy: { updatedAt: "desc" }, take: 30 }),
    db.trip.findMany({
      where: { runnerId: me.id },
      include: { orders: { where: { status: { notIn: ["CANCELLED", "REFUNDED", "NOT_FOUND"] } }, select: { id: true, status: true } } },
      orderBy: { departureAt: "desc" },
      take: 20,
    }),
    db.notification.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const activeOrders = myOrders.filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status));
  const pastOrders = myOrders.filter((o) => !ACTIVE_ORDER_STATUSES.includes(o.status));
  const activeTrips = myTrips.filter((t) => ["OPEN", "FULL", "IN_PROGRESS"].includes(t.status));
  const unread = notes.filter((n) => !n.read).length;

  return (
    <div className="screen">
      <AutoRefresh seconds={15} />
      <div className="topbar">
        <h1>Activity</h1>
        <Link href="/scan" className="btn sm secondary">Scan QR</Link>
      </div>

      {notes.length > 0 && (
        <>
          <div className="row between">
            <h2 style={{ margin: "8px 0" }}>Updates</h2>
            {unread > 0 && <form action={markNotificationsReadAction}><button className="btn ghost sm">Mark all read</button></form>}
          </div>
          {notes.slice(0, 6).map((n) => (
            <Link key={n.id} href={n.href ?? "#"} className="card tap" style={{ display: "block", borderColor: n.read ? undefined : "var(--brand)" }}>
              <div className="row between"><b>{n.title}</b><span className="muted" style={{ fontSize: 12 }}>{relTime(n.createdAt)}</span></div>
              <div className="muted">{n.body}</div>
            </Link>
          ))}
        </>
      )}

      <h2>Your trips</h2>
      {activeTrips.length === 0 && <p className="muted">No active trips. <Link href="/post?type=trip" style={{ color: "var(--brand)" }}>Post one</Link> next time you head out.</p>}
      {activeTrips.map((t) => (
        <Link key={t.id} href={`/trips/${t.id}`} className="card tap dest" style={{ display: "flex" }}>
          <DestLogo name={t.destination} />
          <div style={{ flex: 1 }}>
            <b>{t.destination}</b>
            <div className="muted">{relTime(t.departureAt)} · {t.orders.length}/{t.maxSlots} requests</div>
          </div>
          <span className="pill brand">{t.status === "IN_PROGRESS" ? "On trip" : "Upcoming"}</span>
        </Link>
      ))}

      <h2>Your requests</h2>
      {activeOrders.length === 0 && <p className="muted">Nothing in progress. <Link href="/home" style={{ color: "var(--brand)" }}>Find a trip</Link>.</p>}
      {activeOrders.map((o) => (
        <Link key={o.id} href={`/orders/${o.id}`} className="card tap dest" style={{ display: "flex" }}>
          <DestLogo name={(o.trip?.destination ?? o.openRequest?.destination ?? "")} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <b style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{o.productName ?? (o.trip?.destination ?? o.openRequest?.destination ?? "")}</b>
            <div className="muted">{(o.trip?.destination ?? o.openRequest?.destination ?? "")}</div>
          </div>
          <StatusPill status={o.status} />
        </Link>
      ))}

      {(pastOrders.length > 0 || myTrips.length > activeTrips.length) && (
        <>
          <h2>History</h2>
          {pastOrders.map((o) => (
            <Link key={o.id} href={`/orders/${o.id}`} className="card tap row" style={{ display: "flex" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{o.productName ?? (o.trip?.destination ?? o.openRequest?.destination ?? "")}</div>
                <div className="muted">{(o.trip?.destination ?? o.openRequest?.destination ?? "")} · {o.createdAt.toLocaleDateString()}</div>
              </div>
              <StatusPill status={o.status} />
            </Link>
          ))}
          {myTrips.filter((t) => !activeTrips.includes(t)).map((t) => (
            <Link key={t.id} href={`/trips/${t.id}`} className="card tap row" style={{ display: "flex" }}>
              <div style={{ flex: 1 }}>Ran {t.destination}<div className="muted">{t.departureAt.toLocaleDateString()} · {t.orders.length} delivered</div></div>
              <span className="pill">{t.status.toLowerCase()}</span>
            </Link>
          ))}
        </>
      )}
    </div>
  );
}
