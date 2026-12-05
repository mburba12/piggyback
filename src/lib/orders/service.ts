/**
 * Order lifecycle. Every mutation checks the actor, moves the state machine, writes an
 * OrderEvent (audit trail) and notifies the other party.
 *
 * Money (Payment & Security Master Plan):
 *  - The customer pays IMMEDIATELY; the order becomes PAID before any runner is assigned.
 *    Piggyback holds the money until the customer's QR handoff confirms delivery.
 *  - Store orders are charged the spending cap + fees; whatever the runner didn't spend is
 *    refunded automatically at delivery. Restaurant orders are charged the fees only (the food
 *    was prepaid in the restaurant's app).
 *  - At delivery the runner's fee is added to their earnings (24-hour review, then available,
 *    paid out free on Friday or instantly for 1%). See ../wallet.ts.
 *  - Every charge/refund carries an idempotency key; every movement is a LedgerEntry.
 */
import { storeRunsOpen, STORE_RUNS_CLOSED_MESSAGE } from "../cards/readiness";
import { itemCountProblem, restrictedItemProblem, storeProblem, RESTRICTED_MESSAGE } from "@/lib/rules";
import { db } from "../db";
import { notify } from "../notify";
import { payments, usesHold, type ChargeResult } from "../payments/provider";
import { cardIssuer, decideAuthorization } from "../cards/issuer";
import { takeAiQuota } from "../ai/quota";
import { analyzeOrderConfirmation, analyzeProduct, checkFoodPayment, type FoodPaymentCheck } from "../ai/analyzer";
import { saveUpload } from "../storage";
import { newHandoffPayload, parseHandoffPayload } from "../qr";
import { quoteRestaurant, quoteStore, settleStore, spendingCapCents, formatCents } from "../pricing";
import { CARD_TTL_HOURS_AFTER_DEPARTURE, QR_TTL_MINUTES } from "../constants";
import { canSee } from "../groups";
import { assertCanTransact, assertOrderLimit, assertRunLimit } from "../account";
import { isBlockedBetween } from "../blocks";
import { checkCancellations, checkOrderVelocity, flag } from "../fraud";
import { creditEarning, holdOrderEarnings, reverseOrderEarnings } from "../wallet";

export class OrderError extends Error {}

const CLOSED = ["CANCELLED", "REFUNDED", "NOT_FOUND"];
/** Money has actually been taken from the customer (bank debits count while clearing). */
const CHARGED = ["CHARGED", "PROCESSING"];

async function event(orderId: string, actorId: string | null, type: string, detail?: string) {
  await db.orderEvent.create({ data: { orderId, actorId, type, detail } });
}

async function loadOrder(orderId: string) {
  const order = await db.order.findUnique({
    where: { id: orderId },
    include: { trip: { include: { runner: true, card: true } }, requester: true, holding: true, card: true, openRequest: true },
  });
  if (!order) throw new OrderError("Order not found");
  return order;
}
type LoadedOrder = Awaited<ReturnType<typeof loadOrder>>;
type TripOrder = LoadedOrder & { trip: NonNullable<LoadedOrder["trip"]>; tripId: string };

function withTrip(order: LoadedOrder): TripOrder {
  if (!order.trip || !order.tripId) throw new OrderError("No runner has accepted this order yet");
  return order as TripOrder;
}
function assertRunner(order: LoadedOrder, userId: string): TripOrder {
  const o = withTrip(order);
  if (o.trip.runnerId !== userId) throw new OrderError("Only the runner can do that");
  return o;
}
function assertRequester(order: LoadedOrder, userId: string) {
  if (order.requesterId !== userId) throw new OrderError("Only the requester can do that");
}
function assertStatus(order: LoadedOrder, ...allowed: string[]) {
  if (!allowed.includes(order.status)) throw new OrderError(`Not allowed while order is ${order.status}`);
}
async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof OrderError) throw e;
    throw new OrderError(e instanceof Error ? e.message : String(e));
  }
}

export async function slotsUsed(tripId: string) {
  return db.order.count({ where: { tripId, status: { notIn: CLOSED } } });
}

async function loadJoinableTrip(tripId: string, userId: string, communityId: string) {
  const trip = await db.trip.findUnique({ where: { id: tripId }, include: { openRequest: true } });
  if (!trip || !(await canSee(userId, communityId, trip))) throw new OrderError("Trip not found");
  if (await isBlockedBetween(userId, trip.runnerId)) throw new OrderError("Trip not found");
  if (trip.status !== "OPEN") throw new OrderError("This trip is no longer taking requests");
  if (trip.runnerId === userId) throw new OrderError("You can't piggyback on your own trip");
  if (trip.departureAt < new Date()) throw new OrderError("This trip already left");
  if (trip.openRequest) throw new OrderError("This trip is reserved for the member who posted the request");
  if ((await slotsUsed(trip.id)) >= trip.maxSlots) throw new OrderError("Trip is full");
  const existing = await db.order.findFirst({ where: { tripId, requesterId: userId, status: { notIn: CLOSED } } });
  if (existing) throw new OrderError("You already joined this trip");
  return trip;
}

/** Account checks every new order goes through. */
async function assertCanOrder(userId: string) {
  await guard(() => assertCanTransact(userId));
  await guard(() => assertOrderLimit(userId));
  // Every order runs a paid screenshot check before it's saved; cap them per day.
  const over = await takeAiQuota(userId, "order screenshot");
  if (over) throw new OrderError(over);
}

// ───────────────────────── estimate (screenshot → quote) ─────────────────────────

async function storeOrderData(p: { destination: string; screenshot: File | null; productUrl?: string; notes?: string; itemCount: number; title?: string }) {
  const countProblem = itemCountProblem(Math.floor(p.itemCount));
  if (countProblem) throw new OrderError(countProblem);
  const typed = restrictedItemProblem(p.title, p.notes, p.productUrl);
  if (typed) throw new OrderError(typed);
  const upload = await saveUpload(p.screenshot);
  if (!upload) throw new OrderError("A product screenshot is required");
  const analysis = await analyzeProduct({ image: upload.image, store: p.destination, productUrl: p.productUrl, notes: p.notes });
  // itemCount = quantity of the screenshotted product; estimate and cap scale with it.
  if (analysis.restricted) throw new OrderError(`${RESTRICTED_MESSAGE} This product looks like one.`);
  const found = restrictedItemProblem(analysis.productName, analysis.brand);
  if (found) throw new OrderError(found);
  const qty = Math.floor(p.itemCount);
  const midpoint = Math.round((analysis.expectedLowCents + analysis.expectedHighCents) / 2);
  const merchandiseEstCents = Math.max(midpoint, analysis.screenshotPriceCents ?? 0) * qty;
  const cap = spendingCapCents(analysis.expectedHighCents * qty, (analysis.screenshotPriceCents ?? 0) * qty);
  const quote = quoteStore({ merchandiseEstCents, spendingCapCents: cap, itemCount: qty });
  return {
    data: {
      kind: "STORE",
      status: "AWAITING_PAYMENT",
      itemCount: qty,
      notes: p.notes || null,
      productUrl: p.productUrl || null,
      screenshotPath: upload.name,
      analysisJson: JSON.stringify(analysis),
      productName: analysis.productName,
      expectedLowCents: analysis.expectedLowCents,
      expectedHighCents: analysis.expectedHighCents,
      merchandiseEstCents: quote.merchandiseEstCents,
      spendingCapCents: quote.spendingCapCents,
      analysisConfidence: analysis.confidence,
      analysisSource: analysis.source,
      runnerFeeCents: quote.runnerFeeCents,
      platformFeeCents: quote.platformFeeCents,
      authorizedTotalCents: quote.authorizedTotalCents,
    },
    detail: `Estimated (${analysis.source}): ${analysis.productName}, ${formatCents(analysis.expectedLowCents)}–${formatCents(analysis.expectedHighCents)}, cap ${formatCents(cap)}`,
  };
}

