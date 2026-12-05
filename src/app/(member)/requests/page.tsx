import Link from "next/link";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { ratingFor } from "@/lib/stats";
import { formatCents } from "@/lib/pricing";
import { blockedIds } from "@/lib/blocks";
import { accountType } from "@/lib/account";
import { DestLogo, RatingBadge, relTime, kindLabel, GroupPill } from "@/components/ui";
import { feedScope } from "@/lib/groups";
import { GroupScope } from "@/components/GroupScope";
import { ActionForm, Submit } from "@/components/ActionForm";
import { acceptRequestAction, cancelRequestAction } from "@/lib/actions/member";

export default async function RequestsFeed({ searchParams }: { searchParams: Promise<{ g?: string }> }) {
  const me = await requireMember();
  const scope = await feedScope(me.id, me.membership.communityId, (await searchParams).g);
  const blocked = await blockedIds(me.id);
  const browser = accountType(me) === "BROWSER";
  // Only PAID requests are shown: the customer pays before any runner sees the request.
  const requests = await db.openRequest.findMany({
    where: { ...scope.where, status: "OPEN", neededBy: { gt: new Date() }, creatorId: { notIn: blocked }, order: { status: "PAID" } },
    include: { creator: { include: { membership: { include: { subgroup: true } } } }, group: true, order: true },
    orderBy: { neededBy: "asc" },
    take: 50,
  });
  const ratings = await ratingFor([...new Set(requests.map((r) => r.creatorId))]);

  return (
    <div className="screen">
      <div className="topbar">
        <div>
          <GroupScope groups={scope.groups} current={scope.current} community={me.membership.community.name} />
          <h1>Requests</h1>
        </div>
        <Link href="/post?type=request" className="btn sm">+ Request</Link>
      </div>
      <p className="muted" style={{ marginBottom: 12 }}>Going out anyway? Grab one of these and earn the runner fee. Every request here is already paid.</p>
      {browser && <div className="alert info"><Link href="/wallet/connect"><b>Connect your payment account</b></Link> to accept runs and get paid.</div>}

      {requests.length === 0 && (
        <div className="empty">
          <p><b>No open requests.</b></p>
          <p>Need something? Post a request and the next neighbor heading that way can grab it.</p>
        </div>
      )}

      {requests.map((r) => {
        const fee = r.order?.runnerFeeCents ?? 0;
        const mine = r.creatorId === me.id;
        const rating = ratings.get(r.creatorId)!;
        return (
          <div key={r.id} className="card">
            <div className="dest">
              <DestLogo name={r.destination} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <h3>{r.title}</h3>
                <div className="muted">{r.destination} · needed by {relTime(r.neededBy)}</div>
              </div>
            </div>
            <div className="meta">
              {r.group && <GroupPill group={r.group} />}
              <span className="pill ok">✓ Paid</span>
              <span>{kindLabel(r.kind)}</span>
              {r.kind === "STORE" && <span>{r.itemCount} item{r.itemCount > 1 ? "s" : ""}</span>}
              <span>You earn <b>{formatCents(fee)}</b></span>
              <span>{r.creator.name.split(" ")[0]}{r.creator.membership?.subgroup.name && r.creator.membership?.subgroup.name !== "General" ? ` · ${r.creator.membership?.subgroup.name}` : ""}</span>
              <RatingBadge avg={rating.avg} count={rating.count} />
            </div>
            {r.order?.productName && <p style={{ marginTop: 8, marginBottom: 0 }}>{r.order.productName}{r.kind === "STORE" && r.order.spendingCapCents ? <span className="muted"> · card limit {formatCents(r.order.spendingCapCents)}</span> : null}</p>}
            {r.note && <p className="muted" style={{ marginTop: 8 }}>“{r.note}”</p>}
            <div style={{ marginTop: 10 }}>
              {mine ? (
                <div className="row">
                  {r.order && <Link href={`/orders/${r.order.id}`} className="btn secondary sm">View</Link>}
                  <form action={cancelRequestAction.bind(null, r.id)}><button className="btn secondary sm">Cancel (full refund)</button></form>
                </div>
              ) : browser ? (
                <Link href="/wallet/connect" className="btn secondary sm">Connect payment to accept</Link>
              ) : (
                <ActionForm action={acceptRequestAction} hidden={{ requestId: r.id }}>
                  <div className="row">
                    <select name="leavingInMinutes" defaultValue="30" aria-label="When are you leaving?" style={{ flex: 1 }}>
                      <option value="15">Leaving in 15 min</option>
                      <option value="30">Leaving in 30 min</option>
                      <option value="60">Leaving in 1 hour</option>
                      <option value="120">Leaving in 2 hours</option>
                    </select>
                    <Submit className="btn sm" pendingText="…">I&apos;ll grab it</Submit>
                  </div>
                </ActionForm>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
