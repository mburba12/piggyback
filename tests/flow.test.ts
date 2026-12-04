import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import * as svc from "@/lib/orders/service";
import { parseHandoffPayload } from "@/lib/qr";
import { connected } from "./helpers";
import { allocateTax, arriveAtStore, orderLocation, recordLocation, submitReceipt } from "@/lib/trips/tracking";

// 1x1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const shot = () => new File([PNG], "shot.png", { type: "image/png" });

let communityId: string, runner: string, requester: string, other: string;

beforeAll(async () => {
  const c = await db.community.create({ data: { name: "Test U", slug: `t-${Date.now()}`, subgroups: { create: [{ name: "Hall A" }] } }, include: { subgroups: true } });
  communityId = c.id;
  const mk = (n: string) => db.user.create({ data: { name: n, email: `${n}-${Date.now()}@t.edu`, passwordHash: "x", ...connected(), membership: { create: { communityId, subgroupId: c.subgroups[0].id } } } });
  runner = (await mk("runner")).id;
  requester = (await mk("requester")).id;
  other = (await mk("other")).id;
});

const soon = () => new Date(Date.now() + 30 * 60_000);

describe("store trip — full flow", () => {
  it("join → pay (holding + card) → shop → card spend → back and ready → QR → settle → rate", async () => {
    const trip = await db.trip.create({ data: { communityId, runnerId: runner, kind: "STORE", destination: "Target", departureAt: soon(), maxSlots: 2, runnerFeeCents: 550 } });

    await expect(svc.joinStoreTrip({ userId: runner, communityId, tripId: trip.id, screenshot: shot(), itemCount: 1 })).rejects.toThrow(/own trip/);

    const order = await svc.joinStoreTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), notes: "Tide Pods 42ct $17.99", itemCount: 1 });
    expect(order.status).toBe("AWAITING_PAYMENT");
    expect(order.analysisSource).toBe("heuristic");
    expect(order.runnerFeeCents).toBe(550);
    expect(order.spendingCapCents).toBeGreaterThanOrEqual(1799);

    await svc.payOrder(requester, order.id);
    expect(await db.virtualCard.count({ where: { tripId: trip.id } })).toBe(0); // issued when the runner leaves
    expect((await db.holding.findUniqueOrThrow({ where: { orderId: order.id } })).status).toBe("CHARGED");

    expect((await db.holding.findUniqueOrThrow({ where: { orderId: order.id } })).captureMethod).toBe("MANUAL");
    await svc.startTrip(runner, trip.id);
    const card = await db.virtualCard.findUniqueOrThrow({ where: { tripId: trip.id } });
    expect(card.merchantName).toBe("Target");
    expect(card.limitCents).toBe(order.spendingCapCents);
    await recordLocation(runner, trip.id, { lat: 41.15, lng: -87.88 });
    await expect(recordLocation(requester, trip.id, { lat: 41.15, lng: -87.88 })).rejects.toThrow(/runner/);
    const loc = await orderLocation(requester, order.id);
    expect(loc.active && loc.latest?.lat).toBe(41.15);
    await expect(orderLocation(other, order.id)).rejects.toThrow();
    await arriveAtStore(runner, trip.id, { lat: 41.151, lng: -87.881 });
    await expect(svc.cancelOrder(requester, order.id)).rejects.toThrow();
    await svc.markFound(runner, order.id);

    // wrong merchant and over-cap are declined; correct swipe approved
    expect((await svc.simulateCardPurchase(runner, trip.id, "WALMART #1", 500)).approved).toBe(false);
    expect((await svc.simulateCardPurchase(runner, trip.id, "TARGET T-2201", order.spendingCapCents + 1)).approved).toBe(false);
    await expect(svc.simulateCardPurchase(requester, trip.id, "TARGET T-2201", 100)).rejects.toThrow();
    expect((await svc.simulateCardPurchase(runner, trip.id, "TARGET T-2201", 1943)).approved).toBe(true);

    await expect(svc.markReturning(runner, order.id, 10)).rejects.toThrow(/receipt/);
    await expect(submitReceipt(runner, trip.id, { photo: null })).rejects.toThrow(/total/);
    const rec = await submitReceipt(runner, trip.id, { photo: null, totalCents: 1943, taxCents: 143, lat: 41.151, lng: -87.881 });
    expect(rec.receipt.status).toBe("SUBMITTED");
    expect(rec.spend[order.id]).toBe(1943);
    await svc.markReturning(runner, order.id, 10);
    await expect(svc.issueHandoffCode(runner, order.id)).rejects.toThrow(/requester/);
    const code = await svc.issueHandoffCode(requester, order.id);
    expect(parseHandoffPayload(code.payload)).toHaveProperty("orderId", order.id);
    await expect(svc.confirmHandoff(other, { payload: code.payload })).rejects.toThrow(/runner/);
    await svc.confirmHandoff(runner, { payload: code.payload });
    await expect(svc.confirmHandoff(runner, { payload: code.payload })).rejects.toThrow(/already used/);

    const done = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: { holding: true } });
    expect(done.status).toBe("COMPLETED");
    expect((await db.virtualCard.findUniqueOrThrow({ where: { tripId: trip.id } })).status).toBe("CANCELLED");
    expect(done.holding!.status).toBe("SETTLED");
    expect(done.holding!.capturedCents).toBe(1943 + 550 + done.platformFeeCents);
    expect(done.holding!.capturedCents + done.holding!.releasedCents).toBe(done.holding!.authorizedCents);
    expect(done.holding!.runnerPayoutCents).toBe(550);
    expect(await db.ledgerEntry.count({ where: { holdingId: done.holding!.id, type: "RELEASE" } })).toBe(done.holding!.releasedCents ? 1 : 0);

    await svc.rate(requester, order.id, 5, "Great");
    await svc.rate(runner, order.id, 4);
    await expect(svc.rate(other, order.id, 5)).rejects.toThrow();
    expect(await db.rating.count({ where: { orderId: order.id } })).toBe(2);
    expect((await db.trip.findUniqueOrThrow({ where: { id: trip.id } })).status).toBe("COMPLETED");
  });

  it("alternative rejected releases the hold; not-found releases the hold", async () => {
    const trip = await db.trip.create({ data: { communityId, runnerId: runner, kind: "STORE", destination: "Walgreens", departureAt: soon(), maxSlots: 3, runnerFeeCents: 550 } });
    const a = await svc.joinStoreTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), notes: "Advil $9.99", itemCount: 1 });
    const b = await svc.joinStoreTrip({ userId: other, communityId, tripId: trip.id, screenshot: shot(), notes: "Vitamins $12.00", itemCount: 2 });
    await svc.payOrder(requester, a.id);
    await svc.payOrder(other, b.id);
    await svc.startTrip(runner, trip.id);
    const card = await db.virtualCard.findUniqueOrThrow({ where: { tripId: trip.id } });
    expect(card.limitCents).toBe(a.spendingCapCents + b.spendingCapCents); // one card for both orders

    await expect(svc.proposeAlternative(runner, a.id, "Generic ibuprofen", 99999)).rejects.toThrow(/cap/);
    await svc.proposeAlternative(runner, a.id, "Generic ibuprofen", 599);
    await svc.respondToAlternative(requester, a.id, false);
    const ra = await db.order.findUniqueOrThrow({ where: { id: a.id }, include: { holding: true } });
    expect(ra.status).toBe("CANCELLED");
    expect(ra.holding!.status).toBe("REFUNDED");
    const after = await db.virtualCard.findUniqueOrThrow({ where: { tripId: trip.id } });
    expect(after.status).toBe("ACTIVE");
    expect(after.limitCents).toBe(b.spendingCapCents); // limit lowered when an order drops out

    await svc.markNotFound(runner, b.id);
    const rb = await db.order.findUniqueOrThrow({ where: { id: b.id }, include: { holding: true } });
    expect(rb.status).toBe("NOT_FOUND");
    expect(rb.holding!.status).toBe("REFUNDED");
    expect((await db.virtualCard.findUniqueOrThrow({ where: { tripId: trip.id } })).status).toBe("CANCELLED"); // nobody left
  });

  it("one trip card, one tap, receipt split across two customers", async () => {
    await db.user.update({ where: { id: runner }, data: { trustOverride: "TRUSTED" } });
    const trip = await db.trip.create({ data: { communityId, runnerId: runner, kind: "STORE", destination: "Target", departureAt: soon(), maxSlots: 3, runnerFeeCents: 550 } });
    const a = await svc.joinStoreTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), notes: "Socks $10.00", itemCount: 1 });
    const b = await svc.joinStoreTrip({ userId: other, communityId, tripId: trip.id, screenshot: shot(), notes: "Lamp $30.00", itemCount: 1 });
    await svc.payOrder(requester, a.id);
    await svc.payOrder(other, b.id);
    await svc.startTrip(runner, trip.id);
    await svc.markFound(runner, a.id);
    await svc.markFound(runner, b.id);
    expect((await svc.simulateCardPurchase(runner, trip.id, "TARGET 1", 4320)).approved).toBe(true);
    const r = await submitReceipt(runner, trip.id, { photo: null, totalCents: 4320, taxCents: 320 });
    expect(r.spend[a.id] + r.spend[b.id]).toBe(4320);
    expect(r.spend[b.id]).toBeGreaterThan(r.spend[a.id]);
    await svc.markReturning(runner, a.id, 5);
    await svc.markReturning(runner, b.id, 5);
    for (const [who, o] of [[requester, a], [other, b]] as const) {
      const code = await svc.issueHandoffCode(who, o.id);
      await svc.confirmHandoff(runner, { payload: code.payload });
    }
    const done = await db.order.findMany({ where: { tripId: trip.id }, include: { holding: true } });
    expect(done.every((o) => o.status === "COMPLETED")).toBe(true);
    expect(done.reduce((s, o) => s + o.holding!.merchantSpendCents, 0)).toBe(4320);
  });

  it("enforces slot capacity", async () => {
    const trip = await db.trip.create({ data: { communityId, runnerId: runner, kind: "STORE", destination: "Aldi", departureAt: soon(), maxSlots: 1, runnerFeeCents: 550 } });
    await svc.joinStoreTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), itemCount: 1 });
    await expect(svc.joinStoreTrip({ userId: other, communityId, tripId: trip.id, screenshot: shot(), itemCount: 1 })).rejects.toThrow(/full/);
  });
});