async function restaurantOrderData(p: { destination: string; screenshot: File | null; orderNumber?: string; pickupName?: string; largeMeal: boolean; prepaidConfirmed: boolean }) {
  const upload = await saveUpload(p.screenshot);
  if (!upload) throw new OrderError("An order confirmation screenshot is required");
  const parsed = await analyzeOrderConfirmation({ image: upload.image, restaurant: p.destination, typedOrderNumber: p.orderNumber, typedPickupName: p.pickupName });
  if (parsed.source === "claude" && parsed.restaurantName && !parsed.restaurantName.toLowerCase().includes(p.destination.toLowerCase().split(" ")[0].replace(/[^a-z]/g, ""))) {
    throw new OrderError(`That confirmation looks like it's from ${parsed.restaurantName}, but this order is for ${p.destination}`);
  }
  // The food must already be paid in the restaurant's app — the runner never pays for it.
  let paymentCheck: FoodPaymentCheck;
  try {
    paymentCheck = checkFoodPayment(parsed, p.prepaidConfirmed, p.destination);
  } catch (e) {
    throw new OrderError((e as Error).message);
  }
  const restricted = restrictedItemProblem(parsed.itemSummary);
  if (restricted) throw new OrderError(restricted);
  const orderNumber = parsed.orderNumber ?? p.orderNumber;
  const pickupName = parsed.pickupName ?? p.pickupName;
  if (!orderNumber || !pickupName) throw new OrderError("We need the order number and pickup name — type them in if the screenshot doesn't show them");
  const quote = quoteRestaurant(p.largeMeal);
  return {
    data: {
      kind: "RESTAURANT",
      status: "AWAITING_PAYMENT",
      itemCount: 1,
      screenshotPath: upload.name,
      analysisJson: JSON.stringify({ ...parsed, paymentCheck }),
      analysisSource: parsed.source,
      analysisConfidence: parsed.confidence,
      productName: parsed.itemSummary ?? `${p.destination} order`,
      restaurantOrderNumber: orderNumber,
      pickupName,
      largeMeal: p.largeMeal,
      runnerFeeCents: quote.runnerFeeCents,
      platformFeeCents: quote.platformFeeCents,
      authorizedTotalCents: quote.totalCents,
    },
    detail: `Order #${orderNumber} for ${pickupName} — ${paymentCheck === "VERIFIED" ? `prepaid, verified from confirmation${parsed.paymentEvidence ? ` (“${parsed.paymentEvidence}”)` : ""}` : "prepaid, confirmed by requester"}`,
  };
}

// ───────────────────────── join a posted trip ─────────────────────────

export async function joinStoreTrip(p: { userId: string; communityId: string; tripId: string; screenshot: File | null; productUrl?: string; notes?: string; itemCount: number }) {
  await assertCanOrder(p.userId);
  const trip = await loadJoinableTrip(p.tripId, p.userId, p.communityId);
  if (trip.kind !== "STORE") throw new OrderError("Wrong trip type");
  const { data, detail } = await storeOrderData({ ...p, destination: trip.destination });
  const order = await db.order.create({ data: { ...data, tripId: trip.id, requesterId: p.userId } });
  await event(order.id, p.userId, "JOINED", detail);
  await checkOrderVelocity(p.userId);
  return order;
}

export async function joinRestaurantTrip(p: { userId: string; communityId: string; tripId: string; screenshot: File | null; orderNumber?: string; pickupName?: string; largeMeal: boolean; prepaidConfirmed: boolean }) {
  await assertCanOrder(p.userId);
  const trip = await loadJoinableTrip(p.tripId, p.userId, p.communityId);
  if (trip.kind !== "RESTAURANT") throw new OrderError("Wrong trip type");
  const { data, detail } = await restaurantOrderData({ ...p, destination: trip.destination });
  const order = await db.order.create({ data: { ...data, tripId: trip.id, requesterId: p.userId } });
  await event(order.id, p.userId, "JOINED", detail);
  await checkOrderVelocity(p.userId);
  return order;
}

// ───────────────────────── post a request (paid before any runner sees it) ─────────────────────────

export async function createRequest(p: {
  userId: string; communityId: string; groupId: string | null; kind: "STORE" | "RESTAURANT"; title: string; destination: string; withinHours: number; note?: string;
  screenshot: File | null; itemCount: number; productUrl?: string; orderNumber?: string; pickupName?: string; largeMeal: boolean; prepaidConfirmed: boolean;
}) {
  await assertCanOrder(p.userId);
  if (p.title.trim().length < 3) throw new OrderError("What do you need?");
  if (!p.destination.trim()) throw new OrderError("Where from?");
  const storeIssue = storeProblem(p.destination);
  if (storeIssue) throw new OrderError(storeIssue);
  const hours = Math.max(0.5, Math.min(48, p.withinHours || 3));
  const built = p.kind === "RESTAURANT"
    ? await restaurantOrderData({ destination: p.destination, screenshot: p.screenshot, orderNumber: p.orderNumber, pickupName: p.pickupName, largeMeal: p.largeMeal, prepaidConfirmed: p.prepaidConfirmed })
    : await storeOrderData({ destination: p.destination, screenshot: p.screenshot, productUrl: p.productUrl, notes: p.note, itemCount: p.itemCount, title: p.title });
  const req = await db.openRequest.create({
    data: {
      communityId: p.communityId, creatorId: p.userId, kind: p.kind, title: p.title.trim(), destination: p.destination.trim(),
      itemCount: built.data.itemCount, neededBy: new Date(Date.now() + hours * 3600_000), note: p.note || null, groupId: p.groupId, status: "DRAFT",
    },
  });
  const order = await db.order.create({ data: { ...built.data, requesterId: p.userId, openRequestId: req.id } });
  await event(order.id, p.userId, "REQUEST_POSTED", built.detail);
  await checkOrderVelocity(p.userId);
  return order;
}

// ───────────────────────── pay (customer is charged now) ─────────────────────────

