import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatCents } from "@/lib/pricing";
import { Avatar, DestLogo, StatusPill, relTime } from "@/components/ui";
import { ActionForm, Submit } from "@/components/ActionForm";
import { AutoRefresh } from "@/components/AutoRefresh";
import { HandoffQR } from "@/components/HandoffQR";
import { orderAction, reportUserAction } from "@/lib/actions/member";
import { PayButton } from "@/components/PayButton";
import { stripePublishableKey, usesHold } from "@/lib/payments/provider";
import { LiveMap } from "@/components/LiveMap";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireMember();
  const order = await db.order.findUnique({
    where: { id },
    include: {
      trip: { include: { runner: true } },
      requester: true,
      openRequest: true,
      holding: { include: { ledger: { orderBy: { createdAt: "asc" } } } },
      card: { include: { authorizations: { orderBy: { createdAt: "desc" } } } },
      events: { orderBy: { createdAt: "asc" } },
      ratings: true,
      disputes: true,
    },
  });
  if (!order) notFound();
  const trip = order.trip;
  const isRunner = trip?.runnerId === me.id;
  const isRequester = order.requesterId === me.id;
  if (!isRunner && !isRequester) notFound();

  const destination = trip?.destination ?? order.openRequest?.destination ?? "";
  const other = isRunner ? order.requester : trip?.runner ?? null;
  const tripStarted = trip?.status === "IN_PROGRESS";
  const s = order.status;
  const store = order.kind === "STORE";
  const myRating = order.ratings.find((r) => r.fromId === me.id);
  const hidden = { orderId: order.id };
  const openDispute = order.disputes.find((d) => d.status === "OPEN");
  const hold = order.holding ? order.holding.captureMethod === "MANUAL" : usesHold(me.paymentMethodType === "BANK" ? "BANK" : "CARD");
  const receipt = store && trip ? await db.receipt.findFirst({ where: { tripId: trip.id, status: { not: "REJECTED" } }, orderBy: { createdAt: "desc" } }) : null;
  const tracking = isRequester && trip && ["PAID", "SHOPPING", "FOUND", "ALT_PROPOSED", "ALT_APPROVED", "PICKED_UP", "RETURNING"].includes(s);

  return (
    <div className="screen">
      <AutoRefresh />
      <Link href={isRunner && trip ? `/trips/${trip.id}` : "/activity"} className="back">‹ {isRunner ? "Trip" : "Activity"}</Link>
      <div className="dest" style={{ marginBottom: 8 }}>
        <DestLogo name={destination} />
        <div style={{ flex: 1 }}>
          <h1 style={{ fontSize: 22 }}>{store ? order.productName ?? "Store request" : `${destination} pickup`}</h1>
          <div className="muted">
            {trip
              ? <>{destination} trip · {["IN_PROGRESS", "COMPLETED"].includes(trip.status) ? "trip underway" : `leaves ${relTime(trip.departureAt)}`}</>
              : <>Your request · {s === "AWAITING_PAYMENT" ? "pay to post it" : ["CANCELLED", "REFUNDED"].includes(s) ? "closed" : `waiting for a runner · needed by ${relTime(order.openRequest?.neededBy ?? new Date())}`}</>}
          </div>
        </div>
      </div>
      <div style={{ marginBottom: 12 }}><StatusPill status={s} /> {openDispute && <span className="pill bad">Dispute open</span>}{trip?.arrivedAt && !["COMPLETED", "CANCELLED", "REFUNDED"].includes(s) && <span className="pill">🔒 Locked: runner at store</span>}</div>
      {tracking && <LiveMap orderId={order.id} />}

      {other ? (
        <div className="card row">
          <Avatar name={other.name} />
          <div style={{ flex: 1 }}>
            <div className="muted" style={{ fontSize: 12 }}>{isRunner ? "Customer" : "Runner"}</div>
            <Link href={`/u/${other.id}`}><b>{other.name}</b></Link>
          </div>
          {order.etaMinutes && s === "RETURNING" && <span className="pill brand">ETA {order.etaMinutes} min</span>}
        </div>
      ) : s === "PAID" ? (
        <div className="alert info">Paid ✓ — your request is live. Runners heading to {destination} can accept it. You&apos;ll be notified.</div>
      ) : null}

      {/* ───── requester: QR handoff ───── */}
      {isRequester && s === "RETURNING" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>{store ? "Back and ready!" : "Your food is on the way"}</h2>
          <HandoffQR orderId={order.id} />
        </div>
      )}

      {/* ───── requester: alternative approval ───── */}
      {isRequester && s === "ALT_PROPOSED" && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Your item wasn&apos;t there</h2>
          <p>{trip?.runner.name.split(" ")[0]} found an alternative:</p>
          <p><b>{order.alternativeText}</b> — {formatCents(order.alternativePriceCents ?? 0)}</p>
          <ActionForm action={orderAction} hidden={hidden} className="grid2">
            <Submit name="op" value="approveAlt" className="btn ok">Approve</Submit>
            <Submit name="op" value="rejectAlt" className="btn danger">Reject</Submit>
          </ActionForm>
        </div>
      )}

      {/* ───── item details ───── */}
      {store ? (
        <div className="card">
          {order.screenshotPath && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="shot" src={`/api/uploads/${order.screenshotPath}`} alt="Product screenshot" />
          )}
          <div style={{ marginTop: 10 }}>
            <b>{order.productName}</b> {order.itemCount > 1 && <span className="pill">×{order.itemCount}</span>}
            <div className="meta">
              <span>Expected <b>{formatCents((order.expectedLowCents ?? 0) * order.itemCount)}–{formatCents((order.expectedHighCents ?? 0) * order.itemCount)}</b></span>
              <span>Price limit <b>{formatCents(order.spendingCapCents)}</b></span>
              <span className={`pill ${order.analysisConfidence === "high" ? "ok" : order.analysisConfidence === "low" ? "warn" : ""}`}>
                {order.analysisSource === "claude" ? "AI" : "Estimate"} · {order.analysisConfidence} confidence
              </span>
            </div>
            {isRequester && order.analysisJson && <p className="muted" style={{ marginTop: 8 }}>{JSON.parse(order.analysisJson).reasoning}</p>}
            {order.notes && <p className="muted">Notes: {order.notes}</p>}
            {order.productUrl && <p className="muted" style={{ wordBreak: "break-all" }}><a href={order.productUrl} target="_blank" rel="noreferrer">{order.productUrl}</a></p>}
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="grid2">
            <div><div className="muted">Order #</div><div style={{ fontSize: 22, fontWeight: 700 }}>{order.restaurantOrderNumber}</div></div>
            <div><div className="muted">Pickup name</div><div style={{ fontSize: 22, fontWeight: 700 }}>{order.pickupName}</div></div>
          </div>
          {order.productName && <p className="muted" style={{ marginTop: 8 }}>{order.productName}</p>}
          <FoodPaymentBadge analysisJson={order.analysisJson} destination={destination} />
          {order.screenshotPath && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="shot" style={{ marginTop: 8 }} src={`/api/uploads/${order.screenshotPath}`} alt="Order confirmation" />
          )}
        </div>
      )}

      {/* ───── runner controls ───── */}
      {isRunner && trip && <RunnerPanel order={order} receipt={receipt} />}

      {/* ───── money ───── */}
      <div className="card">
        <h3 style={{ marginBottom: 8 }}>{isRunner ? "Your earnings" : "Payment"}</h3>
        {isRunner ? (
          <table className="money"><tbody>
            <tr><td>Runner fee</td><td>{formatCents(order.runnerFeeCents)}</td></tr>
            {store && <tr><td className="muted">Store purchase (paid by Piggyback card)</td><td className="muted">{formatCents(order.actualSpendCents ?? 0)}</td></tr>}
            <tr className="total"><td>{s === "COMPLETED" ? "Added to your earnings" : "You'll earn"}</td><td>{formatCents(order.runnerFeeCents)}</td></tr>
          </tbody></table>
        ) : (
          <table className="money"><tbody>
            {store && <tr><td>{order.actualSpendCents != null ? "Store purchase" : "Item estimate"}</td><td>{formatCents(order.actualSpendCents ?? order.merchandiseEstCents)}</td></tr>}
            {!store && <tr><td className="muted">Food (you prepaid {destination} in their app)</td><td className="muted">—</td></tr>}
            <tr><td>Runner fee</td><td>{formatCents(order.runnerFeeCents)}</td></tr>
            <tr><td>Piggyback fee</td><td>{formatCents(order.platformFeeCents)}</td></tr>
            {order.holding && ["SETTLED", "REFUNDED"].includes(order.holding.status) ? (
              <>
                <tr><td className="muted">{hold ? "Authorization hold" : "You paid"}</td><td className="muted">{formatCents(order.holding.authorizedCents)}</td></tr>
                {order.holding.releasedCents > 0 && <tr><td>{hold ? "Released (never charged)" : "Refunded to you"}</td><td>−{formatCents(order.holding.releasedCents)}</td></tr>}
                <tr className="total"><td>Final total</td><td>{formatCents(order.holding.authorizedCents - order.holding.releasedCents)}</td></tr>
              </>
            ) : (
              <>
                <tr className="total"><td>{store ? "Likely final charge" : "Total"}</td><td>{formatCents(store ? order.merchandiseEstCents + order.runnerFeeCents + order.platformFeeCents : order.authorizedTotalCents)}</td></tr>
                {store && <tr><td className="muted">{hold ? "Authorization hold (price limit + tax + fees)" : order.holding && ["CHARGED", "PROCESSING"].includes(order.holding.status) ? "Paid now (price limit + fees)" : "You pay now (price limit + fees)"}</td><td className="muted">{formatCents(order.authorizedTotalCents)}</td></tr>}
              </>
            )}
          </tbody></table>
        )}
        {order.holding && (
          <p className="muted" style={{ marginTop: 8 }}>
            {({ CHARGED: hold ? "Hold placed ✓ — you're charged only the final amount at delivery" : "Paid ✓ — Piggyback holds it until delivery", PROCESSING: "Paid ✓ — bank payment clearing", REQUIRES_ACTION: "Waiting for your bank's confirmation", FAILED: "Payment failed", SETTLED: "Settled", REFUNDED: "Refunded" } as Record<string, string>)[order.holding.status] ?? order.holding.status}
            {" · "}{order.holding.provider === "simulated" ? "test mode" : "Stripe"}
          </p>
        )}
      </div>

      {/* ───── requester actions ───── */}
      {isRequester && s === "AWAITING_PAYMENT" && (
        <div className="card stack">
          <p className="muted" style={{ margin: 0 }}>
            {store
              ? hold
                ? `We place an authorization hold of up to ${formatCents(order.authorizedTotalCents)} on your card (price limit, estimated tax and fees). At delivery you're charged only the real receipt amount plus fees; the rest of the hold is released, so there's nothing to refund.`
                : `You pay ${formatCents(order.authorizedTotalCents)} now (the price limit plus fees). Piggyback holds it until your QR handoff; anything the runner doesn't spend is refunded automatically.`
              : `You pay ${formatCents(order.authorizedTotalCents)} now (runner + Piggyback fee). Your food itself must already be paid in the ${destination} app — if the restaurant says it isn't, the runner won't pay and only the ${formatCents(order.runnerFeeCents)} runner fee is kept.`}
            {!trip && " Runners see your request as soon as it's paid. Cancel any time before someone accepts for a full refund."}
          </p>
          <PayButton orderId={order.id} label={hold && store ? `Place order & authorize up to ${formatCents(order.authorizedTotalCents)}` : `Pay ${formatCents(order.authorizedTotalCents)}`} methodLabel={me.paymentMethodLabel} publishableKey={stripePublishableKey()} />
          <ActionForm action={orderAction} hidden={hidden}>
            <Submit name="op" value="cancel" className="btn ghost">Cancel</Submit>
          </ActionForm>
        </div>
      )}
      {isRequester && s === "PAID" && !tripStarted && (
        <ActionForm action={orderAction} hidden={hidden}>
          <Submit name="op" value="cancel" className="btn ghost" pendingText="Cancelling…">Cancel — full refund</Submit>
        </ActionForm>
      )}

      {/* ───── ratings ───── */}
      {s === "COMPLETED" && (
        <div className="card">
          <h3>Rate {other?.name.split(" ")[0]}</h3>
          <ActionForm action={orderAction} hidden={{ ...hidden, op: "rate" }}>
            <div className="stars">
              {[5, 4, 3, 2, 1].map((n) => (
                <span key={n} style={{ display: "contents" }}>
                  <input type="radio" id={`star${n}`} name="stars" value={n} defaultChecked={myRating?.stars === n} required />
                  <label htmlFor={`star${n}`} aria-label={`${n} stars`}>★</label>
                </span>
              ))}
            </div>
            <label className="field"><input name="comment" placeholder="Anything to add? (optional)" defaultValue={myRating?.comment ?? ""} /></label>
            <Submit className="btn secondary">{myRating ? "Update rating" : "Submit rating"}</Submit>
          </ActionForm>
        </div>
      )}

      {/* ───── timeline ───── */}
      <h2>Timeline</h2>
      <ul className="timeline">
        {order.events.map((e) => (
          <li key={e.id}>
            <b>{e.type.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}</b>
            {e.detail && <span className="muted"> — {e.detail}</span>}
            <div className="muted" style={{ fontSize: 12 }}>{e.createdAt.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</div>
          </li>
        ))}
      </ul>

      {/* ───── trust & safety ───── */}
      {trip && ["COMPLETED", "DELIVERED", "RETURNING", "SHOPPING", "FOUND", "PICKED_UP", "CANCELLED"].includes(s) && !openDispute && (
        <details className="card">
          <summary className="muted">Report a problem with this order</summary>
          <ActionForm action={orderAction} hidden={{ ...hidden, op: "dispute" }}>
            <label className="field" style={{ marginTop: 10 }}><textarea name="reason" placeholder="What went wrong?" required /></label>
            <p className="muted">An admin reviews every report. The runner&apos;s earnings for this order are held until it&apos;s resolved.</p>
            <Submit className="btn secondary">Report problem</Submit>
          </ActionForm>
        </details>
      )}
      {other && <details className="card">
        <summary className="muted">Report {other.name.split(" ")[0]}</summary>
        <ActionForm action={reportUserAction} hidden={{ subjectId: other.id, orderId: order.id }}>
          <label className="field" style={{ marginTop: 10 }}><textarea name="reason" placeholder="Tell us what happened" required /></label>
          <Submit className="btn secondary">Send report</Submit>
        </ActionForm>
      </details>}
    </div>
  );
}