describe("restaurant trip — full flow", () => {
  it("never holds food money; only runner + platform fee", async () => {
    const trip = await db.trip.create({ data: { communityId, runnerId: runner, kind: "RESTAURANT", destination: "Chick-fil-A", departureAt: soon(), maxSlots: 3, runnerFeeCents: 550 } });
    await expect(svc.joinRestaurantTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), orderNumber: "4821", pickupName: "Ava", largeMeal: false, prepaidConfirmed: false })).rejects.toThrow(/already paid/);
    await expect(svc.joinRestaurantTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), largeMeal: false, prepaidConfirmed: true })).rejects.toThrow(/order number/);
    const order = await svc.joinRestaurantTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), orderNumber: "4821", pickupName: "Ava", largeMeal: false, prepaidConfirmed: true });
    expect(JSON.parse(order.analysisJson!).paymentCheck).toBe("SELF_CONFIRMED");
    expect(order.authorizedTotalCents).toBe(800);
    await svc.payOrder(requester, order.id);
    expect(await db.virtualCard.count({ where: { orderId: order.id } })).toBe(0);
    await svc.startTrip(runner, trip.id);
    await svc.markPickedUp(runner, order.id);
    await svc.markReturning(runner, order.id, 5);
    const code = await svc.issueHandoffCode(requester, order.id);
    await svc.confirmHandoff(runner, { orderId: order.id, shortCode: code.shortCode });
    const done = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: { holding: true } });
    expect(done.status).toBe("COMPLETED");
    expect(done.holding!.capturedCents).toBe(800);
    expect(done.holding!.runnerPayoutCents).toBe(500);
    expect(done.holding!.platformFeeCents).toBe(300);
  });

  it("food not paid at pickup: runner pays nothing, requester charged runner fee only, admin report filed", async () => {
    const trip = await db.trip.create({ data: { communityId, runnerId: runner, kind: "RESTAURANT", destination: "Chipotle", departureAt: soon(), maxSlots: 3, runnerFeeCents: 550 } });
    const order = await svc.joinRestaurantTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), orderNumber: "77", pickupName: "Ava", largeMeal: false, prepaidConfirmed: true });
    await svc.payOrder(requester, order.id);
    await svc.startTrip(runner, trip.id);
    await expect(svc.reportFoodNotPaid(requester, order.id)).rejects.toThrow(/runner/);
    await svc.reportFoodNotPaid(runner, order.id);
    const done = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: { holding: { include: { ledger: true } } } });
    expect(done.status).toBe("CANCELLED");
    expect(done.holding!.capturedCents).toBe(500);
    expect(done.holding!.runnerPayoutCents).toBe(500);
    expect(done.holding!.platformFeeCents).toBe(0);
    expect(done.holding!.releasedCents).toBe(300);
    expect(done.holding!.ledger.some((l) => l.type === "MERCHANT_SPEND")).toBe(false);
    expect(await db.report.count({ where: { orderId: order.id, subjectId: requester } })).toBe(1);
    await expect(svc.markPickedUp(runner, order.id)).rejects.toThrow();
  });
});

