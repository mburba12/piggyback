import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import * as svc from "@/lib/orders/service";
import { parseHandoffPayload } from "@/lib/qr";

// 1x1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const shot = () => new File([PNG], "shot.png", { type: "image/png" });

let communityId: string, runner: string, requester: string, other: string;

beforeAll(async () => {
  const c = await db.community.create({ data: { name: "Test U", slug: `t-${Date.now()}`, subgroups: { create: [{ name: "Hall A" }] } }, include: { subgroups: true } });
  communityId = c.id;
  const mk = (n: string) => db.user.create({ data: { name: n, email: `${n}-${Date.now()}@t.edu`, passwordHash: "x", membership: { create: { communityId, subgroupId: c.subgroups[0].id } } } });
  runner = (await mk("runner")).id;
  requester = (await mk("requester")).id;
  other = (await mk("other")).id;
});

const soon = () => new Date(Date.now() + 30 * 60_000);

describe("store trip — full flow", () => {
  it("join → pay (holding + card) → shop → card spend → back and ready → QR → settle → rate", async () => {
    const trip = await db.trip.create({ data: { communityId, runnerId: runner, kind: "STORE", destination: "Target", departureAt: soon(), maxSlots: 2, runnerFeeCents: 400 } });

    await expect(svc.joinStoreTrip({ userId: runner, communityId, tripId: trip.id, screenshot: shot(), itemCount: 1 })).rejects.toThrow(/own trip/);

    const order = await svc.joinStoreTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), notes: "Tide Pods 42ct $17.99", itemCount: 1 });
    expect(order.status).toBe("AWAITING_PAYMENT");
    expect(order.analysisSource).toBe("heuristic");
    expect(order.runnerFeeCents).toBe(400);
    expect(order.spendingCapCents).toBeGreaterThanOrEqual(1799);

    await svc.payOrder(requester, order.id);
    const card = await db.virtualCard.findUniqueOrThrow({ where: { orderId: order.id } });
    expect(card.merchantName).toBe("Target");
    expect(card.limitCents).toBe(order.spendingCapCents);
    expect((await db.holding.findUniqueOrThrow({ where: { orderId: order.id } })).status).toBe("AUTHORIZED");

    await svc.startTrip(runner, trip.id);
    await svc.markFound(runner, order.id);

    // wrong merchant and over-cap are declined; correct swipe approved
    expect((await svc.simulateCardPurchase(runner, order.id, "WALMART #1", 500)).approved).toBe(false);
    expect((await svc.simulateCardPurchase(runner, order.id, "TARGET T-2201", order.spendingCapCents + 1)).approved).toBe(false);
    expect((await svc.simulateCardPurchase(runner, order.id, "TARGET T-2201", 1943)).approved).toBe(true);

    await svc.markReturning(runner, order.id, 10);
    await expect(svc.issueHandoffCode(runner, order.id)).rejects.toThrow(/requester/);
    const code = await svc.issueHandoffCode(requester, order.id);
    expect(parseHandoffPayload(code.payload)).toHaveProperty("orderId", order.id);
    await expect(svc.confirmHandoff(other, { payload: code.payload })).rejects.toThrow(/runner/);
    await svc.confirmHandoff(runner, { payload: code.payload });
    await expect(svc.confirmHandoff(runner, { payload: code.payload })).rejects.toThrow(/already used/);

    const done = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: { holding: true, card: true } });
    expect(done.status).toBe("COMPLETED");
    expect(done.card!.status).toBe("CANCELLED");
    expect(done.holding!.status).toBe("SETTLED");
    expect(done.holding!.capturedCents).toBe(1943 + 400 + done.platformFeeCents);
    expect(done.holding!.capturedCents + done.holding!.releasedCents).toBe(done.holding!.authorizedCents);
    expect(done.holding!.runnerPayoutCents).toBe(400);

    await svc.rate(requester, order.id, 5, "Great");
    await svc.rate(runner, order.id, 4);
    await expect(svc.rate(other, order.id, 5)).rejects.toThrow();
    expect(await db.rating.count({ where: { orderId: order.id } })).toBe(2);
    expect((await db.trip.findUniqueOrThrow({ where: { id: trip.id } })).status).toBe("COMPLETED");
  });

  it("alternative rejected releases the hold; not-found releases the hold", async () => {
    const trip = await db.trip.create({ data: { communityId, runnerId: runner, kind: "STORE", destination: "Walgreens", departureAt: soon(), maxSlots: 3, runnerFeeCents: 400 } });
    const a = await svc.joinStoreTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), notes: "Advil $9.99", itemCount: 1 });
    const b = await svc.joinStoreTrip({ userId: other, communityId, tripId: trip.id, screenshot: shot(), notes: "Vitamins $12.00", itemCount: 2 });
    await svc.payOrder(requester, a.id);
    await svc.payOrder(other, b.id);
    await svc.startTrip(runner, trip.id);

    await expect(svc.proposeAlternative(runner, a.id, "Generic ibuprofen", 99999)).rejects.toThrow(/cap/);
    await svc.proposeAlternative(runner, a.id, "Generic ibuprofen", 599);
    await svc.respondToAlternative(requester, a.id, false);
    const ra = await db.order.findUniqueOrThrow({ where: { id: a.id }, include: { holding: true, card: true } });
    expect(ra.status).toBe("CANCELLED");
    expect(ra.holding!.status).toBe("RELEASED");
    expect(ra.card!.status).toBe("CANCELLED");

    await svc.markNotFound(runner, b.id);
    const rb = await db.order.findUniqueOrThrow({ where: { id: b.id }, include: { holding: true } });
    expect(rb.status).toBe("NOT_FOUND");
    expect(rb.holding!.status).toBe("RELEASED");
  });

  it("enforces slot capacity", async () => {
    const trip = await db.trip.create({ data: { communityId, runnerId: runner, kind: "STORE", destination: "Aldi", departureAt: soon(), maxSlots: 1, runnerFeeCents: 400 } });
    await svc.joinStoreTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), itemCount: 1 });
    await expect(svc.joinStoreTrip({ userId: other, communityId, tripId: trip.id, screenshot: shot(), itemCount: 1 })).rejects.toThrow(/full/);
  });
});

