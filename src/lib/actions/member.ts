"use server";

import { storeRunsOpen, STORE_RUNS_CLOSED_MESSAGE } from "@/lib/cards/readiness";
import { driverAgreementAccepted } from "@/lib/legal/consent";
import { storeProblem } from "@/lib/rules";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "../db";
import { currentUser, requireMember } from "../auth";
import { assertCanTransact, assertRunLimit, driverAgeProblem, UNDER_18_MESSAGE } from "../account";
import { audit } from "../audit";
import * as svc from "../orders/service";
import { quoteRestaurant, storeRunnerFeeCents } from "../pricing";
import { assertCanPostTo } from "../groups";
import { arriveAtStore, submitReceipt } from "../trips/tracking";

export type FormState = { error?: string; ok?: string } | undefined;

function fail(err: unknown): FormState {
  if (err instanceof svc.OrderError || err instanceof z.ZodError || err instanceof Error) {
    if (err instanceof z.ZodError) return { error: err.issues[0]?.message ?? "Invalid input" };
    if ((err as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw err;
    return { error: err.message };
  }
  return { error: "Something went wrong" };
}

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
/** Only same-site paths ("/join/abc"), never "//evil.com" or full URLs. */
const safeNext = (v: string) => (/^\/(?!\/)[\w\-/?=&.]*$/.test(v) ? v : "");

// Sign-up, sign-in and security actions live in ./account.ts.

export async function joinCommunityAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await currentUser();
  if (!user) redirect("/login");
  const subgroup = await db.subgroup.findUnique({ where: { id: str(fd, "subgroupId") }, include: { community: true } });
  if (!subgroup || !subgroup.community.active) return { error: "Pick your community and area" };
  await db.membership.upsert({
    where: { userId: user.id },
    create: { userId: user.id, communityId: subgroup.communityId, subgroupId: subgroup.id },
    update: { communityId: subgroup.communityId, subgroupId: subgroup.id },
  });
  await audit("MEMBERSHIP_CHANGED", { userId: user.id, detail: `${subgroup.community.name} — ${subgroup.name}` });
  redirect(safeNext(str(fd, "next")) || "/");
}

// ───────── trips & requests ─────────

/** Drivers must be 18+: asks for a date of birth first, or refuses if under 18. */
async function checkDriverAge(me: { id: string; birthDate: Date | null }, next: string): Promise<FormState | null> {
  const problem = driverAgeProblem(me);
  if (problem === "NEEDS_BIRTHDATE") redirect(`/drive?next=${encodeURIComponent(next)}`);
  if (problem === "UNDER_18") return { error: UNDER_18_MESSAGE };
  if (!(await driverAgreementAccepted(me.id))) redirect(`/drive?next=${encodeURIComponent(next)}`);
  return null;
}

export async function createTripAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireMember();
  const ageIssue = await checkDriverAge(me, "/post?type=trip");
  if (ageIssue) return ageIssue;
  try {
    const kind = str(fd, "kind") === "RESTAURANT" ? "RESTAURANT" : "STORE";
    const destination = str(fd, "destinationOther") || str(fd, "destination");
    const departureAt = new Date(str(fd, "departureAt"));
    const maxSlots = Number(str(fd, "maxSlots"));
    if (!destination) return { error: "Where are you going?" };
    if (kind === "STORE" && !(await storeRunsOpen())) return { error: STORE_RUNS_CLOSED_MESSAGE };
    const storeIssue = storeProblem(destination);
    if (storeIssue) return { error: storeIssue };
    if (Number.isNaN(departureAt.getTime()) || departureAt < new Date(Date.now() - 5 * 60_000)) return { error: "Pick a departure time in the future" };
    if (!(maxSlots >= 1 && maxSlots <= 10)) return { error: "Slots must be 1–10" };
    await assertCanTransact(me.id);
    await assertRunLimit(me.id);
    const group = await assertCanPostTo(str(fd, "groupId") || null, me.id, me.membership.communityId);
    const trip = await db.trip.create({
      data: {
        communityId: me.membership.communityId,
        runnerId: me.id,
        kind,
        destination,
        departureAt,
        maxSlots,
        note: str(fd, "note") || null,
        groupId: group?.id ?? null,
        runnerFeeCents: kind === "STORE" ? storeRunnerFeeCents(1) : quoteRestaurant(false).runnerFeeCents,
      },
    });
    revalidatePath("/home");
    redirect(`/trips/${trip.id}`);
  } catch (e) {
    return fail(e);
  }
}

