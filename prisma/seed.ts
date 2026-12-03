/**
 * Demo data. Every demo account uses the password in DEMO_PASSWORD below.
 *   admin@piggyback.test   — platform admin
 *   jordan@olivet.edu      — runner with a Target trip leaving soon
 *   ava@olivet.edu         — requester (has history + ratings)
 *   sam@olivet.edu, riley@olivet.edu, maya@purdue.edu
 *   casey@gmail.com        — Browser account (email verified, no payment account yet)
 *
 * Everyone except Casey has a simulated payment account connected (Verified Member).
 * Refuses to run on a database that already has users — never point this at production.
 */
import { randomBytes } from "node:crypto";
import { db } from "../src/lib/db";
import { hashPassword } from "../src/lib/password";

export const DEMO_PASSWORD = "piggyback123";
const mins = (m: number) => new Date(Date.now() + m * 60_000);

async function main() {
  if ((await db.user.count()) > 0) {
    console.log("Database already has users — skipping seed (it only fills an empty database).");
    return;
  }
  const hash = await hashPassword(DEMO_PASSWORD);
  const general = (names: string[]) => ({ create: ["General", ...names].map((name) => ({ name })) });

  const olivet = await db.community.create({
    data: {
      name: "Olivet Nazarene University", slug: "olivet", kind: "UNIVERSITY", emailDomain: "olivet.edu", city: "Bourbonnais, IL",
      subgroups: general(["Chapman Hall", "UP100", "UP200", "Hills Hall", "Off Campus"]),
    },
    include: { subgroups: true },
  });
  const purdue = await db.community.create({
    data: {
      name: "Purdue University", slug: "purdue", kind: "UNIVERSITY", emailDomain: "purdue.edu", city: "West Lafayette, IN",
      subgroups: general(["Cary Quad", "Earhart Hall", "Hillenbrand Hall", "Off Campus"]),
    },
    include: { subgroups: true },
  });
  await db.community.create({
    data: { name: "Maple Grove Apartments", slug: "maple-grove", kind: "APARTMENT", city: "Kankakee, IL", subgroups: general(["Building A", "Building B", "Building C"]) },
  });
  await db.community.create({
    data: { name: "Lincoln Estates HOA", slug: "lincoln-estates", kind: "HOA", city: "Bradley, IL", subgroups: general(["North Loop", "South Loop"]) },
  });
  // ZIP-code areas, like the 41k imported in production (slug zip-XXXXX, one "General" subgroup).
  for (const [zip, place] of [["60914", "Bourbonnais, IL"], ["60901", "Kankakee, IL"], ["60601", "Chicago, IL"], ["60602", "Chicago, IL"], ["47906", "West Lafayette, IN"], ["46201", "Indianapolis, IN"]]) {
    await db.community.create({ data: { name: `${place} ${zip}`, slug: `zip-${zip}`, kind: "NEIGHBORHOOD", city: place, zipCode: zip, subgroups: general([]) } });
  }
  const sg = (c: typeof olivet, n: string) => c.subgroups.find((s) => s.name === n)!.id;

  let n = 0;
  const mk = (name: string, email: string, communityId: string | null, subgroupId: string | null, role = "MEMBER", connected = true) =>
    db.user.create({
      data: {
        name, email, role, passwordHash: hash, emailVerified: true, emailVerifiedAt: new Date(), createdAt: mins(-60 * 24 * 30),
        // Simulated Stripe IDs only — no card or bank numbers are ever stored.
        ...(connected ? {
          stripeCustomerId: `cus_sim_seed${++n}`, paymentMethodId: `pm_sim_seed${n}`, paymentMethodType: "CARD", paymentMethodLabel: "Visa debit •••• 4242",
          stripeAccountId: `acct_sim_seed${n}`, payoutsEnabled: true, payoutLabel: "Test Bank •••• 6789", instantPayoutsEnabled: true, paymentConnectedAt: new Date(),
        } : {}),
        ...(communityId && subgroupId ? { membership: { create: { communityId, subgroupId } } } : {}),
      },
    });

  const admin = await mk("Piggyback Admin", "admin@piggyback.test", olivet.id, sg(olivet, "Off Campus"), "ADMIN");
  const jordan = await mk("Jordan Lee", "jordan@olivet.edu", olivet.id, sg(olivet, "Chapman Hall"));
  const ava = await mk("Ava Martinez", "ava@olivet.edu", olivet.id, sg(olivet, "UP100"));
  const sam = await mk("Sam Patel", "sam@olivet.edu", olivet.id, sg(olivet, "Hills Hall"));
  const riley = await mk("Riley Chen", "riley@olivet.edu", olivet.id, sg(olivet, "UP200"));
  await mk("Maya Brooks", "maya@purdue.edu", purdue.id, sg(purdue, "Cary Quad"));
  const zip = await db.community.findUniqueOrThrow({ where: { slug: "zip-60914" }, include: { subgroups: true } });
  const casey = await mk("Casey Nguyen", "casey@gmail.com", zip.id, zip.subgroups[0].id, "MEMBER", false);
  void admin;

  // ── live trips
  await db.trip.create({ data: { communityId: olivet.id, runnerId: jordan.id, kind: "STORE", destination: "Target", departureAt: mins(45), maxSlots: 3, runnerFeeCents: 400, note: "Grabbing groceries, back by 8" } });
  await db.trip.create({ data: { communityId: olivet.id, runnerId: sam.id, kind: "RESTAURANT", destination: "Chick-fil-A", departureAt: mins(20), maxSlots: 4, runnerFeeCents: 400, note: "Order ahead under your name" } });
  await db.trip.create({ data: { communityId: olivet.id, runnerId: riley.id, kind: "STORE", destination: "Costco", departureAt: mins(60 * 20), maxSlots: 2, runnerFeeCents: 400, note: "Saturday morning run — bulk stuff welcome" } });
  await db.trip.create({ data: { communityId: olivet.id, runnerId: riley.id, kind: "STORE", destination: "Walgreens", departureAt: mins(90), maxSlots: 2, runnerFeeCents: 400 } });
  await db.trip.create({ data: { communityId: olivet.id, runnerId: jordan.id, kind: "RESTAURANT", destination: "Chipotle", departureAt: mins(150), maxSlots: 3, runnerFeeCents: 400 } });

  // ── member groups: a public club Ava can join from the list, and Ava's private roommates group
  const code = () => randomBytes(9).toString("base64url");
  await db.group.create({
    data: {
      communityId: olivet.id, name: "Olivet Runners Club", description: "Regulars who do Target and Costco runs most weekends.", visibility: "PUBLIC",
      ownerId: jordan.id, inviteCode: code(),
      members: { create: [{ userId: jordan.id, role: "OWNER" }, { userId: sam.id }] },
    },
  });
  const roommates = await db.group.create({
    data: {
      communityId: olivet.id, name: "UP Roommates", description: "Just us in the UP apartments.", visibility: "PRIVATE",
      ownerId: ava.id, inviteCode: code(),
      members: { create: [{ userId: ava.id, role: "OWNER" }, { userId: riley.id }] },
    },
  });
  await db.trip.create({ data: { communityId: olivet.id, groupId: roommates.id, runnerId: riley.id, kind: "STORE", destination: "Aldi", departureAt: mins(75), maxSlots: 2, runnerFeeCents: 400, note: "Roommates only — grabbing snacks for movie night" } });
  // ── open requests: the customer pays first, so every live request has a PAID order + holding.
  let seq = 0;
  const paidRequest = async (r: { creatorId: string; kind: "STORE" | "RESTAURANT"; title: string; destination: string; hours: number; note?: string; groupId?: string; estCents: number }) => {
    const req = await db.openRequest.create({
      data: { communityId: olivet.id, groupId: r.groupId ?? null, creatorId: r.creatorId, kind: r.kind, title: r.title, destination: r.destination, neededBy: mins(r.hours * 60), itemCount: 1, note: r.note ?? null, status: "OPEN" },
    });
    const prepaid = r.kind === "RESTAURANT";
    const cap = prepaid ? 0 : Math.round(r.estCents * 1.25);
    const platform = prepaid ? 100 : Math.max(100, Math.round(cap * 0.1));
    const total = cap + 400 + platform;
    const order = await db.order.create({
      data: {
        openRequestId: req.id, requesterId: r.creatorId, kind: r.kind, status: "PAID", itemCount: 1, notes: r.note ?? null, productName: r.title.replace(/^Need (an? )?/, ""),
        merchandiseEstCents: prepaid ? 0 : r.estCents, spendingCapCents: cap, analysisSource: "heuristic", analysisConfidence: "medium",
        runnerFeeCents: 400, platformFeeCents: platform, authorizedTotalCents: total,
        events: { create: [{ type: "REQUEST_POSTED", actorId: r.creatorId }, { type: "PAID", actorId: r.creatorId, detail: `$${(total / 100).toFixed(2)} paid — Piggyback holds it until delivery` }] },
      },
    });
    await db.holding.create({
      data: { orderId: order.id, provider: "simulated", providerRef: `pi_sim_seed_req${++seq}`, status: "CHARGED", authorizedCents: total, ledger: { create: [{ type: "CHARGE", amountCents: total, memo: "Paid by customer (simulated)" }] } },
    });
  };
  await paidRequest({ creatorId: ava.id, groupId: roommates.id, kind: "STORE", title: "Need paper towels", destination: "Target", hours: 4, estCents: 899 });
  await paidRequest({ creatorId: sam.id, kind: "STORE", title: "Need Advil", destination: "Walgreens", hours: 3, note: "Liqui-gels if they have them", estCents: 1099 });
  await paidRequest({ creatorId: riley.id, kind: "STORE", title: "Need Tide Pods", destination: "Target", hours: 5, estCents: 1697 });
  await paidRequest({ creatorId: ava.id, kind: "RESTAURANT", title: "Need a Chipotle bowl", destination: "Chipotle", hours: 1, note: "Already ordered and paid in the Chipotle app", estCents: 0 });

  // ── history: a completed Walmart trip with a settled order + ratings
  const past = await db.trip.create({ data: { communityId: olivet.id, runnerId: jordan.id, kind: "STORE", destination: "Walmart", departureAt: mins(-60 * 26), maxSlots: 2, runnerFeeCents: 400, status: "COMPLETED" } });
  const order = await db.order.create({
    data: {
      tripId: past.id, requesterId: ava.id, kind: "STORE", status: "COMPLETED", itemCount: 1,
      productName: "Tide PODS Original Laundry Detergent, 42 Count", expectedLowCents: 1497, expectedHighCents: 1897,
      merchandiseEstCents: 1697, spendingCapCents: 2300, analysisConfidence: "high", analysisSource: "claude",
      analysisJson: JSON.stringify({ reasoning: "Walmart lists the 42ct at $14.97–$18.97 depending on promotions." }),
      runnerFeeCents: 400, platformFeeCents: 285, authorizedTotalCents: 2985, actualSpendCents: 1697, completedAt: mins(-60 * 25),
      events: { create: [
        { type: "JOINED", actorId: ava.id, createdAt: mins(-60 * 27) },
        { type: "PAID", actorId: ava.id, detail: "$29.85 paid — Piggyback holds it until delivery", createdAt: mins(-60 * 27) },
        { type: "FOUND", actorId: jordan.id, createdAt: mins(-60 * 26) },
        { type: "RETURNING", actorId: jordan.id, detail: "Back and ready", createdAt: mins(-60 * 25 - 10) },
        { type: "DELIVERED", actorId: jordan.id, detail: "QR handoff confirmed", createdAt: mins(-60 * 25) },
        { type: "SETTLED", detail: "Kept $25.67, refunded $4.18; runner earned $4.00", createdAt: mins(-60 * 25) },
      ] },
    },
  });
  await db.holding.create({
    data: {
      orderId: order.id, provider: "simulated", providerRef: "pi_sim_seed", status: "SETTLED", authorizedCents: 2985, capturedCents: 2567,
      releasedCents: 418, runnerPayoutCents: 400, platformFeeCents: 285, merchantSpendCents: 1697,
      ledger: { create: [
        { type: "CHARGE", amountCents: 2985, memo: "Paid by customer (simulated)" },
        { type: "MERCHANT_SPEND", amountCents: 1697, memo: "Paid to Walmart with the order's virtual card" },
        { type: "RUNNER_EARNING", amountCents: 400, memo: "Runner fee → Jordan Lee (earnings, 24-hour review)" },
        { type: "PLATFORM_FEE", amountCents: 285, memo: "Piggyback fee" },
        { type: "REFUND", amountCents: 418, memo: "Unused amount refunded to customer" },
      ] },
    },
  });
  await db.virtualCard.create({
    data: { orderId: order.id, provider: "simulated", providerRef: "ic_sim_seed", last4: "4242", merchantName: "Walmart", merchantCategories: "grocery_stores_supermarkets,discount_stores", limitCents: 2300, spentCents: 1697, expiresAt: mins(-60 * 22), status: "CANCELLED",
      authorizations: { create: [{ merchantName: "WALMART SUPERCENTER #1123", amountCents: 1697, approved: true }] } },
  });
  // Jordan's earnings: this one cleared the 24-hour review; a newer one is still in review.
  await db.walletEntry.create({ data: { userId: jordan.id, type: "EARNING", amountCents: 400, orderId: order.id, memo: "Walmart run for Ava Martinez", availableAt: mins(-60), createdAt: mins(-60 * 25) } });
  await db.walletEntry.create({ data: { userId: jordan.id, type: "EARNING", amountCents: 1250, memo: "Costco run (3 orders)", availableAt: mins(60 * 20), createdAt: mins(-60 * 4) } });
  await db.rating.create({ data: { orderId: order.id, fromId: ava.id, toId: jordan.id, stars: 5, comment: "Super fast, texted me a photo of the shelf." } });
  await db.rating.create({ data: { orderId: order.id, fromId: jordan.id, toId: ava.id, stars: 5, comment: "Easy handoff." } });
  await db.notification.create({ data: { userId: ava.id, title: "Welcome to Piggyback", body: "Hop on a trip that's already happening — or post your own.", href: "/" } });
  await db.notification.create({ data: { userId: casey.id, title: "Connect a payment account", body: "You can browse now. Connect a payment account to order, run errands and get paid.", href: "/wallet/connect" } });

  console.log(`Seeded. Demo password for every account: ${DEMO_PASSWORD}`);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
