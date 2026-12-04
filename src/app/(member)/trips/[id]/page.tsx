import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { ratingFor } from "@/lib/stats";
import { formatCents, quoteRestaurant, storeRunnerFeeCents } from "@/lib/pricing";
import { Avatar, DestLogo, GroupPill, RatingBadge, StatusPill, relTime } from "@/components/ui";
import { canSee } from "@/lib/groups";
import { isBlockedBetween } from "@/lib/blocks";
import { accountType } from "@/lib/account";
import { ActionForm, Submit } from "@/components/ActionForm";
import { arriveAction, cancelTripAction, joinTripAction, startTripAction } from "@/lib/actions/member";
import { ArriveButton, RunnerTracker } from "@/components/RunnerTracker";
import { TripCardPanel } from "@/components/TripCardPanel";

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireMember();
  const trip = await db.trip.findUnique({
    where: { id },
    include: {
      runner: { include: { membership: { include: { subgroup: true } } } },
      orders: { include: { requester: true }, orderBy: { createdAt: "asc" } },
      openRequest: true,
      group: true,
    },
  });
  const involved = trip && (trip.runnerId === me.id || trip.orders.some((o) => o.requesterId === me.id));
  if (!trip || (!involved && (!(await canSee(me.id, me.membership.communityId, trip)) || (await isBlockedBetween(me.id, trip.runnerId))))) notFound();
  const browser = accountType(me) === "BROWSER";
  const rating = (await ratingFor([trip.runnerId])).get(trip.runnerId)!;
  const live = trip.orders.filter((o) => !["CANCELLED", "REFUNDED", "NOT_FOUND"].includes(o.status));
  const left = trip.maxSlots - live.length;
  const isRunner = trip.runnerId === me.id;
  const myOrder = trip.orders.find((o) => o.requesterId === me.id && !["CANCELLED", "REFUNDED", "NOT_FOUND"].includes(o.status));
  const reservedForOther = trip.openRequest && trip.openRequest.creatorId !== me.id;
  const joinable = !isRunner && !myOrder && !reservedForOther && trip.status === "OPEN" && left > 0 && trip.departureAt > new Date();
  const canJoin = joinable && !browser;
  const isStore = trip.kind === "STORE";

  return (
    <div className="screen">
      <Link href="/" className="back">‹ Trips</Link>
      <div className="dest" style={{ marginBottom: 12 }}>
        <DestLogo name={trip.destination} />
        <div>
          <h1>{trip.destination}</h1>
          {trip.group && <div style={{ marginBottom: 4 }}><GroupPill group={trip.group} link /></div>}
          <div className="muted">Leaves {relTime(trip.departureAt)} · {left > 0 ? `${left} of ${trip.maxSlots} slots open` : "Full"}</div>
        </div>
      </div>

      <div className="card row">
        <Avatar name={trip.runner.name} />
        <div style={{ flex: 1 }}>
          <Link href={`/u/${trip.runnerId}`}><b>{trip.runner.name}</b></Link> {accountType(trip.runner) === "VERIFIED" && <span className="pill ok">✓ Verified</span>}
          <div className="muted">{trip.runner.membership?.subgroup.name && trip.runner.membership.subgroup.name !== "General" ? `${trip.runner.membership.subgroup.name} · ` : ""}<RatingBadge avg={rating.avg} count={rating.count} /></div>
        </div>
        <span className="pill">{trip.status.replace("_", " ").toLowerCase()}</span>
      </div>
      {trip.note && <div className="card muted">“{trip.note}”</div>}
      {trip.openRequest && <div className="alert info">Accepted from the request “{trip.openRequest.title}”.</div>}

      {isRunner && (
        <>
          <h2>Requests on your trip</h2>
          {trip.orders.length === 0 && <p className="muted">Nobody yet. Your trip is visible to everyone in {me.membership.community.name}.</p>}
          {trip.orders.map((o) => (
            <Link key={o.id} href={`/orders/${o.id}`} className="card tap row" style={{ display: "flex" }}>
              <Avatar name={o.requester.name} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{o.requester.name}</b>
                <div className="muted" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {o.kind === "STORE" ? o.productName : `Order #${o.restaurantOrderNumber} · ${o.pickupName}`}
                </div>
              </div>
              <StatusPill status={o.status} />
            </Link>
          ))}
          <div className="stack" style={{ marginTop: 12 }}>
            {["OPEN", "FULL"].includes(trip.status) && (
              <form action={startTripAction.bind(null, trip.id)}>
                <button className="btn">I&apos;m leaving now</button>
              </form>
            )}
            {trip.status === "IN_PROGRESS" && <RunnerTracker tripId={trip.id} />}
            {trip.status === "IN_PROGRESS" && !trip.arrivedAt && <ArriveButton action={arriveAction.bind(null, trip.id)} />}
            {trip.arrivedAt && <div className="alert info">🔒 Checked in at the store {relTime(trip.arrivedAt)}. Orders are locked. Shop in join order (first come, first served).</div>}
            {trip.status === "IN_PROGRESS" && <Link href="/scan" className="btn">Scan handoff QR</Link>}
            {isStore && ["IN_PROGRESS", "COMPLETED"].includes(trip.status) && <TripCardPanel tripId={trip.id} />}
            {["OPEN", "FULL"].includes(trip.status) && (
              <form action={cancelTripAction.bind(null, trip.id)}>
                <button className="btn danger">Cancel trip (refunds everyone)</button>
              </form>
            )}
          </div>
        </>
      )}

      {myOrder && (
        <Link href={`/orders/${myOrder.id}`} className="card tap row" style={{ display: "flex" }}>
          <div style={{ flex: 1 }}><b>Your request</b><div className="muted">{myOrder.productName}</div></div>
          <StatusPill status={myOrder.status} />
        </Link>
      )}

      {joinable && browser && (
        <div className="card">
          <h3>Want in on this trip?</h3>
          <p className="muted">Connect your payment account to order. You pay when you join; Piggyback holds it until your QR handoff confirms delivery.</p>
          <Link href={`/wallet/connect?next=/trips/${trip.id}`} className="btn">Connect payment account</Link>
        </div>
      )}

      {canJoin && (
        <>
          <h2>Piggyback on this trip</h2>
          <ActionForm action={joinTripAction} hidden={{ tripId: trip.id, kind: trip.kind }}>
            {isStore ? (
              <>
                <label className="field">
                  <span>Product screenshot (required)</span>
                  <input type="file" name="screenshot" accept="image/*" required />
                  <small>Show the product name, picture and price — from the store&apos;s app or website.</small>
                </label>
                <label className="field"><span>Product link (optional)</span><input name="productUrl" type="url" inputMode="url" placeholder="https://www.target.com/p/…" /></label>
                <div className="grid2">
                  <label className="field"><span>Quantity</span><input name="itemCount" type="number" min={1} max={5} defaultValue={1} /></label>
                  <p className="muted" style={{ fontSize: 12, marginTop: -4 }}>Up to 5 items. No membership stores (Costco, Sam&apos;s Club) and no restricted items: alcohol, tobacco or vapes, cannabis, weapons, lottery tickets.</p>
                  <label className="field"><span>Runner fee</span><input disabled value={`${formatCents(storeRunnerFeeCents(1))}+`} /></label>
                </div>
                <label className="field"><span>Notes (optional)</span><textarea name="notes" placeholder="Scent, size, OK substitutes… (include the price like $17.99 to help the estimate)" /></label>
                <div className="alert info">We read your screenshot, check current prices and set a price limit. You see the total next and pay it up front; anything the runner doesn&apos;t spend is refunded automatically at delivery.</div>
                <Submit pendingText="Reading your screenshot…">Analyze and continue</Submit>
              </>
            ) : (
              <>
                <div className="alert warn">
                  <b>You must prepay.</b> Order <b>and pay</b> in the {trip.destination} app first, under your name for pickup.
                  Don&apos;t choose “pay at pickup” or “pay in store” — your runner will <b>never</b> pay for your food.
                  If the restaurant says it isn&apos;t paid, the runner leaves it and you&apos;re still charged the runner fee.
                </div>
                <label className="field">
                  <span>Order confirmation screenshot (required)</span>
                  <input type="file" name="screenshot" accept="image/*" required />
                  <small>Make sure it shows the payment, e.g. “Paid with Visa •••• 1234”. We check it before you can join.</small>
                </label>
                <div className="grid2">
                  <label className="field"><span>Order #</span><input name="orderNumber" placeholder="e.g. 4821" /></label>
                  <label className="field"><span>Pickup name</span><input name="pickupName" defaultValue={me.name.split(" ")[0]} /></label>
                </div>
                <label className="field" style={{ display: "flex", flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
                  <input type="checkbox" name="prepaid" required /> <span><b>I already paid for this order in the {trip.destination} app.</b> It is not “pay at pickup”.</span>
                </label>
                <label className="field row" style={{ gap: 8 }}>
                  <input type="checkbox" name="largeMeal" /> Large order (3+ meals or a big drink carrier) — {formatCents(quoteRestaurant(true).runnerFeeCents)} runner fee
                </label>
                <Submit pendingText="Checking your confirmation…">Continue — {formatCents(quoteRestaurant(false).totalCents)} total</Submit>
              </>
            )}
          </ActionForm>
        </>
      )}
      {!canJoin && !isRunner && !myOrder && (
        <p className="muted" style={{ marginTop: 12 }}>
          {reservedForOther ? "This trip was created for someone's request." : left <= 0 ? "This trip is full." : "This trip isn't taking requests anymore."}
        </p>
      )}
    </div>
  );
}