export async function cancelTripAction(tripId: string) {
  const me = await requireMember();
  try {
    await svc.runnerCancelTrip(me.id, tripId);
  } catch {
    return;
  }
  revalidatePath("/home");
  redirect("/activity");
}

/** Runner actions on the whole trip: test card tap, receipt. */
export async function tripAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireMember();
  const tripId = str(fd, "tripId");
  const money = (k: string) => (str(fd, k) ? Math.round(Number(str(fd, k)) * 100) : null);
  try {
    switch (str(fd, "op")) {
      case "cardPurchase": {
        const d = await svc.simulateCardPurchase(me.id, tripId, str(fd, "merchant"), money("amount") ?? 0);
        revalidatePath(`/trips/${tripId}`);
        return d.approved ? { ok: "Card approved" } : { error: `Card declined: ${d.reason}` };
      }
      case "receipt": {
        const photo = fd.get("receipt");
        const itemCents: Record<string, number | null> = {};
        for (const [k] of fd.entries()) if (k.startsWith("item_")) itemCents[k.slice(5)] = money(k);
        const r = await submitReceipt(me.id, tripId, { photo: photo instanceof File && photo.size > 0 ? photo : null, totalCents: money("total"), taxCents: money("tax"), itemCents });
        revalidatePath(`/trips/${tripId}`);
        if (r.receipt.status === "FLAGGED") return { ok: `Receipt saved but flagged: ${r.checks.filter((c) => !c.ok).map((c) => c.detail).join("; ")}. An admin will review it.` };
        return { ok: "Receipt saved" };
      }
      default: return { error: "Unknown action" };
    }
  } catch (e) {
    return fail(e);
  }
}

export async function arriveAction(tripId: string, fd: FormData) {
  const me = await requireMember();
  const lat = Number(str(fd, "lat")), lng = Number(str(fd, "lng"));
  await arriveAtStore(me.id, tripId, str(fd, "lat") && str(fd, "lng") ? { lat, lng } : null);
  revalidatePath(`/trips/${tripId}`);
}

export async function startTripAction(tripId: string) {
  const me = await requireMember();
  await svc.startTrip(me.id, tripId);
  revalidatePath(`/trips/${tripId}`);
}

/** Post a request: screenshot/confirmation → estimate → (order page) pay → visible to runners. */
export async function createRequestAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireMember();
  let orderId: string;
  if (str(fd, "kind") !== "RESTAURANT" && !(await storeRunsOpen())) return { error: STORE_RUNS_CLOSED_MESSAGE };
  try {
    const groupId = (await assertCanPostTo(str(fd, "groupId") || null, me.id, me.membership.communityId))?.id ?? null;
    const order = await svc.createRequest({
      userId: me.id,
      communityId: me.membership.communityId,
      groupId,
      kind: str(fd, "kind") === "RESTAURANT" ? "RESTAURANT" : "STORE",
      title: str(fd, "title"),
      destination: str(fd, "destinationOther") || str(fd, "destination"),
      withinHours: Number(str(fd, "withinHours") || "3"),
      note: str(fd, "note"),
      screenshot: fd.get("screenshot") as File | null,
      itemCount: Number(str(fd, "itemCount") || "1"),
      productUrl: str(fd, "productUrl"),
      orderNumber: str(fd, "orderNumber"),
      pickupName: str(fd, "pickupName"),
      largeMeal: fd.get("largeMeal") === "on",
      prepaidConfirmed: fd.get("prepaid") === "on",
    });
    orderId = order.id;
  } catch (e) {
    return fail(e);
  }
  redirect(`/orders/${orderId}`);
}

export async function acceptRequestAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireMember();
  const ageIssue = await checkDriverAge(me, "/requests");
  if (ageIssue) return ageIssue;
  let tripId: string;
  try {
    const minutes = Number(str(fd, "leavingInMinutes") || "30");
    const trip = await svc.acceptOpenRequest(me.id, me.membership.communityId, str(fd, "requestId"), new Date(Date.now() + minutes * 60_000));
    tripId = trip.id;
  } catch (e) {
    return fail(e);
  }
  redirect(`/trips/${tripId}`);
}