/**
 * Charges the customer for the whole order up front. Safe to call twice: a holding that is
 * already charged or processing is returned as-is, and the idempotency key
 * `pay-<order>-<attempt>` means a retried request can never create a second charge.
 *
 * Returns `{ clientSecret }` when the card needs 3-D Secure (finished in the app).
 */
export async function payOrder(userId: string, orderId: string): Promise<{ status: "paid" | "requires_action"; clientSecret?: string }> {
  const order = await loadOrder(orderId);
  assertRequester(order, userId);
  if (order.holding && CHARGED.includes(order.holding.status)) return { status: "paid" };
  assertStatus(order, "AWAITING_PAYMENT");
  if (order.trip && order.trip.departureAt < new Date(Date.now() - 60 * 60_000)) throw new OrderError("This trip already left");
  if (order.trip && order.trip.status !== "OPEN") throw new OrderError("This trip is no longer taking requests");
  const user = await guard(() => assertCanTransact(userId));
  if (order.trip && (await isBlockedBetween(userId, order.trip.runnerId))) throw new OrderError("You can't order from this runner");

  const provider = payments();
  const customerId = await provider.ensureCustomer(user);
  if (customerId !== user.stripeCustomerId) await db.user.update({ where: { id: userId }, data: { stripeCustomerId: customerId } });

  // A previous attempt that failed gets a fresh attempt number (and so a fresh idempotency key);
  // one that is waiting for 3-D Secure is re-checked instead of charged again.
  let attempt = order.holding?.attempt ?? 1;
  if (order.holding?.status === "REQUIRES_ACTION") {
    const st = await provider.chargeStatus(order.holding.providerRef);
    if (st.status !== "failed") return finishCharge(order, st, attempt);
  }
  if (order.holding?.status === "FAILED" || order.holding?.status === "REQUIRES_ACTION") attempt += 1;

  const res = await provider.charge({
    customerId,
    paymentMethodId: user.paymentMethodId!,
    methodType: user.paymentMethodType === "BANK" ? "BANK" : "CARD",
    amountCents: order.authorizedTotalCents,
    description: `Piggyback ${order.kind === "STORE" ? "store run" : "food run"} — ${order.productName ?? order.trip?.destination ?? order.openRequest?.destination ?? "order"}`,
    orderId,
    // Fee breakdown on the Stripe payment, for reconciliation in the Stripe Dashboard.
    metadata: {
      tier: order.kind === "STORE" ? "store" : "food",
      driverFeeCents: String(order.runnerFeeCents),
      platformFeeCents: String(order.platformFeeCents),
      priceLimitCents: String(order.spendingCapCents ?? 0),
      pricing: "decision-121",
    },
    email: user.email,
    idempotencyKey: `pay-${orderId}-${attempt}`,
  });
  return finishCharge(order, res, attempt);
}

/** After the customer finishes 3-D Secure in the app. */
export async function confirmPayment(userId: string, orderId: string) {
  const order = await loadOrder(orderId);
  assertRequester(order, userId);
  if (!order.holding) throw new OrderError("No payment started");
  if (CHARGED.includes(order.holding.status)) return { status: "paid" as const };
  const st = await payments().chargeStatus(order.holding.providerRef);
  return finishCharge(order, st, order.holding.attempt);
}

async function finishCharge(order: LoadedOrder, res: ChargeResult, attempt: number): Promise<{ status: "paid" | "requires_action"; clientSecret?: string }> {
  const provider = payments();
  const status = res.status === "succeeded" ? "CHARGED" : res.status === "processing" ? "PROCESSING" : res.status === "requires_action" ? "REQUIRES_ACTION" : "FAILED";
  const methodType = order.requester.paymentMethodType === "BANK" ? "BANK" : "CARD";
  const captureMethod = usesHold(methodType) ? "MANUAL" : "AUTOMATIC";
  const fields = { provider: provider.name, providerRef: res.ref, status, attempt, authorizedCents: order.authorizedTotalCents, captureMethod };
  const holding = order.holding
    ? await db.holding.update({ where: { id: order.holding.id }, data: fields })
    : await db.holding.create({ data: { orderId: order.id, ...fields } });

  if (status === "FAILED") {
    await event(order.id, order.requesterId, "PAYMENT_FAILED", res.error ?? "Declined");
    const fails = await db.orderEvent.count({ where: { actorId: order.requesterId, type: "PAYMENT_FAILED", createdAt: { gt: new Date(Date.now() - 86_400_000) } } });
    if (fails >= 3) await flag(order.requesterId, "PAYMENT_FAILED", `${fails} failed payments in 24 hours`);
    throw new OrderError(`Payment didn't go through: ${res.error ?? "declined"}. Try again or update your payment method.`);
  }
  if (status === "REQUIRES_ACTION") return { status: "requires_action", clientSecret: res.clientSecret };

  // Charged: record it once, then the order is PAID.
  const recorded = await db.ledgerEntry.findFirst({ where: { holdingId: holding.id, type: "CHARGE" } });
  if (!recorded) await db.ledgerEntry.create({ data: { holdingId: holding.id, type: "CHARGE", amountCents: order.authorizedTotalCents, memo: `${captureMethod === "MANUAL" ? "Authorization hold placed" : "Paid by customer"} (${res.ref})${status === "PROCESSING" ? " — bank debit clearing" : ""}` } });
  if (order.status === "AWAITING_PAYMENT") await afterPaid(order.id);
  return { status: "paid" };
}

/** Order is paid: requests go live for runners; trip orders get their card and notify the runner. */
async function afterPaid(orderId: string) {
  const claimed = await db.order.updateMany({ where: { id: orderId, status: "AWAITING_PAYMENT" }, data: { status: "PAID" } });
  if (claimed.count !== 1) return;
  const order = await loadOrder(orderId);
  await event(orderId, order.requesterId, "PAID", order.holding?.captureMethod === "MANUAL" ? `Authorization hold of up to ${formatCents(order.authorizedTotalCents)} placed. You're charged only the final amount at delivery.` : `${formatCents(order.authorizedTotalCents)} paid — Piggyback holds it until delivery`);
  if (order.openRequest && !order.trip) {
    await db.openRequest.update({ where: { id: order.openRequest.id }, data: { status: "OPEN" } });
    return;
  }
  const o = withTrip(order);
  const trip = await db.trip.findUniqueOrThrow({ where: { id: o.tripId } });
  if ((await slotsUsed(trip.id)) >= trip.maxSlots && trip.status === "OPEN") await db.trip.update({ where: { id: trip.id }, data: { status: "FULL" } });
  await notify(o.trip.runnerId, "New paid order", `${o.requester.name} joined your ${o.trip.destination} trip (paid)`, `/orders/${orderId}`);
}

const SHOPPING_OPEN = ["SHOPPING", "FOUND", "ALT_PROPOSED", "ALT_APPROVED"];

/**
 * One virtual card per store trip, issued when the runner leaves. Limit = the sum of the paid
 * orders' price limits, so one tap at the register covers everyone.
 */
