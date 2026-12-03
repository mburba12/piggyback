/**
 * Runner GPS, the "at the store" order lock, and trip receipts.
 *
 * GPS: the runner's open trip page sends a point about every 15 seconds while the trip is active.
 * Customers on that trip see the latest point and the trail on a map. Points are kept for disputes.
 */
import { db } from "../db";
import { notify } from "../notify";
import { OrderError } from "../orders/service";
import { saveUpload } from "../storage";
import { matchLines, readReceipt } from "../ai/receipt";
import { formatCents } from "../pricing";

const ACTIVE_TRIP = ["OPEN", "FULL", "IN_PROGRESS"];
/** Orders whose customer can see the runner on a map. */
const TRACKABLE_ORDER = ["PAID", "SHOPPING", "FOUND", "ALT_PROPOSED", "ALT_APPROVED", "PICKED_UP", "RETURNING"];
const MIN_INTERVAL_MS = 5_000;

export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6_371_000, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function validPoint(p: { lat: number; lng: number }) {
  return Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;
}

async function runnerTrip(userId: string, tripId: string) {
  const trip = await db.trip.findUnique({ where: { id: tripId } });
  if (!trip || trip.runnerId !== userId) throw new OrderError("Only the runner can do that");
  return trip;
}

export async function recordLocation(userId: string, tripId: string, p: { lat: number; lng: number; accuracyM?: number | null; heading?: number | null; speedMps?: number | null }) {
  const trip = await runnerTrip(userId, tripId);
  if (!ACTIVE_TRIP.includes(trip.status)) return { stored: false };
  if (!validPoint(p)) throw new OrderError("Bad location");
  const last = await db.tripLocation.findFirst({ where: { tripId }, orderBy: { recordedAt: "desc" } });
  if (last && Date.now() - last.recordedAt.getTime() < MIN_INTERVAL_MS) return { stored: false };
  await db.tripLocation.create({ data: { tripId, lat: p.lat, lng: p.lng, accuracyM: p.accuracyM ?? null, heading: p.heading ?? null, speedMps: p.speedMps ?? null } });
  return { stored: true };
}

/** What a customer (or admin) may see: the runner's last point and recent trail. */
export async function orderLocation(userId: string, orderId: string, isAdmin = false) {
  const order = await db.order.findUnique({ where: { id: orderId }, include: { trip: true } });
  if (!order || (!isAdmin && order.requesterId !== userId && order.trip?.runnerId !== userId)) throw new OrderError("Not found");
  if (!order.trip || (!isAdmin && !TRACKABLE_ORDER.includes(order.status))) return { active: false as const };
  const pts = await db.tripLocation.findMany({ where: { tripId: order.trip.id, recordedAt: { gt: new Date(Date.now() - 3 * 3600_000) } }, orderBy: { recordedAt: "desc" }, take: 240 });
  if (!pts.length) return { active: true as const, latest: null, trail: [], store: order.trip.storeLat != null ? { lat: order.trip.storeLat, lng: order.trip.storeLng! } : null, arrivedAt: order.trip.arrivedAt };
  return {
    active: true as const,
    latest: { lat: pts[0].lat, lng: pts[0].lng, at: pts[0].recordedAt, accuracyM: pts[0].accuracyM },
    trail: pts.reverse().map((p) => [p.lat, p.lng] as [number, number]),
    store: order.trip.storeLat != null ? { lat: order.trip.storeLat, lng: order.trip.storeLng! } : null,
    arrivedAt: order.trip.arrivedAt,
  };
}

/** Runner confirms they're at the store. GPS is recorded and orders on the trip lock. */
export async function arriveAtStore(userId: string, tripId: string, p: { lat: number; lng: number } | null) {
  const trip = await runnerTrip(userId, tripId);
  if (trip.status !== "IN_PROGRESS") throw new OrderError("Start the trip first");
  if (trip.arrivedAt) return;
  const point = p && validPoint(p) ? p : null;
  await db.trip.update({ where: { id: tripId }, data: { arrivedAt: new Date(), storeLat: point?.lat ?? null, storeLng: point?.lng ?? null } });
  if (point) await db.tripLocation.create({ data: { tripId, lat: point.lat, lng: point.lng } });
  const orders = await db.order.findMany({ where: { tripId, status: { in: TRACKABLE_ORDER } }, orderBy: { createdAt: "asc" } });
  for (const o of orders) {
    await db.orderEvent.create({ data: { orderId: o.id, actorId: userId, type: "ARRIVED", detail: "Runner is at the store. The order is locked: no changes or cancellations." } });
    await notify(o.requesterId, "Your runner is at the store", `Shopping at ${trip.destination} now. Your order is locked.`, `/orders/${o.id}`);
  }
}