export async function cancelRequestAction(requestId: string) {
  const me = await requireMember();
  try {
    await svc.cancelRequest(me.id, requestId);
  } catch {
    /* already accepted or gone */
  }
  revalidatePath("/requests");
}

/** Pay button: charges now; returns a client secret when the card needs 3-D Secure. */
export async function payOrderAction(orderId: string, confirm = false): Promise<{ error?: string; clientSecret?: string; paid?: boolean }> {
  const me = await requireMember();
  try {
    const r = confirm ? await svc.confirmPayment(me.id, orderId) : await svc.payOrder(me.id, orderId);
    revalidatePath(`/orders/${orderId}`);
    return r.status === "paid" ? { paid: true } : { clientSecret: r.clientSecret };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Payment failed" };
  }
}

// ───────── orders ─────────

export async function joinTripAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireMember();
  let orderId: string;
  try {
    const tripId = str(fd, "tripId");
    if (str(fd, "kind") !== "RESTAURANT" && !(await storeRunsOpen())) return { error: STORE_RUNS_CLOSED_MESSAGE };
    const screenshot = fd.get("screenshot") as File | null;
    const order =
      str(fd, "kind") === "RESTAURANT"
        ? await svc.joinRestaurantTrip({
            userId: me.id,
            communityId: me.membership.communityId,
            tripId,
            screenshot,
            orderNumber: str(fd, "orderNumber"),
            pickupName: str(fd, "pickupName"),
            largeMeal: fd.get("largeMeal") === "on",
            prepaidConfirmed: fd.get("prepaid") === "on",
          })
        : await svc.joinStoreTrip({
            userId: me.id,
            communityId: me.membership.communityId,
            tripId,
            screenshot,
            productUrl: str(fd, "productUrl"),
            notes: str(fd, "notes"),
            itemCount: Number(str(fd, "itemCount") || "1"),
          });
    orderId = order.id;
  } catch (e) {
    return fail(e);
  }
  redirect(`/orders/${orderId}`);
}

/** Generic order action dispatcher for the order screen's buttons. */
export async function orderAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireMember();
  const orderId = str(fd, "orderId");
  const op = str(fd, "op");
  try {
    switch (op) {
      case "cancel": await svc.cancelOrder(me.id, orderId); break;
      case "found": await svc.markFound(me.id, orderId); break;
      case "notFound": await svc.markNotFound(me.id, orderId); break;
      case "proposeAlt": await svc.proposeAlternative(me.id, orderId, str(fd, "altText"), Math.round(Number(str(fd, "altPrice")) * 100)); break;
      case "approveAlt": await svc.respondToAlternative(me.id, orderId, true); break;
      case "rejectAlt": await svc.respondToAlternative(me.id, orderId, false); break;
      case "pickedUp": await svc.markPickedUp(me.id, orderId); break;
      case "foodNotPaid": await svc.reportFoodNotPaid(me.id, orderId); break;
      case "returning": await svc.markReturning(me.id, orderId, str(fd, "eta") ? Number(str(fd, "eta")) : null); break;
      case "confirmCode": await svc.confirmHandoff(me.id, { orderId, shortCode: str(fd, "code") }); break;
      case "rate": await svc.rate(me.id, orderId, Number(str(fd, "stars")), str(fd, "comment")); break;
      case "dispute": await svc.openDispute(me.id, orderId, str(fd, "reason")); break;
      default: return { error: "Unknown action" };
    }
  } catch (e) {
    return fail(e);
  }
  revalidatePath(`/orders/${orderId}`);
  return { ok: "Done" };
}

export async function scanAction(payload: string): Promise<{ error?: string; orderId?: string }> {
  const me = await requireMember();
  try {
    const orderId = await svc.confirmHandoff(me.id, { payload });
    revalidatePath(`/orders/${orderId}`);
    return { orderId };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Scan failed" };
  }
}

export async function reportUserAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireMember();
  const subjectId = str(fd, "subjectId");
  if (subjectId === me.id) return { error: "You can't report yourself" };
  await db.report.create({ data: { filerId: me.id, subjectId, orderId: str(fd, "orderId") || null, reason: str(fd, "reason") || "No reason given" } });
  return { ok: "Report sent to the Piggyback team" };
}

export async function markNotificationsReadAction() {
  const me = await requireMember();
  await db.notification.updateMany({ where: { userId: me.id, read: false }, data: { read: true } });
  revalidatePath("/activity");
}