async function issueTripCard(tripId: string, statuses: string[] = ["SHOPPING"]) {
  const trip = await db.trip.findUniqueOrThrow({ where: { id: tripId }, include: { runner: true, card: true, orders: { where: { kind: "STORE", status: { in: statuses as never } } } } });
  if (trip.card || trip.kind !== "STORE" || !trip.orders.length) return;
  const limitCents = trip.orders.reduce((s, o) => s + o.spendingCapCents, 0);
  const expiresAt = new Date(Math.max(Date.now(), trip.departureAt.getTime()) + CARD_TTL_HOURS_AFTER_DEPARTURE * 3600_000);
  const issuer = cardIssuer();
  const card = await issuer.issue({ tripId, runnerName: trip.runner.name, runnerEmail: trip.runner.email, merchant: trip.destination, limitCents, expiresAt });
  await db.virtualCard.create({
    data: { tripId, provider: issuer.name, providerRef: card.ref, last4: card.last4, merchantName: trip.destination, merchantCategories: card.categories.join(","), limitCents, expiresAt },
  });
  for (const o of trip.orders) {
    await event(o.id, null, "CARD_ISSUED", `Trip card •${card.last4}: ${trip.destination} only, max ${formatCents(limitCents)} for ${trip.orders.length} order${trip.orders.length === 1 ? "" : "s"}, expires ${expiresAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`);
  }
}

/**
 * An order left the trip (cancelled / not found / delivered). Cancel the trip card when no order
 * still needs it; otherwise lower its limit by the dropped order's price limit.
 */
async function updateTripCard(tripId: string, dropCapCents = 0) {
  const card = await db.virtualCard.findUnique({ where: { tripId } });
  if (!card || card.status !== "ACTIVE") return;
  const open = await db.order.count({ where: { tripId, kind: "STORE", status: { in: SHOPPING_OPEN } } });
  if (open === 0) {
    await cardIssuer().cancel(card.providerRef);
    await db.virtualCard.update({ where: { id: card.id }, data: { status: "CANCELLED" } });
  } else if (dropCapCents > 0) {
    const limitCents = Math.max(card.spentCents, card.limitCents - dropCapCents);
    await cardIssuer().setLimit(card.providerRef, limitCents);
    await db.virtualCard.update({ where: { id: card.id }, data: { limitCents } });
  }
}

/** Webhook: a bank debit that was "processing" finally failed. */
export async function paymentFailedLater(providerRef: string, reason: string) {
  const holding = await db.holding.findFirst({ where: { providerRef }, include: { order: true } });
  if (!holding || holding.status === "FAILED" || holding.status === "REQUIRES_ACTION") return;
  await db.holding.update({ where: { id: holding.id }, data: { status: "FAILED", ledger: { create: { type: "REFUND", amountCents: holding.authorizedCents, memo: `Payment failed after posting (no money collected): ${reason}` } } } });
  await flag(holding.order.requesterId, "PAYMENT_FAILED", `Bank payment failed: ${reason}`);
  const order = await loadOrder(holding.orderId);
  if (!["COMPLETED", ...CLOSED].includes(order.status)) await closeOrder(order, "CANCELLED", null, `Payment failed: ${reason}`);
  await notify(order.requesterId, "Payment failed", `Your bank payment for this order failed (${reason}), so the order was cancelled.`, `/orders/${order.id}`);
}

/** Webhook: a charge succeeded later (bank debit cleared / 3-D Secure finished outside the app). */
export async function paymentSucceededLater(providerRef: string) {
  const holding = await db.holding.findFirst({ where: { providerRef }, include: { order: true } });
  if (!holding) return;
  if (holding.status === "PROCESSING") await db.holding.update({ where: { id: holding.id }, data: { status: "CHARGED" } });
  if (holding.status === "REQUIRES_ACTION" || holding.status === "FAILED") {
    if (holding.order.status === "AWAITING_PAYMENT") {
      await finishCharge(await loadOrder(holding.orderId), { ref: providerRef, status: "succeeded" }, holding.attempt);
    } else {
      // The order was cancelled meanwhile — give the money straight back.
      await db.holding.update({ where: { id: holding.id }, data: { status: "CHARGED" } });
      await closeOrder(await loadOrder(holding.orderId), holding.order.status, null, "Late payment refunded (order was already closed)");
    }
  }
}

/**
 * Give unused money back. On a card hold, capture only what's kept and the rest is released
 * (never charged, so no refund). On a charge (bank debit), refund. Returns the ledger type.
 */
async function returnMoney(h: { providerRef: string; captureMethod: string; status: string }, keepCents: number, backCents: number, key: string): Promise<"RELEASE" | "REFUND"> {
  if (h.captureMethod === "MANUAL" && h.status !== "SETTLED") {
    await payments().capture(h.providerRef, keepCents, `capture-${key}`);
    return "RELEASE";
  }
  if (backCents > 0) await payments().refund(h.providerRef, backCents, `refund-${key}`);
  return "REFUND";
}

// ───────────────────────── runner actions ─────────────────────────

export async function startTrip(userId: string, tripId: string) {
  const trip = await db.trip.findUnique({ where: { id: tripId }, include: { orders: true } });
  if (!trip || trip.runnerId !== userId) throw new OrderError("Only the runner can start the trip");
  if (!["OPEN", "FULL"].includes(trip.status)) throw new OrderError("This trip already started");
  // Issue the Trip Card FIRST: if Stripe refuses, nothing has changed and the runner can retry.
  if (trip.kind === "STORE" && trip.orders.some((o) => o.status === "PAID")) {
    if (!(await storeRunsOpen())) throw new OrderError(STORE_RUNS_CLOSED_MESSAGE);
    try {
      await issueTripCard(tripId, ["PAID"]);
    } catch (err) {
      console.error("[trip] card issue failed", err);
      throw new OrderError("We couldn't create the trip card. Nothing was changed; try Start trip again in a minute.");
    }
  }
  await db.trip.update({ where: { id: tripId }, data: { status: "IN_PROGRESS" } });
  for (const o of trip.orders.filter((o) => o.status === "PAID")) {
    const next = o.kind === "STORE" ? "SHOPPING" : "PAID";
    await db.order.update({ where: { id: o.id }, data: { status: next } });
    await event(o.id, userId, "TRIP_STARTED");
    await notify(o.requesterId, "Your runner is on the way", `The ${trip.destination} trip just left`, `/orders/${o.id}`);
  }
  // Unpaid joins are dropped once the trip leaves (nothing was charged).
  for (const o of trip.orders.filter((o) => o.status === "AWAITING_PAYMENT")) {
    await closeOrder(await loadOrder(o.id), "CANCELLED", null, "Trip left before payment");
  }
}