export interface ReceiptCheck { name: string; ok: boolean; detail: string }

/**
 * Runner uploads the receipt. Claude Haiku reads it when a key is set; typed amounts are used
 * otherwise (and override what was read). Checks: merchant, time, GPS, amount, items.
 */
export async function submitReceipt(userId: string, tripId: string, input: { photo: File | null; totalCents?: number | null; taxCents?: number | null; lat?: number | null; lng?: number | null }) {
  const trip = await runnerTrip(userId, tripId);
  if (trip.kind !== "STORE") throw new OrderError("Receipts are for store trips");
  const upload = await saveUpload(input.photo);
  const read = upload ? await readReceipt(upload.image) : null;
  const totalCents = input.totalCents ?? read?.totalCents ?? 0;
  if (!totalCents || totalCents <= 0) throw new OrderError("Enter the receipt total (or upload a clear photo)");
  const taxCents = input.taxCents ?? read?.taxCents ?? 0;

  const orders = await db.order.findMany({ where: { tripId, kind: "STORE" }, include: { card: true }, orderBy: { createdAt: "asc" } });
  const cardSpend = orders.reduce((s, o) => s + (o.card?.spentCents ?? 0), 0);
  const lines = read ? matchLines(read.lines, orders) : [];
  const purchasedAt = read?.purchasedAt ? new Date(read.purchasedAt) : null;
  const here = input.lat != null && input.lng != null ? { lat: input.lat, lng: input.lng } : null;
  const store = trip.storeLat != null && trip.storeLng != null ? { lat: trip.storeLat, lng: trip.storeLng } : null;

  const checks: ReceiptCheck[] = [];
  if (read) {
    const want = trip.destination.toLowerCase().split(/\s+/)[0];
    checks.push({ name: "merchant", ok: read.merchant.toLowerCase().includes(want), detail: `Receipt says "${read.merchant}", trip is ${trip.destination}` });
    if (purchasedAt && !Number.isNaN(purchasedAt.getTime())) {
      const ok = purchasedAt.getTime() > trip.departureAt.getTime() - 2 * 3600_000 && purchasedAt.getTime() < Date.now() + 3600_000;
      checks.push({ name: "time", ok, detail: `Printed ${purchasedAt.toISOString()}` });
    }
    const matched = lines.filter((l) => l.orderId).length;
    checks.push({ name: "items", ok: orders.every((o) => lines.some((l) => l.orderId === o.id)), detail: `${matched} of ${lines.length} lines matched to orders` });
  }
  if (here && store) {
    const d = distanceM(here, store);
    checks.push({ name: "gps", ok: d < 800, detail: `${Math.round(d)} m from where the runner checked in` });
  }
  checks.push({ name: "amount", ok: cardSpend === 0 || Math.abs(totalCents - cardSpend) <= Math.max(50, cardSpend * 0.02), detail: `Receipt ${formatCents(totalCents)}, card spend ${formatCents(cardSpend)}` });

  const status = checks.every((c) => c.ok) ? "SUBMITTED" : "FLAGGED";
  const r = await db.receipt.create({
    data: {
      tripId, uploadPath: upload?.name ?? null, merchant: read?.merchant ?? null, purchasedAt: purchasedAt && !Number.isNaN(purchasedAt.getTime()) ? purchasedAt : null,
      subtotalCents: read?.subtotalCents ?? null, taxCents, totalCents, linesJson: lines.length ? JSON.stringify(lines) : null,
      source: read ? "claude" : "manual", lat: here?.lat ?? null, lng: here?.lng ?? null, checksJson: JSON.stringify(checks), status,
    },
  });
  return { receipt: r, checks };
}

/**
 * Split receipt tax across orders by each order's share of the merchandise (largest remainder,
 * so the pieces add up to the exact tax).
 */
export function allocateTax(taxCents: number, spends: { id: string; cents: number }[]) {
  const total = spends.reduce((s, x) => s + x.cents, 0);
  if (!total) return Object.fromEntries(spends.map((x) => [x.id, 0]));
  const raw = spends.map((x) => ({ id: x.id, exact: (taxCents * x.cents) / total }));
  const out = raw.map((x) => ({ id: x.id, c: Math.floor(x.exact), rem: x.exact - Math.floor(x.exact) }));
  let left = taxCents - out.reduce((s, x) => s + x.c, 0);
  for (const x of [...out].sort((a, b) => b.rem - a.rem)) { if (left <= 0) break; x.c += 1; left -= 1; }
  return Object.fromEntries(out.map((x) => [x.id, x.c]));
}
