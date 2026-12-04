import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { ratingFor } from "@/lib/stats";
import { formatCents } from "@/lib/pricing";
import { Avatar, RatingBadge, StatusPill, relTime, GroupPill } from "@/components/ui";
import { visibleTo } from "@/lib/groups";
import { blockedIds } from "@/lib/blocks";
import { accountType } from "@/lib/account";
import { balances } from "@/lib/wallet";

const DONE = ["DELIVERED", "COMPLETED", "CANCELLED", "REFUNDED", "NOT_FOUND"];
const first = (name: string) => name.split(" ")[0];

function loadTrips(meId: string, communityId: string, blocked: string[], kind?: string) {
  return db.trip.findMany({
    where: {
      ...visibleTo(meId, communityId),
      status: { in: ["OPEN", "FULL"] },
      departureAt: { gt: new Date(Date.now() - 15 * 60_000) },
      fromRequestId: null,
      runnerId: { notIn: blocked },
      ...(kind ? { kind } : {}),
    },
    include: {
      runner: { include: { membership: { include: { subgroup: true } } } },
      group: true,
      orders: { where: { status: { notIn: ["CANCELLED", "REFUNDED", "NOT_FOUND"] } }, select: { id: true, requester: { select: { name: true } } } },
    },
    orderBy: { departureAt: "asc" },
    take: 50,
  });
}