export async function markFound(userId: string, orderId: string) {
  const order = assertRunner(await loadOrder(orderId), userId);
  assertStatus(order, "SHOPPING", "PAID");
  await db.order.update({ where: { id: orderId }, data: { status: "FOUND", shoppingResult: "FOUND" } });
  await event(orderId, userId, "FOUND");
  await notify(order.requesterId, "Item found", `${order.productName ?? "Your item"} is in the cart`, `/orders/${orderId}`);
}

export async function markNotFound(userId: string, orderId: string) {
  const order = assertRunner(await loadOrder(orderId), userId);
  assertStatus(order, "SHOPPING", "PAID");
  await closeOrder(order, "NOT_FOUND", userId, "Item not found — full refund");
  await notify(order.requesterId, "Item not found", `Your runner couldn't find ${order.productName ?? "your item"}. You were refunded in full.`, `/orders/${orderId}`);
}

export async function proposeAlternative(userId: string, orderId: string, text: string, priceCents: number) {
  const order = assertRunner(await loadOrder(orderId), userId);
  assertStatus(order, "SHOPPING", "PAID");
  if (!text.trim()) throw new OrderError("Describe the alternative");
  if (!(priceCents > 0)) throw new OrderError("Enter the alternative's price");
  if (priceCents > order.spendingCapCents) throw new OrderError(`Alternative must fit the paid cap of ${formatCents(order.spendingCapCents)}`);
  await db.order.update({ where: { id: orderId }, data: { status: "ALT_PROPOSED", shoppingResult: "ALTERNATIVE", alternativeText: text.trim(), alternativePriceCents: priceCents } });
  await event(orderId, userId, "ALT_PROPOSED", `${text} (${formatCents(priceCents)})`);
  await notify(order.requesterId, "Alternative available", `${text} for ${formatCents(priceCents)} — approve or reject`, `/orders/${orderId}`);
}

export async function respondToAlternative(userId: string, orderId: string, approve: boolean) {
  const order = withTrip(await loadOrder(orderId));
  assertRequester(order, userId);
  assertStatus(order, "ALT_PROPOSED");
  if (approve) {
    await db.order.update({ where: { id: orderId }, data: { status: "ALT_APPROVED", productName: order.alternativeText } });
    await event(orderId, userId, "ALT_APPROVED");
    await notify(order.trip.runnerId, "Alternative approved", `${order.requester.name} approved: ${order.alternativeText}`, `/orders/${orderId}`);
  } else {
    await closeOrder(order, "CANCELLED", userId, "Alternative rejected — full refund");
    await notify(order.trip.runnerId, "Alternative rejected", `${order.requester.name} passed on the alternative. Leave it on the shelf.`, `/orders/${orderId}`);
  }
}

/** Dev/demo stand-in for a real card swipe (production: Stripe issuing_authorization webhook). */
export async function simulateCardPurchase(userId: string, tripId: string, merchantName: string, amountCents: number) {
  const card = await db.virtualCard.findUnique({ where: { tripId }, include: { trip: true } });
  if (!card || card.trip?.runnerId !== userId) throw new OrderError("No card on this trip");
  return recordCardAuthorization(card.id, merchantName, amountCents);
}

export async function recordCardAuthorization(cardId: string, merchantName: string, amountCents: number) {
  const card = await db.virtualCard.findUniqueOrThrow({ where: { id: cardId } });
  const decision = decideAuthorization(card, { merchantName, amountCents });
  await db.cardAuthorization.create({ data: { cardId, merchantName, amountCents, approved: decision.approved, reason: decision.reason } });
  if (decision.approved) {
    await db.virtualCard.update({ where: { id: cardId }, data: { spentCents: { increment: amountCents } } });
    // Legacy per-order card: the order's spend is the card's spend. Trip cards: the receipt splits it.
    if (card.orderId) await db.order.update({ where: { id: card.orderId }, data: { actualSpendCents: card.spentCents + amountCents } });
  }
  const detail = `${merchantName} ${formatCents(amountCents)}${decision.reason ? ` — ${decision.reason}` : ""}`;
  const orderIds = card.orderId ? [card.orderId] : (await db.order.findMany({ where: { tripId: card.tripId!, kind: "STORE", status: { in: SHOPPING_OPEN } }, select: { id: true } })).map((o) => o.id);
  for (const id of orderIds) await event(id, null, decision.approved ? "CARD_APPROVED" : "CARD_DECLINED", detail);
  return decision;
}

export async function markPickedUp(userId: string, orderId: string) {
  const order = assertRunner(await loadOrder(orderId), userId);
  assertStatus(order, "PAID");
  if (order.kind !== "RESTAURANT") throw new OrderError("Only for restaurant orders");
  await db.order.update({ where: { id: orderId }, data: { status: "PICKED_UP" } });
  await event(orderId, userId, "PICKED_UP");
  await notify(order.requesterId, "Order picked up", `Your ${order.trip.destination} order is with your runner`, `/orders/${orderId}`);
}

/**
 * The restaurant says the food isn't paid. The runner does NOT pay. The order is cancelled, the
 * customer keeps paying only the runner fee (the runner still made the trip — they were told
 * this up front), the Piggyback fee is refunded, and an admin report is filed for review.
 */
export async function reportFoodNotPaid(userId: string, orderId: string) {
  const order = assertRunner(await loadOrder(orderId), userId);
  if (order.kind !== "RESTAURANT") throw new OrderError("Only for restaurant orders");
  assertStatus(order, "PAID");
  const holding = order.holding;
  if (!holding || !CHARGED.includes(holding.status)) throw new OrderError("This order isn't paid");

  const fee = Math.min(order.runnerFeeCents, holding.authorizedCents);
  const refund = holding.authorizedCents - fee;
  const backType = await returnMoney(holding, fee, refund, `${orderId}-foodnotpaid`);
  await db.holding.update({
    where: { id: holding.id },
    data: {
      status: "SETTLED", capturedCents: fee, releasedCents: refund, runnerPayoutCents: fee, platformFeeCents: 0,
      ledger: {
        create: [
          { type: "RUNNER_EARNING", amountCents: fee, memo: `Runner fee → ${order.trip.runner.name} (food was not prepaid)` },
          ...(refund ? [{ type: backType, amountCents: refund, memo: backType === "RELEASE" ? "Rest of the hold released" : "Piggyback fee refunded" }] : []),
        ],
      },
    },
  });
  await creditEarning(order.trip.runnerId, orderId, fee, `${order.trip.destination} trip — food wasn't prepaid`);
  await db.order.update({ where: { id: orderId }, data: { status: "CANCELLED", platformFeeCents: 0 } });
  await event(orderId, userId, "FOOD_NOT_PAID", `${order.trip.destination} said order #${order.restaurantOrderNumber} wasn't paid. Runner did not pay. Customer charged the ${formatCents(fee)} runner fee only.`);
  await db.report.create({
    data: { filerId: userId, subjectId: order.requesterId, orderId, reason: `Automatic: restaurant order #${order.restaurantOrderNumber} at ${order.trip.destination} was not prepaid at pickup.` },
  });
  await notify(order.requesterId, "Your food wasn't paid for", `${order.trip.destination} said order #${order.restaurantOrderNumber} isn't paid, so your runner couldn't pick it up. You were refunded ${formatCents(refund)}; the ${formatCents(fee)} runner fee is kept. If the restaurant made a mistake, report a problem on the order.`, `/orders/${orderId}`);
  await notify(order.trip.runnerId, `You still earn ${formatCents(fee)}`, "Thanks for not paying for someone else's food. The order was cancelled.", `/orders/${orderId}`);
}

