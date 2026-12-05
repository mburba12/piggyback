import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { ratingFor } from "@/lib/stats";
import { formatCents } from "@/lib/pricing";
import { blockedIds } from "@/lib/blocks";
import { DestLogo, RatingBadge, relTime, kindLabel, GroupPill } from "@/components/ui";
import { feedScope } from "@/lib/groups";
import { GroupScope } from "@/components/GroupScope";

/** Every open run in your community, soonest first: the list version of the runs on the Feed. */
export default async function RunsFeed({ searchParams }: { searchParams: Promise<{ g?: string }> }) {
  const me = await requireMember();
  const scope = await feedScope(me.id, me.membership.communityId, (await searchParams).g);
  const blocked = await blockedIds(me.id);
  const trips = await db.trip.findMany({
    where: {
      ...scope.where,
      status: { in: ["OPEN", "FULL"] },
      departureAt: { gt: new Date(Date.now() - 15 * 60_000) },
      fromRequestId: null,
      runnerId: { notIn: blocked },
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
          <GroupScope groups={scope.groups} current={scope.current} community={me.membership.community.name} />
          <h1>Runs</h1>
        </div>
        <Link href="/post" className="btn sm">+ Run</Link>
      </div>
      <p className="muted" style={{ marginBottom: 12 }}>Neighbors already heading out. Tag along and they&apos;ll bring your stuff back.</p>

      {trips.length === 0 && (
        <div className="empty">
          <p><b>No runs right now.</b></p>
          <p>Going somewhere? Post a run and neighbors can tag along.</p>
        </div>
      )}

      {trips.map((t) => {
        const mine = t.runnerId === me.id;
        const left = t.maxSlots - t.orders.length;
        const rating = ratings.get(t.runnerId)!;
        const hall = t.runner.membership?.subgroup.name;
        return (
          <div key={t.id} className="card">
            <div className="dest">
              <DestLogo name={t.destination} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3>{t.destination}</h3>
                <div className="muted">Leaves {relTime(t.departureAt)} · {left > 0 ? `${left} of ${t.maxSlots} spots left` : "full"}</div>
              </div>
            </div>
            <div className="meta">
              {t.group && <GroupPill group={t.group} />}
              <span>{kindLabel(t.kind)}</span>
              <span>{t.kind === "RESTAURANT" ? "$8 flat" : `${formatCents(t.runnerFeeCents)} driver fee, no markups`}</span>
              <span>{t.runner.name.split(" ")[0]}{hall && hall !== "General" ? ` · ${hall}` : ""}</span>
              <RatingBadge avg={rating.avg} count={rating.count} />
            </div>
            {t.note && <p className="muted" style={{ marginTop: 8 }}>“{t.note}”</p>}
            <div style={{ marginTop: 10 }}>
              <Link href={`/trips/${t.id}`} className={`btn sm${mine || left <= 0 ? " secondary" : ""}`}>{mine ? "Manage" : left > 0 ? "Tag along" : "View"}</Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}