function loadRequests(meId: string, communityId: string, blocked: string[], kind?: string) {
  return db.openRequest.findMany({
    where: { ...visibleTo(meId, communityId), status: "OPEN", neededBy: { gt: new Date() }, creatorId: { notIn: blocked }, order: { status: "PAID" }, ...(kind ? { kind } : {}) },
    include: { creator: true, group: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
}

function loadDone(meId: string, communityId: string, blocked: string[], kind?: string) {
  return db.trip.findMany({
    where: {
      ...visibleTo(meId, communityId),
      status: "COMPLETED",
      departureAt: { gt: new Date(Date.now() - 48 * 3600_000) },
      runnerId: { notIn: blocked },
      ...(kind ? { kind } : {}),
    },
    include: { runner: true, orders: { where: { status: { in: ["DELIVERED", "COMPLETED"] } }, select: { id: true } } },
    orderBy: { departureAt: "desc" },
    take: 10,
  });
}

type Post =
  | { type: "trip"; at: Date; trip: Awaited<ReturnType<typeof loadTrips>>[number] }
  | { type: "request"; at: Date; req: Awaited<ReturnType<typeof loadRequests>>[number] }
  | { type: "done"; at: Date; trip: Awaited<ReturnType<typeof loadDone>>[number] };

/** Home: a social feed of the community — runs people are going on, requests, and finished runs. */
export default async function Feed({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const me = await requireMember();
  const { kind } = await searchParams;
  const filter = kind === "STORE" || kind === "RESTAURANT" ? kind : undefined;
  const communityId = me.membership.communityId;
  const blocked = await blockedIds(me.id);

  const [trips, requests, done, mine, groups] = await Promise.all([
    loadTrips(me.id, communityId, blocked, filter),
    loadRequests(me.id, communityId, blocked, filter),
    loadDone(me.id, communityId, blocked, filter),
    db.order.findMany({
      where: { requesterId: me.id, status: { notIn: DONE } },
      include: { trip: { include: { runner: { select: { name: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    db.group.findMany({ where: { members: { some: { userId: me.id } } }, select: { id: true, name: true, visibility: true }, orderBy: { name: "asc" }, take: 12 }),
  ]);
  const [ratings, wallet] = await Promise.all([ratingFor([...new Set(trips.map((t) => t.runnerId))]), balances(me.id)]);

  // Bento top: the next run you can join (hero), then the newest request and the latest finished run.
  const hero = trips.find((t) => t.runnerId !== me.id && t.status === "OPEN" && t.maxSlots - t.orders.length > 0);
  const topRequest = requests.find((q) => q.creatorId !== me.id);
  const lastDone = done[0];

  const posts: Post[] = [
    ...trips.filter((t) => t.id !== hero?.id).map((trip) => ({ type: "trip" as const, at: trip.createdAt, trip })),
    ...requests.filter((q) => q.id !== topRequest?.id).map((req) => ({ type: "request" as const, at: req.createdAt, req })),
    ...done.filter((t) => t.id !== lastDone?.id).map((trip) => ({ type: "done" as const, at: trip.departureAt, trip })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  const sub = me.membership.subgroup.name;
  const place = sub && sub !== "General" ? sub : me.membership.community.name;

  return (
    <div className="screen feed">
      <div className="topbar">
        <div className="row" style={{ gap: 10, minWidth: 0 }}>
          <img src="/icon-192.png" alt="" className="feed-logo" />
          <div style={{ minWidth: 0 }}>
            <div className="sub ellipsis">{place}</div>
            <h1 className="ellipsis">Hey {first(me.name)}</h1>
          </div>
        </div>
        <Link href="/wallet" className="balance-pill" title="Your Piggybank">{formatCents(wallet.availableCents)}</Link>
      </div>

      {hero ? (
        <Link href={`/trips/${hero.id}`} className="feed-hero">
          <div className="kicker">Next run · leaves {relTime(hero.departureAt)}</div>
          <h2>{first(hero.runner.name)}&apos;s {hero.destination} run</h2>
          <div className="muted">{hero.orders.length} joined · {hero.maxSlots - hero.orders.length} spots left · {hero.kind === "RESTAURANT" ? "$8 flat" : "$5.50 driver fee, no markups"}</div>
          <span className="btn">Join run</span>
        </Link>
      ) : (
        <Link href="/post?type=trip" className="feed-hero">
          <div className="kicker">No runs going out right now</div>
          <h2>Heading somewhere?</h2>
          <div className="muted">Post a run and earn $5.50 per store order, $5.00 per fast-food order.</div>
          <span className="btn">Post a run</span>
        </Link>
      )}

      <div className="bento">
        {topRequest ? (
          <Link href="/requests" className="tile blush">
            <span className="k">{first(topRequest.creator.name)} needs</span>
            <b className="ellipsis">{topRequest.title}</b>
            <span className="k">{topRequest.destination} · by {relTime(topRequest.neededBy)}</span>
          </Link>
        ) : (
          <Link href="/post?type=request" className="tile blush">
            <span className="k">Need something?</span>
            <b>Post a request</b>
            <span className="k">A neighbor grabs it</span>
          </Link>
        )}
        {lastDone ? (
          <div className="tile">
            <span className="k">{first(lastDone.runner.name)} finished</span>
            <b className="ellipsis">{lastDone.destination} run</b>
            <span className="k">{lastDone.orders.length} delivered · {relTime(lastDone.departureAt)}</span>
          </div>
        ) : (
          <Link href="/groups" className="tile">
            <span className="k">Your groups</span>
            <b>{groups.length ? `${groups.length} group${groups.length === 1 ? "" : "s"}` : "Start a group"}</b>
            <span className="k">Invite friends with a link</span>
          </Link>
        )}
      </div>

      {mine.length > 0 && (
        <div className="mine">
          {mine.map((o) => (
            <Link key={o.id} href={`/orders/${o.id}`} className="mine-chip">
              <div className="row between" style={{ gap: 6 }}>
                <b className="ellipsis">{o.productName ?? (o.trip ? `${o.trip.destination} order` : "Your request")}</b>
                <StatusPill status={o.status} />
              </div>
              <span className="muted">{o.trip ? `${first(o.trip.runner.name)} · ${o.trip.destination}` : "Waiting for a runner"}</span>
            </Link>
          ))}
        </div>
      )}

      <div className="groups-strip">
        <Link href="/groups/new" className="group-chip new">+ New group</Link>
        {groups.map((g) => (
          <Link key={g.id} href={`/groups/${g.id}`} className="group-chip">{g.visibility === "PRIVATE" ? "🔒" : "👥"} {g.name}</Link>
        ))}
        {groups.length === 0 && <Link href="/groups" className="group-chip">Find groups</Link>}
      </div>

      <div className="seg">
        <Link href="/home" className={!filter ? "on" : ""}>Everything</Link>
        <Link href="/home?kind=STORE" className={filter === "STORE" ? "on" : ""}>Stores</Link>
        <Link href="/home?kind=RESTAURANT" className={filter === "RESTAURANT" ? "on" : ""}>Food</Link>
      </div>

      {posts.length === 0 && !hero && (
        <div className="empty">
          <p><b>Quiet around here.</b></p>
          <p>Be the first: post a run and your neighbors can join it.</p>
          <Link href="/post?type=trip" className="btn" style={{ marginTop: 8 }}>Post a run</Link>
        </div>
      )}

      {posts.map((p) => {
        if (p.type === "trip") {
          const t = p.trip;
          const left = t.maxSlots - t.orders.length;
          const isMine = t.runnerId === me.id;
          const r = ratings.get(t.runnerId)!;
          return (
            <article key={`t${t.id}`} className="post">
              <header>
                <Avatar name={t.runner.name} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div><b>{isMine ? "You" : first(t.runner.name)}</b> {isMine ? "are" : "is"} going to <b>{t.destination}</b></div>
                  <div className="muted">Leaves {relTime(t.departureAt)} · <RatingBadge avg={r.avg} count={r.count} />{accountType(t.runner) === "VERIFIED" && " · ✓ Verified"}</div>
                </div>
              </header>
              {t.note && <p className="post-note">{t.note}</p>}
              <div className="post-tags">
                {t.group && <GroupPill group={t.group} />}
                <span className="pill">{t.kind === "RESTAURANT" ? "Food" : "Store"}</span>
                <span className="pill">{t.kind === "RESTAURANT" ? "$8 flat" : "No markups · $5.50 driver fee"}</span>
              </div>
              <footer>
                <div className="row" style={{ gap: 8 }}>
                  {t.orders.length > 0 && (
                    <div className="stack-av">{t.orders.slice(0, 3).map((o) => <Avatar key={o.id} name={o.requester.name} />)}</div>
                  )}
                  <span className="muted">{t.orders.length ? `${t.orders.length} joined` : "Be the first to join"} · {left > 0 ? `${left} left` : "full"}</span>
                </div>
                <Link href={`/trips/${t.id}`} className={`btn sm${isMine || left <= 0 ? " secondary" : ""}`}>{isMine ? "Manage" : left > 0 ? "Join run" : "View"}</Link>
              </footer>
            </article>
          );
        }
        if (p.type === "request") {
          const q = p.req;
          const own = q.creatorId === me.id;
          return (
            <article key={`r${q.id}`} className="post">
              <header>
                <Avatar name={q.creator.name} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div><b>{own ? "You" : first(q.creator.name)}</b> {own ? "need" : "needs"} <b>{q.title}</b> from {q.destination}</div>
                  <div className="muted">By {relTime(q.neededBy)} · {q.itemCount} item{q.itemCount === 1 ? "" : "s"}</div>
                </div>
              </header>
              {q.note && <p className="post-note">{q.note}</p>}
              <footer>
                <div className="post-tags" style={{ margin: 0 }}>{q.group && <GroupPill group={q.group} />}<span className="pill warn">Request</span></div>
                <Link href="/requests" className={`btn sm${own ? " secondary" : ""}`}>{own ? "View" : "I can grab it"}</Link>
              </footer>
            </article>
          );
        }
        const t = p.trip;
        return (
          <article key={`d${t.id}`} className="post done">
            <header>
              <Avatar name={t.runner.name} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div><b>{t.runnerId === me.id ? "You" : first(t.runner.name)}</b> finished a <b>{t.destination}</b> run</div>
                <div className="muted">{relTime(t.departureAt)} · {t.orders.length} delivered</div>
              </div>
              <span className="pill ok">Done</span>
            </header>
          </article>
        );
      })}
    </div>
  );
}