export async function markReturning(userId: string, orderId: string, etaMinutes: number | null) {
  const order = assertRunner(await loadOrder(orderId), userId);
  if (order.kind === "STORE") {
    assertStatus(order, "FOUND", "ALT_APPROVED");
    const receipt = await db.receipt.findFirst({ where: { tripId: order.trip.id, status: { not: "REJECTED" } } });
    if (!receipt || order.actualSpendCents == null) throw new OrderError("Pay with the trip card and upload the receipt on the trip page before marking Back and Ready");
  } else {
    assertStatus(order, "PICKED_UP");
  }
  await db.order.update({ where: { id: orderId }, data: { status: "RETURNING", etaMinutes } });
  await event(orderId, userId, "RETURNING", etaMinutes ? `ETA ${etaMinutes} min` : "Back and ready");
  await notify(order.requesterId, order.kind === "STORE" ? "Back and ready" : "On the way back", etaMinutes ? `About ${etaMinutes} min away. Open your QR code for handoff.` : "Your runner is back. Open your QR code for handoff.", `/orders/${orderId}`);
}

// ───────────────────────── QR handoff + settlement ─────────────────────────

export async function issueHandoffCode(userId: string, orderId: string) {
  const order = await loadOrder(orderId);
  assertRequester(order, userId);
  assertStatus(order, "RETURNING");
  const { nonce, shortCode, expiresAt, payload } = newHandoffPayload(orderId, QR_TTL_MINUTES);
  await db.handoffToken.create({ data: { orderId, nonce, shortCode, expiresAt } });
  return { payload, shortCode, expiresAt };
}

export async function confirmHandoff(userId: string, input: { payload?: string; orderId?: string; shortCode?: string }) {
  let orderId: string;
  let token;
  if (input.payload) {
    const parsed = parseHandoffPayload(input.payload);
    if ("error" in parsed) throw new OrderError(parsed.error);
    orderId = parsed.orderId;
    token = await db.handoffToken.findUnique({ where: { nonce: parsed.nonce } });
  } else if (input.orderId && input.shortCode) {
    orderId = input.orderId;
    token = await db.handoffToken.findFirst({ where: { orderId, shortCode: input.shortCode.trim(), expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } });
  } else {
    throw new OrderError("Scan the requester's QR code or enter their 6-digit code");
  }
  if (!token || token.orderId !== orderId) throw new OrderError("Code not recognized");
  if (token.usedAt) throw new OrderError("This code was already used");

  const order = assertRunner(await loadOrder(orderId), userId);
  assertStatus(order, "RETURNING");

  await db.handoffToken.update({ where: { id: token.id }, data: { usedAt: new Date() } });
  await db.order.update({ where: { id: orderId }, data: { status: "DELIVERED" } });
  await event(orderId, userId, "DELIVERED", "QR handoff confirmed by customer");
  await settle(orderId);
  return orderId;
}

/** Delivery confirmed: refund the unused part, record fees, add the runner's earnings (24h review). */
async function settle(orderId: string) {
  const order = withTrip(await loadOrder(orderId));
  const holding = order.holding;
  if (!holding || !CHARGED.includes(holding.status)) throw new OrderError("This order isn't paid");

  let kept: number, refund: number, platformFee: number, merchantSpend = 0;
  if (order.kind === "STORE") {
    const s = settleStore({ actualSpendCents: order.actualSpendCents ?? 0, runnerFeeCents: order.runnerFeeCents, quotedPlatformFeeCents: order.platformFeeCents, authorizedCents: holding.authorizedCents });
    kept = s.captureCents;
    refund = s.releaseCents;
    platformFee = s.platformFeeCents;
    merchantSpend = s.merchantSpendCents;
  } else {
    kept = holding.authorizedCents;
    refund = 0;
    platformFee = order.platformFeeCents;
  }

  const backType = await returnMoney(holding, kept, refund, `${orderId}-settle`);
  if (order.card && order.card.status === "ACTIVE") {
    await cardIssuer().cancel(order.card.providerRef);
    await db.virtualCard.update({ where: { id: order.card.id }, data: { status: "CANCELLED" } });
  }

  await db.holding.update({
    where: { id: holding.id },
    data: {
      status: "SETTLED", capturedCents: kept, releasedCents: refund, runnerPayoutCents: order.runnerFeeCents, platformFeeCents: platformFee, merchantSpendCents: merchantSpend,
      ledger: {
        create: [
          ...(merchantSpend ? [{ type: "MERCHANT_SPEND", amountCents: merchantSpend, memo: `Paid to ${order.trip.destination} with the trip's virtual card (this order's share of the receipt)` }] : []),
          { type: "RUNNER_EARNING", amountCents: order.runnerFeeCents, memo: `Runner fee → ${order.trip.runner.name} (earnings, 24-hour review)` },
          { type: "PLATFORM_FEE", amountCents: platformFee, memo: "Piggyback fee" },
          ...(refund ? [{ type: backType, amountCents: refund, memo: backType === "RELEASE" ? "Unused part of the hold released (never charged)" : "Unused amount refunded to customer" }] : []),
        ],
      },
    },
  });
  await creditEarning(order.trip.runnerId, orderId, order.runnerFeeCents, `${order.trip.destination} run for ${order.requester.name}`);
  await db.order.update({ where: { id: orderId }, data: { status: "COMPLETED", completedAt: new Date(), platformFeeCents: platformFee } });
  await event(orderId, null, "SETTLED", `Customer paid ${formatCents(kept)}${refund ? ` (${formatCents(refund)} refunded)` : ""}; runner earned ${formatCents(order.runnerFeeCents)}`);
  await notify(order.requesterId, "Delivered — rate your runner", refund ? `Final total ${formatCents(kept)}. ${backType === "RELEASE" ? `The other ${formatCents(refund)} of the hold was released.` : `${formatCents(refund)} is on its way back to you.`}` : `Final total ${formatCents(kept)}.`, `/orders/${orderId}`);
  await notify(order.trip.runnerId, `You earned ${formatCents(order.runnerFeeCents)}`, "It'll be available after the 24-hour review. Rate your customer!", `/wallet`);

  await updateTripCard(order.tripId);
  const open = await db.order.count({ where: { tripId: order.tripId, status: { notIn: [...CLOSED, "COMPLETED"] } } });
  if (open === 0 && order.trip.status === "IN_PROGRESS") await db.trip.update({ where: { id: order.tripId }, data: { status: "COMPLETED" } });
}