describe("restaurant trip — full flow", () => {
  it("never holds food money; only runner + platform fee", async () => {
    const trip = await db.trip.create({ data: { communityId, runnerId: runner, kind: "RESTAURANT", destination: "Chick-fil-A", departureAt: soon(), maxSlots: 3, runnerFeeCents: 400 } });
    await expect(svc.joinRestaurantTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), orderNumber: "4821", pickupName: "Ava", largeMeal: false, prepaidConfirmed: false })).rejects.toThrow(/already paid/);
    await expect(svc.joinRestaurantTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), largeMeal: false, prepaidConfirmed: true })).rejects.toThrow(/order number/);
    const order = await svc.joinRestaurantTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), orderNumber: "4821", pickupName: "Ava", largeMeal: false, prepaidConfirmed: true });
    expect(JSON.parse(order.analysisJson!).paymentCheck).toBe("SELF_CONFIRMED");
    expect(order.authorizedTotalCents).toBe(600);
    await svc.payOrder(requester, order.id);
    expect(await db.virtualCard.count({ where: { orderId: order.id } })).toBe(0);
    await svc.startTrip(runner, trip.id);
    await svc.markPickedUp(runner, order.id);
    await svc.markReturning(runner, order.id, 5);
    const code = await svc.issueHandoffCode(requester, order.id);
    await svc.confirmHandoff(runner, { orderId: order.id, shortCode: code.shortCode });
    const done = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: { holding: true } });
    expect(done.status).toBe("COMPLETED");
    expect(done.holding!.capturedCents).toBe(600);
    expect(done.holding!.runnerPayoutCents).toBe(400);
    expect(done.holding!.platformFeeCents).toBe(200);
  });

  it("food not paid at pickup: runner pays nothing, requester charged runner fee only, admin report filed", async () => {
    const trip = await db.trip.create({ data: { communityId, runnerId: runner, kind: "RESTAURANT", destination: "Chipotle", departureAt: soon(), maxSlots: 3, runnerFeeCents: 400 } });
    const order = await svc.joinRestaurantTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), orderNumber: "77", pickupName: "Ava", largeMeal: false, prepaidConfirmed: true });
    await svc.payOrder(requester, order.id);
    await svc.startTrip(runner, trip.id);
    await expect(svc.reportFoodNotPaid(requester, order.id)).rejects.toThrow(/runner/);
    await svc.reportFoodNotPaid(runner, order.id);
    const done = await db.order.findUniqueOrThrow({ where: { id: order.id }, include: { holding: { include: { ledger: true } } } });
    expect(done.status).toBe("CANCELLED");
    expect(done.holding!.capturedCents).toBe(400);
    expect(done.holding!.runnerPayoutCents).toBe(400);
    expect(done.holding!.platformFeeCents).toBe(0);
    expect(done.holding!.releasedCents).toBe(200);
    expect(done.holding!.ledger.some((l) => l.type === "MERCHANT_SPEND")).toBe(false);
    expect(await db.report.count({ where: { orderId: order.id, subjectId: requester } })).toBe(1);
    await expect(svc.markPickedUp(runner, order.id)).rejects.toThrow();
  });
});

describe("open requests", () => {
  it("accepting creates a one-slot trip reserved for the requester", async () => {
    const req = await db.openRequest.create({ data: { communityId, creatorId: requester, kind: "STORE", title: "Need Tide Pods", destination: "Target", neededBy: new Date(Date.now() + 3600_000) } });
    await expect(svc.acceptOpenRequest(requester, communityId, req.id, soon())).rejects.toThrow(/own/);
    const trip = await svc.acceptOpenRequest(runner, communityId, req.id, soon());
    expect(trip.maxSlots).toBe(1);
    await expect(svc.acceptOpenRequest(other, communityId, req.id, soon())).rejects.toThrow(/already accepted/);
    await expect(svc.joinStoreTrip({ userId: other, communityId, tripId: trip.id, screenshot: shot(), itemCount: 1 })).rejects.toThrow(/reserved/);
    const order = await svc.joinStoreTrip({ userId: requester, communityId, tripId: trip.id, screenshot: shot(), notes: "$16.49", itemCount: 1 });
    expect(order.status).toBe("AWAITING_PAYMENT");
  });
});