type FullOrder = NonNullable<Awaited<ReturnType<typeof loadForTypes>>>;
async function loadForTypes() {
  return db.order.findFirst({ include: { trip: { include: { runner: true } }, requester: true, card: { include: { authorizations: true } } } });
}

function FoodPaymentBadge({ analysisJson, destination }: { analysisJson: string | null; destination: string }) {
  let check: string | undefined, evidence: string | null = null;
  try {
    const a = analysisJson ? JSON.parse(analysisJson) : {};
    check = a.paymentCheck;
    evidence = a.paymentEvidence ?? null;
  } catch { /* old orders */ }
  return (
    <p style={{ marginTop: 8 }}>
      {check === "VERIFIED" ? (
        <span className="pill ok">✓ Prepaid — verified from the confirmation{evidence ? `: “${evidence}”` : ""}</span>
      ) : (
        <span className="pill warn">Prepaid — confirmed by the requester (not checked automatically)</span>
      )}
      <br />
      <small className="muted">Food is paid in the {destination} app. The runner never pays for it.</small>
    </p>
  );
}

function FoodNotPaidButton({ orderId, runnerFee }: { orderId: string; runnerFee: number }) {
  return (
    <details>
      <summary className="muted">Restaurant says it isn&apos;t paid?</summary>
      <ActionForm action={orderAction} hidden={{ orderId }}>
        <p className="muted" style={{ marginTop: 8 }}>
          Don&apos;t pay for it. Leave the food, tap below and the order is cancelled. You still earn your {formatCents(runnerFee)} fee.
        </p>
        <Submit name="op" value="foodNotPaid" className="btn secondary" pendingText="Reporting…">It isn&apos;t paid — I&apos;m not paying</Submit>
      </ActionForm>
    </details>
  );
}

