import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { ratingFor } from "@/lib/stats";
import { formatCents } from "@/lib/pricing";
import { DestLogo, RatingBadge, relTime, kindLabel, GroupPill } from "@/components/ui";
import { visibleTo } from "@/lib/groups";
import { blockedIds } from "@/lib/blocks";
import { accountType } from "@/lib/account";

export default async function TripsFeed({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const me = await requireMember();
  const { kind } = await searchParams;
  const filter = kind === "STORE" || kind === "RESTAURANT" ? kind : undefined;
  const trips = await db.trip.findMany({
    where: {
      ...visibleTo(me.id, me.membership.communityId),
      status: { in: ["OPEN", "FULL"] },
      departureAt: { gt: new Date(Date.now() - 15 * 60_000) },
      fromRequestId: null,
      runnerId: { notIn: await blockedIds(me.id) },
      ...(filter ? { kind: filter } : {}),
    },
    include: {
      runner: { include: { membership: { include: { subgroup: true } } } },
      group: true,
      orders: { where: { status: { notIn: ["CANCELLED", "REFUNDED", "NOT_FOUND"] } }, select: { id: true } },
    },
    orderBy: { departureAt: "asc" },
    take: 50,
  });
  const ratings = await ratingFor([...new Set(trips.map((t) => t.runnerId))]);

  return (
    <div className="screen">
      <div className="topbar">
        <div>
          <div className="sub">{me.membership.community.name}{me.membership.subgroup.name && me.membership.subgroup.name !== "General" ? ` · ${me.membership.subgroup.name}` : ""}</div>
          <h1>Trips</h1>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Link href="/groups" className="btn sm secondary">Groups</Link>
          <Link href="/post?type=trip" className="btn sm">+ Trip</Link>
        </div>
      </div>
      <p className="muted" style={{ marginBottom: 12 }}>Neighbors already heading out. Hop on a trip and skip your own.</p>

      <div className="seg">
        <Link href="/" className={!filter ? "on" : ""}>All</Link>
        <Link href="/?kind=STORE" className={filter === "STORE" ? "on" : ""}>Stores</Link>
        <Link href="/?kind=RESTAURANT" className={filter === "RESTAURANT" ? "on" : ""}>Food</Link>
      </div>

      {trips.length === 0 && (
        <div className="empty">
          <p><b>No trips right now.</b></p>
          <p>Going somewhere later? Post your trip and earn a few dollars bringing stuff back.</p>
          <Link href="/post?type=trip" className="btn" style={{ marginTop: 8 }}>Post a trip</Link>
        </div>
      )}

      {trips.map((t) => {
        const left = t.maxSlots - t.orders.length;
        const mine = t.runnerId === me.id;
        const r = ratings.get(t.runnerId)!;
        return (
          <Link key={t.id} href={`/trips/${t.id}`} className="card tap" style={{ display: "block" }}>
            <div className="dest">
              <DestLogo name={t.destination} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row between">
                  <h3>{t.destination} trip</h3>
                  {mine ? <span className="pill brand">Your trip</span> : left > 0 ? <span className="pill ok">{left} of {t.maxSlots} open</span> : <span className="pill">Full</span>}
                </div>
                <div className="muted">Leaves {relTime(t.departureAt)}</div>
              </div>
            </div>
            <div className="meta">
              {t.group && <GroupPill group={t.group} />}
              <span>{kindLabel(t.kind)}</span>
              <span>Runner fee from <b>{formatCents(t.runnerFeeCents)}</b></span>
              <span>{t.runner.name.split(" ")[0]}{t.runner.membership?.subgroup.name && t.runner.membership?.subgroup.name !== "General" ? ` · ${t.runner.membership?.subgroup.name}` : ""}</span>
              <RatingBadge avg={r.avg} count={r.count} />
              {accountType(t.runner) === "VERIFIED" && <span title="Verified member">✓ Verified</span>}
            </div>
            {t.note && <p className="muted" style={{ marginTop: 8, marginBottom: 0 }}>“{t.note}”</p>}
          </Link>
        );
      })}
    </div>
  );
}