/**
 * Ends an order that won't be delivered: refunds whatever was charged and not yet refunded or
 * spent at the store, cancels the card, and frees the trip slot (and the request, if any).
 */
async function closeOrder(order: LoadedOrder, status: string, actorId: string | null, detail: string) {
  const h = order.holding;
  if (h && CHARGED.includes(h.status)) {
    // Money already spent at the store for this order: its receipt share (trip card) or its own card.
    const spent = order.actualSpendCents ?? order.card?.spentCents ?? 0;
    const amount = Math.max(0, h.authorizedCents - h.releasedCents - spent);
    const backType = await returnMoney(h, Math.min(spent, h.authorizedCents), amount, `${order.id}-close`);
    await db.holding.update({
      where: { id: h.id },
      data: { status: "REFUNDED", capturedCents: backType === "RELEASE" ? Math.min(spent, h.authorizedCents) : h.capturedCents, releasedCents: h.releasedCents + amount, ledger: { create: { type: backType, amountCents: amount, memo: detail } } },
    });
  } else if (h && h.status === "REQUIRES_ACTION") {
    await db.holding.update({ where: { id: h.id }, data: { status: "FAILED" } });
  }
  if (order.card && order.card.status === "ACTIVE") {
    await cardIssuer().cancel(order.card.providerRef);
    await db.virtualCard.update({ where: { id: order.card.id }, data: { status: "CANCELLED" } });
  }
  await db.order.update({ where: { id: order.id }, data: { status, shoppingResult: status === "NOT_FOUND" ? "NOT_FOUND" : order.shoppingResult } });
  if (order.tripId && order.kind === "STORE") await updateTripCard(order.tripId, order.spendingCapCents);
  await event(order.id, actorId, status, detail);
  if (order.trip?.status === "FULL") await db.trip.update({ where: { id: order.trip.id }, data: { status: "OPEN" } });
  if (order.openRequest && ["DRAFT", "OPEN", "ACCEPTED"].includes(order.openRequest.status)) {
    await db.openRequest.update({ where: { id: order.openRequest.id }, data: { status: "CANCELLED" } });
  }
}

/** Customer cancels before the trip leaves (or before a runner accepts their request): full refund. */
export async function cancelOrder(userId: string, orderId: string, isAdmin = false) {
  const order = await loadOrder(orderId);
  if (["COMPLETED", ...CLOSED].includes(order.status)) throw new OrderError("This order is already closed");
  if (!isAdmin) {
    assertRequester(order, userId);
    assertStatus(order, "AWAITING_PAYMENT", "PAID");
    if (order.trip && order.trip.status === "IN_PROGRESS") throw new OrderError("Your runner already left — report a problem instead");
    if (order.trip?.arrivedAt) throw new OrderError("Your runner is at the store, so the order is locked");
  }
  await closeOrder(order, "CANCELLED", userId, isAdmin ? "Cancelled by admin — full refund" : order.status === "PAID" ? "Cancelled by customer — full refund" : "Cancelled by customer");
  if (!isAdmin && order.status === "PAID" && order.trip) await notify(order.trip.runnerId, "Order cancelled", `${order.requester.name} cancelled before the trip left`, `/trips/${order.trip.id}`);
  if (!isAdmin && order.status === "PAID") await checkCancellations(userId);
}

/** Customer cancels their own posted request (only before a runner accepts). */
export async function cancelRequest(userId: string, requestId: string) {
  const req = await db.openRequest.findUnique({ where: { id: requestId }, include: { order: true } });
  if (!req || req.creatorId !== userId) throw new OrderError("Request not found");
  if (!["DRAFT", "OPEN"].includes(req.status)) throw new OrderError("A runner already accepted this request — cancel from the order instead");
  if (req.order && !["COMPLETED", ...CLOSED].includes(req.order.status)) {
    const wasPaid = req.status === "OPEN";
    await closeOrder(await loadOrder(req.order.id), "CANCELLED", userId, wasPaid ? "Request cancelled — full refund" : "Request cancelled");
    if (wasPaid) {
      await event(req.order.id, userId, "REQUEST_CANCELLED");
      await checkCancellations(userId);
    }
  } else {
    await db.openRequest.update({ where: { id: requestId }, data: { status: "CANCELLED" } });
  }
}

/** Runner backs out of a trip. Paid orders from requests go back on the board; others are refunded. */
export async function runnerCancelTrip(userId: string, tripId: string, isAdmin = false) {
  const trip = await db.trip.findUnique({ where: { id: tripId }, include: { orders: true } });
  if (!trip || (!isAdmin && trip.runnerId !== userId)) throw new OrderError("Trip not found");
  if (!isAdmin && trip.status === "IN_PROGRESS") throw new OrderError("You already left — finish or report a problem on each order");
  for (const o of trip.orders.filter((o) => !["COMPLETED", ...CLOSED].includes(o.status))) {
    const order = await loadOrder(o.id);
    if (order.openRequest && order.status === "PAID" && !isAdmin) {
      // Back to the board: still paid, waiting for another runner.
      if (order.card) {
        if (order.card.status === "ACTIVE") await cardIssuer().cancel(order.card.providerRef);
        await db.virtualCard.delete({ where: { id: order.card.id } });
      }
      await db.trip.update({ where: { id: tripId }, data: { fromRequestId: null } });
      await db.order.update({ where: { id: o.id }, data: { tripId: null } });
      await db.openRequest.update({ where: { id: order.openRequest.id }, data: { status: "OPEN" } });
      await event(o.id, userId, "RUNNER_CANCELLED", "Runner backed out — your paid request is back on the board");
      await notify(o.requesterId, "Your runner backed out", "Your request is back on the board for another runner. Cancel any time for a full refund.", `/orders/${o.id}`);
    } else {
      await closeOrder(order, "CANCELLED", userId, isAdmin ? "Trip cancelled by admin — full refund" : "Runner cancelled the trip — full refund");
      await notify(o.requesterId, "Trip cancelled", `The ${trip.destination} trip was cancelled. You were refunded in full.`, `/orders/${o.id}`);
    }
  }
  await db.trip.update({ where: { id: tripId }, data: { status: "CANCELLED" } });
}

/**
 * Admin dispute resolution. Before delivery: cancel + full refund. After: refund `amountCents`
 * (capped at what's left) and, if the runner was at fault, take back up to that much of their
 * earnings (reversal entry; earnings in review are on hold while the dispute is open).
 */