function RunnerPanel({ order, receipt }: { order: FullOrder; receipt: { totalCents: number; status: string } | null }) {
  const s = order.status;
  const hidden = { orderId: order.id };
  const card = order.card;
  const tripStarted = order.trip?.status === "IN_PROGRESS";

  if (order.kind === "RESTAURANT") {
    return (
      <div className="card stack">
        {s === "PAID" && !tripStarted && <p className="muted">Paid and locked in. Tap “I&apos;m leaving now” on the trip when you head out.</p>}
        {s === "PAID" && tripStarted && (
          <ActionForm action={orderAction} hidden={hidden}>
            <p>Ask for order <b>#{order.restaurantOrderNumber}</b> under <b>{order.pickupName}</b>. It&apos;s already paid — <b>never pay for it yourself.</b></p>
            <Submit name="op" value="pickedUp">Picked up</Submit>
          </ActionForm>
        )}
        {s === "PAID" && tripStarted && <FoodNotPaidButton orderId={order.id} runnerFee={order.runnerFeeCents} />}
        {s === "PICKED_UP" && <ReturningForm orderId={order.id} label="Heading back" />}
        {s === "RETURNING" && <HandoffEntry orderId={order.id} />}
        {s === "AWAITING_PAYMENT" && <p className="muted">Waiting for {order.requester.name.split(" ")[0]} to pay. You&apos;ll be notified.</p>}
      </div>
    );
  }

  return (
    <div className="stack" style={{ marginBottom: 10 }}>
      {card && card.status === "ACTIVE" && (
        <div className="vcard">
          <div className="row between"><b>Piggyback</b><span style={{ fontSize: 13 }}>{card.provider === "simulated" ? "TEST CARD" : "VIRTUAL"}</span></div>
          <div className="num">•••• •••• •••• {card.last4}</div>
          <div className="row between" style={{ fontSize: 13 }}>
            <span>{card.merchantName} only · max {formatCents(card.limitCents)}</span>
            <span>until {card.expiresAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>
          </div>
        </div>
      )}
      {card && card.status === "ACTIVE" && (
        <p className="muted">Add this card to Apple Pay or Google Pay and tap to pay at {card.merchantName}. It only works there, only up to the cap, and only until it expires — you never use your own money.</p>
      )}

      <div className="card stack">
        {s === "AWAITING_PAYMENT" && <p className="muted">Waiting for {order.requester.name.split(" ")[0]} to pay. You&apos;ll be notified.</p>}
        {s === "PAID" && !tripStarted && <p className="muted">Paid and locked in. Tap “I&apos;m leaving now” on the trip when you head out.</p>}
        {(s === "SHOPPING" || (s === "PAID" && tripStarted)) && (
          <>
            <ActionForm action={orderAction} hidden={hidden} className="grid2">
              <Submit name="op" value="found" className="btn ok">Found it</Submit>
              <Submit name="op" value="notFound" className="btn danger">Not found</Submit>
            </ActionForm>
            <details>
              <summary className="muted">Offer an alternative</summary>
              <ActionForm action={orderAction} hidden={{ ...hidden, op: "proposeAlt" }}>
                <label className="field" style={{ marginTop: 8 }}><span>What&apos;s available instead?</span><input name="altText" placeholder="Tide PODS Spring Meadow 42ct" required /></label>
                <label className="field"><span>Shelf price ($)</span><input name="altPrice" type="number" step="0.01" min="0" inputMode="decimal" required /></label>
                <Submit className="btn secondary">Send to requester</Submit>
              </ActionForm>
            </details>
          </>
        )}
        {s === "ALT_PROPOSED" && <p className="muted">Waiting for {order.requester.name.split(" ")[0]} to approve the alternative…</p>}
        {(s === "FOUND" || s === "ALT_APPROVED") && (
          <>
            {order.actualSpendCents ? (
              <>
                <p>Paid <b>{formatCents(order.actualSpendCents)}</b> with the Piggyback card.</p>
                {receipt ? (
                  <>
                    <p className="muted">Receipt {formatCents(receipt.totalCents)} uploaded{receipt.status === "FLAGGED" ? " — flagged for review" : " ✓"}.</p>
                    <ReturningForm orderId={order.id} label="Back and ready" />
                  </>
                ) : (
                  <ActionForm action={orderAction} hidden={{ ...hidden, op: "receipt" }}>
                    <label className="field"><span>Receipt photo (required)</span><input type="file" name="receipt" accept="image/*" capture="environment" /></label>
                    <div className="grid2">
                      <label className="field"><span>Receipt total ($)</span><input name="total" type="number" step="0.01" min="0" inputMode="decimal" placeholder="read from photo" /></label>
                      <label className="field"><span>Tax ($)</span><input name="tax" type="number" step="0.01" min="0" inputMode="decimal" placeholder="read from photo" /></label>
                    </div>
                    <Submit className="btn" pendingText="Reading receipt…">Upload receipt</Submit>
                  </ActionForm>
                )}
              </>
            ) : (
              <>
                <p className="muted">Check out with the Piggyback card in your wallet.</p>
                {card?.provider === "simulated" && (
                  <ActionForm action={orderAction} hidden={{ ...hidden, op: "cardPurchase" }}>
                    <div className="alert info">Test mode: simulate the tap-to-pay at the register.</div>
                    <div className="grid2">
                      <label className="field"><span>Merchant</span><input name="merchant" defaultValue={`${card.merchantName.toUpperCase()} #1123`} /></label>
                      <label className="field"><span>Total ($)</span><input name="amount" type="number" step="0.01" inputMode="decimal" defaultValue={(((order.alternativePriceCents ?? Math.round(((order.expectedLowCents ?? 0) + (order.expectedHighCents ?? 0)) / 2) * order.itemCount) * 1.08) / 100).toFixed(2)} /></label>
                    </div>
                    <Submit className="btn secondary">Tap card to pay</Submit>
                  </ActionForm>
                )}
              </>
            )}
          </>
        )}
        {s === "RETURNING" && <HandoffEntry orderId={order.id} />}
        {card && card.authorizations.length > 0 && (
          <div>
            <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Card activity</div>
            {card.authorizations.map((a) => (
              <div key={a.id} className="row between" style={{ fontSize: 14 }}>
                <span>{a.merchantName}</span>
                <span className={a.approved ? "" : "muted"}>{a.approved ? formatCents(a.amountCents) : `Declined — ${a.reason}`}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ReturningForm({ orderId, label }: { orderId: string; label: string }) {
  return (
    <ActionForm action={orderAction} hidden={{ orderId, op: "returning" }}>
      <div className="row">
        <select name="eta" defaultValue="" aria-label="ETA" style={{ flex: 1 }}>
          <option value="">I&apos;m back now</option>
          <option value="5">~5 min away</option>
          <option value="10">~10 min away</option>
          <option value="20">~20 min away</option>
        </select>
        <Submit className="btn sm">{label}</Submit>
      </div>
    </ActionForm>
  );
}

function HandoffEntry({ orderId }: { orderId: string }) {
  return (
    <>
      <Link href="/scan" className="btn">Scan their QR code</Link>
      <ActionForm action={orderAction} hidden={{ orderId, op: "confirmCode" }}>
        <div className="row">
          <input name="code" inputMode="numeric" pattern="\d{6}" maxLength={6} placeholder="or 6-digit code" aria-label="6-digit code" />
          <Submit className="btn sm secondary">Confirm</Submit>
        </div>
      </ActionForm>
    </>
  );
}