describe("open requests", () => {
  it("a request is paid before runners can accept it; accepting attaches the paid order to a one-slot trip", async () => {
    const draft = await svc.createRequest({
      userId: requester, communityId, groupId: null, kind: "STORE", title: "Need Tide Pods", destination: "Target", withinHours: 2,
      note: "$16.49", screenshot: shot(), itemCount: 1, largeMeal: false, prepaidConfirmed: false,
    });
    expect(draft.status).toBe("AWAITING_PAYMENT");
    const reqId = draft.openRequestId!;
    expect((await db.openRequest.findUniqueOrThrow({ where: { id: reqId } })).status).toBe("DRAFT");
    await expect(svc.acceptOpenRequest(runner, communityId, reqId, soon())).rejects.toThrow();

    await svc.payOrder(requester, draft.id);
    await svc.payOrder(requester, draft.id); // a double tap never charges twice
    expect(await db.holding.count({ where: { orderId: draft.id } })).toBe(1);
    expect((await db.openRequest.findUniqueOrThrow({ where: { id: reqId } })).status).toBe("OPEN");
    expect((await db.order.findUniqueOrThrow({ where: { id: draft.id } })).status).toBe("PAID");

    await expect(svc.acceptOpenRequest(requester, communityId, reqId, soon())).rejects.toThrow(/own/);
    // this runner already has 3 open trips from the tests above (the new-account limit); an admin can mark them trusted
    await db.user.update({ where: { id: runner }, data: { trustOverride: "TRUSTED" } });
    const trip = await svc.acceptOpenRequest(runner, communityId, reqId, soon());
    expect(trip.maxSlots).toBe(1);
    await expect(svc.acceptOpenRequest(other, communityId, reqId, soon())).rejects.toThrow(/already accepted/);
    const order = await db.order.findUniqueOrThrow({ where: { id: draft.id } });
    expect(order.tripId).toBe(trip.id);
    await svc.startTrip(runner, trip.id);
    expect((await db.virtualCard.findUniqueOrThrow({ where: { tripId: trip.id } })).merchantName).toBe("Target");
  });
});