export async function adminRefund(adminId: string, orderId: string, amountCents: number, reason: string, opts: { reverseRunner?: boolean } = {}) {
  const order = await loadOrder(orderId);
  const h = order.holding;
  if (!h || !["CHARGED", "PROCESSING", "SETTLED"].includes(h.status)) throw new OrderError("Nothing to refund on this order");
  if (h.status !== "SETTLED") return cancelOrder(adminId, orderId, true);
  const left = h.authorizedCents - h.releasedCents;
  const amount = Math.min(amountCents, left);
  if (amount <= 0) throw new OrderError("This order was already fully refunded");
  await payments().refund(h.providerRef, amount, `refund-${orderId}-admin-${h.releasedCents}`);
  await db.holding.update({
    where: { id: h.id },
    data: { releasedCents: h.releasedCents + amount, status: amount === left ? "REFUNDED" : "SETTLED", ledger: { create: { type: "REFUND", amountCents: amount, memo: `Admin refund: ${reason}` } } },
  });
  if (opts.reverseRunner && order.trip) await reverseOrderEarnings(orderId, reason, amount);
  await db.order.update({ where: { id: orderId }, data: { status: "REFUNDED" } });
  await event(orderId, adminId, "REFUNDED", `${formatCents(amount)} — ${reason}${opts.reverseRunner ? " (taken back from runner earnings)" : ""}`);
  await notify(order.requesterId, "Refund issued", `${formatCents(amount)} refunded: ${reason}`, `/orders/${orderId}`);
}

/** Member reports a problem on an order: opens a dispute and freezes the runner's pending earnings. */
export async function openDispute(userId: string, orderId: string, reason: string) {
  const order = await loadOrder(orderId);
  if (order.requesterId !== userId && order.trip?.runnerId !== userId) throw new OrderError("Only people in this order can report a problem");
  const open = await db.dispute.findFirst({ where: { orderId, status: "OPEN" } });
  if (open) throw new OrderError("There's already an open report on this order — an admin is looking at it");
  await db.dispute.create({ data: { orderId, openedById: userId, reason: reason || "No reason given" } });
  await event(orderId, userId, "DISPUTE_OPENED", reason);
  const held = await holdOrderEarnings(orderId, "Problem reported — under review");
  if (held && order.trip) await notify(order.trip.runnerId, "Earnings on hold", "A problem was reported on an order you ran. Your earnings for it are on hold while an admin reviews.", `/orders/${orderId}`);
}

/** Webhook: the customer's bank reversed the payment (chargeback). */
export async function recordChargeback(providerRef: string, disputeRef: string, amountCents: number, reason: string) {
  const holding = await db.holding.findFirst({ where: { providerRef }, include: { order: true } });
  if (!holding) return;
  if (await db.chargeback.findUnique({ where: { providerRef: disputeRef } })) return;
  await db.chargeback.create({ data: { orderId: holding.orderId, userId: holding.order.requesterId, providerRef: disputeRef, amountCents, reason } });
  await db.ledgerEntry.create({ data: { holdingId: holding.id, type: "CHARGEBACK", amountCents, memo: `Bank dispute: ${reason}` } });
  await holdOrderEarnings(holding.orderId, "Chargeback — under review");
  await flag(holding.order.requesterId, "CHARGEBACK", `${formatCents(amountCents)} chargeback on order ${holding.orderId}: ${reason}`);
  await event(holding.orderId, null, "CHARGEBACK", `${formatCents(amountCents)} — ${reason}`);
}

// ───────────────────────── ratings ─────────────────────────

export async function rate(userId: string, orderId: string, stars: number, comment?: string) {
  const order = withTrip(await loadOrder(orderId));
  assertStatus(order, "COMPLETED");
  if (stars < 1 || stars > 5) throw new OrderError("Pick 1–5 stars");
  let toId: string;
  if (order.requesterId === userId) toId = order.trip.runnerId;
  else if (order.trip.runnerId === userId) toId = order.requesterId;
  else throw new OrderError("Only people in this transaction can rate it");
  await db.rating.upsert({
    where: { orderId_fromId: { orderId, fromId: userId } },
    create: { orderId, fromId: userId, toId, stars, comment: comment || null },
    update: { stars, comment: comment || null },
  });
}

// ───────────────────────── open requests ─────────────────────────

/** A runner accepts a PAID request: creates their one-slot trip, attaches the order, issues the card. */
export async function acceptOpenRequest(userId: string, communityId: string, requestId: string, departureAt: Date) {
  const req = await db.openRequest.findUnique({ where: { id: requestId }, include: { order: true } });
  if (!req || !(await canSee(userId, communityId, req))) throw new OrderError("Request not found");
  if (await isBlockedBetween(userId, req.creatorId)) throw new OrderError("Request not found");
  if (req.creatorId === userId) throw new OrderError("You can't accept your own request");
  if (req.status !== "OPEN" || !req.order || req.order.status !== "PAID") throw new OrderError("Someone already accepted this request");
  await guard(() => assertCanTransact(userId));
  await guard(() => assertRunLimit(userId));
  const orderId = req.order.id;
  const runnerFeeCents = req.order.runnerFeeCents;
  const trip = await db.$transaction(async (tx) => {
    const claimed = await tx.openRequest.updateMany({ where: { id: requestId, status: "OPEN" }, data: { status: "ACCEPTED" } });
    if (claimed.count !== 1) throw new OrderError("Someone already accepted this request");
    const t = await tx.trip.create({
      data: {
        communityId, runnerId: userId, kind: req.kind, destination: req.destination, departureAt, maxSlots: 1, status: "FULL",
        runnerFeeCents, note: `For request: ${req.title}`, fromRequestId: req.id,
        groupId: req.groupId, // a group request stays inside the group
      },
    });
    await tx.order.update({ where: { id: orderId }, data: { tripId: t.id } });
    return t;
  });
  const order = withTrip(await loadOrder(orderId));
  await event(orderId, userId, "ACCEPTED", `${order.trip.runner.name} accepted — leaving ${departureAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`);
  await notify(req.creatorId, "Your request was accepted", `${order.trip.runner.name} is going to ${req.destination} for you. You're all paid — just watch for updates.`, `/orders/${orderId}`);
  return trip;
}

/** Job: paid requests nobody accepted in time are refunded; abandoned unpaid drafts are closed. */
export async function expireRequests(now = new Date()) {
  const due = await db.openRequest.findMany({ where: { status: "OPEN", neededBy: { lt: now } }, include: { order: true } });
  for (const r of due) {
    if (r.order) {
      await closeOrder(await loadOrder(r.order.id), "CANCELLED", null, "No runner in time — full refund");
      await notify(r.creatorId, "Request expired", `Nobody could get "${r.title}" in time. You were refunded in full.`, `/orders/${r.order.id}`);
    }
    await db.openRequest.update({ where: { id: r.id }, data: { status: "EXPIRED" } });
  }
  const drafts = await db.openRequest.findMany({ where: { status: "DRAFT", createdAt: { lt: new Date(now.getTime() - 24 * 3600_000) } }, include: { order: true } });
  for (const d of drafts) {
    if (d.order && d.order.status === "AWAITING_PAYMENT") await closeOrder(await loadOrder(d.order.id), "CANCELLED", null, "Request was never paid");
    await db.openRequest.update({ where: { id: d.id }, data: { status: "CANCELLED" } });
  }
  return { expired: due.length, abandonedDrafts: drafts.length };
}