describe("tax allocation", () => {
  it("splits tax by share and adds up exactly", () => {
    const a = allocateTax(100, [{ id: "a", cents: 1000 }, { id: "b", cents: 1000 }, { id: "c", cents: 1000 }]);
    expect(a.a + a.b + a.c).toBe(100);
    expect(allocateTax(80, [{ id: "a", cents: 3000 }, { id: "b", cents: 1000 }])).toEqual({ a: 60, b: 20 });
  });
});

describe("order rules in the order flow", () => {
  it("rejects more than 5 items, restricted items, and membership stores", async () => {
    const trip = await db.trip.create({ data: { communityId, runnerId: runner, kind: "STORE", destination: "Target", departureAt: soon(), maxSlots: 3, runnerFeeCents: 550 } });
    await expect(svc.joinStoreTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), itemCount: 6 })).rejects.toThrow(/5 items/);
    await expect(svc.joinStoreTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), notes: "White Claw 12 pack", itemCount: 1 })).rejects.toThrow(/restricted/);
    await expect(
      svc.createRequest({ userId: requester, communityId, groupId: null, kind: "STORE", title: "Paper towels", destination: "Costco", withinHours: 3, screenshot: shot(), itemCount: 1, largeMeal: false, prepaidConfirmed: false }),
    ).rejects.toThrow(/membership/);
  });
});
