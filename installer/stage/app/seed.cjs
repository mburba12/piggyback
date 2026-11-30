"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// prisma/seed.ts
var seed_exports = {};
__export(seed_exports, {
  DEMO_PASSWORD: () => DEMO_PASSWORD
});
module.exports = __toCommonJS(seed_exports);
var import_node_crypto = require("node:crypto");
var import_bcryptjs = __toESM(require("bcryptjs"));

// src/lib/db.ts
var import_client = require("@prisma/client");
var import_adapter_better_sqlite3 = require("@prisma/adapter-better-sqlite3");
var import_node_path = __toESM(require("node:path"));
function resolveSqliteUrl() {
  const url = process.env.DATABASE_URL ?? "file:./dev.db";
  const file = url.replace(/^file:/, "");
  return import_node_path.default.isAbsolute(file) ? file : import_node_path.default.join(process.cwd(), "prisma", file);
}
function create() {
  const adapter = new import_adapter_better_sqlite3.PrismaBetterSQLite3({ url: resolveSqliteUrl() });
  return new import_client.PrismaClient({ adapter });
}
var g = globalThis;
var db = g.__prisma ?? create();
if (process.env.NODE_ENV !== "production") g.__prisma = db;

// prisma/seed.ts
var DEMO_PASSWORD = "piggyback123";
var mins = (m) => new Date(Date.now() + m * 6e4);
async function main() {
  const hash = await import_bcryptjs.default.hash(DEMO_PASSWORD, 10);
  const olivet = await db.community.create({
    data: {
      name: "Olivet Nazarene University",
      slug: "olivet",
      kind: "UNIVERSITY",
      emailDomain: "olivet.edu",
      city: "Bourbonnais, IL",
      subgroups: { create: ["Chapman Hall", "UP100", "UP200", "Hills Hall", "Off Campus"].map((name) => ({ name })) }
    },
    include: { subgroups: true }
  });
  const purdue = await db.community.create({
    data: {
      name: "Purdue University",
      slug: "purdue",
      kind: "UNIVERSITY",
      emailDomain: "purdue.edu",
      city: "West Lafayette, IN",
      subgroups: { create: ["Cary Quad", "Earhart Hall", "Hillenbrand Hall", "Off Campus"].map((name) => ({ name })) }
    },
    include: { subgroups: true }
  });
  await db.community.create({
    data: { name: "Maple Grove Apartments", slug: "maple-grove", kind: "APARTMENT", city: "Kankakee, IL", subgroups: { create: ["Building A", "Building B", "Building C"].map((name) => ({ name })) } }
  });
  await db.community.create({
    data: { name: "Lincoln Estates HOA", slug: "lincoln-estates", kind: "HOA", city: "Bradley, IL", subgroups: { create: ["North Loop", "South Loop"].map((name) => ({ name })) } }
  });
  const sg = (c, n) => c.subgroups.find((s) => s.name === n).id;
  const mk = (name, email, communityId, subgroupId, role = "MEMBER") => db.user.create({
    data: {
      name,
      email,
      role,
      passwordHash: hash,
      emailVerified: email.endsWith(".edu") || role === "ADMIN",
      ...communityId && subgroupId ? { membership: { create: { communityId, subgroupId } } } : {}
    }
  });
  const admin = await mk("Piggyback Admin", "admin@piggyback.test", olivet.id, sg(olivet, "Off Campus"), "ADMIN");
  const jordan = await mk("Jordan Lee", "jordan@olivet.edu", olivet.id, sg(olivet, "Chapman Hall"));
  const ava = await mk("Ava Martinez", "ava@olivet.edu", olivet.id, sg(olivet, "UP100"));
  const sam = await mk("Sam Patel", "sam@olivet.edu", olivet.id, sg(olivet, "Hills Hall"));
  const riley = await mk("Riley Chen", "riley@olivet.edu", olivet.id, sg(olivet, "UP200"));
  await mk("Maya Brooks", "maya@purdue.edu", purdue.id, purdue.subgroups[0].id);
  void admin;
  await db.trip.create({ data: { communityId: olivet.id, runnerId: jordan.id, kind: "STORE", destination: "Target", departureAt: mins(45), maxSlots: 3, runnerFeeCents: 400, note: "Grabbing groceries, back by 8" } });
  await db.trip.create({ data: { communityId: olivet.id, runnerId: sam.id, kind: "RESTAURANT", destination: "Chick-fil-A", departureAt: mins(20), maxSlots: 4, runnerFeeCents: 400, note: "Order ahead under your name" } });
  await db.trip.create({ data: { communityId: olivet.id, runnerId: riley.id, kind: "STORE", destination: "Costco", departureAt: mins(60 * 20), maxSlots: 2, runnerFeeCents: 400, note: "Saturday morning run \u2014 bulk stuff welcome" } });
  await db.trip.create({ data: { communityId: olivet.id, runnerId: riley.id, kind: "STORE", destination: "Walgreens", departureAt: mins(90), maxSlots: 2, runnerFeeCents: 400 } });
  await db.trip.create({ data: { communityId: olivet.id, runnerId: jordan.id, kind: "RESTAURANT", destination: "Chipotle", departureAt: mins(150), maxSlots: 3, runnerFeeCents: 400 } });
  const code = () => (0, import_node_crypto.randomBytes)(9).toString("base64url");
  await db.group.create({
    data: {
      communityId: olivet.id,
      name: "Olivet Runners Club",
      description: "Regulars who do Target and Costco runs most weekends.",
      visibility: "PUBLIC",
      ownerId: jordan.id,
      inviteCode: code(),
      members: { create: [{ userId: jordan.id, role: "OWNER" }, { userId: sam.id }] }
    }
  });
  const roommates = await db.group.create({
    data: {
      communityId: olivet.id,
      name: "UP Roommates",
      description: "Just us in the UP apartments.",
      visibility: "PRIVATE",
      ownerId: ava.id,
      inviteCode: code(),
      members: { create: [{ userId: ava.id, role: "OWNER" }, { userId: riley.id }] }
    }
  });
  await db.trip.create({ data: { communityId: olivet.id, groupId: roommates.id, runnerId: riley.id, kind: "STORE", destination: "Aldi", departureAt: mins(75), maxSlots: 2, runnerFeeCents: 400, note: "Roommates only \u2014 grabbing snacks for movie night" } });
  await db.openRequest.create({ data: { communityId: olivet.id, groupId: roommates.id, creatorId: ava.id, kind: "STORE", title: "Need paper towels", destination: "Target", neededBy: mins(240), itemCount: 1 } });
  await db.openRequest.create({ data: { communityId: olivet.id, creatorId: sam.id, kind: "STORE", title: "Need Advil", destination: "Walgreens", neededBy: mins(180), itemCount: 1, note: "Liqui-gels if they have them" } });
  await db.openRequest.create({ data: { communityId: olivet.id, creatorId: riley.id, kind: "STORE", title: "Need Tide Pods", destination: "Target", neededBy: mins(300), itemCount: 1 } });
  await db.openRequest.create({ data: { communityId: olivet.id, creatorId: jordan.id, kind: "RESTAURANT", title: "Need a Chipotle bowl", destination: "Chipotle", neededBy: mins(60), note: "I'll order on the app" } });
  const past = await db.trip.create({ data: { communityId: olivet.id, runnerId: jordan.id, kind: "STORE", destination: "Walmart", departureAt: mins(-60 * 26), maxSlots: 2, runnerFeeCents: 400, status: "COMPLETED" } });
  const order = await db.order.create({
    data: {
      tripId: past.id,
      requesterId: ava.id,
      kind: "STORE",
      status: "COMPLETED",
      itemCount: 1,
      productName: "Tide PODS Original Laundry Detergent, 42 Count",
      expectedLowCents: 1497,
      expectedHighCents: 1897,
      merchandiseEstCents: 1697,
      spendingCapCents: 2300,
      analysisConfidence: "high",
      analysisSource: "claude",
      analysisJson: JSON.stringify({ reasoning: "Walmart lists the 42ct at $14.97\u2013$18.97 depending on promotions." }),
      runnerFeeCents: 400,
      platformFeeCents: 285,
      authorizedTotalCents: 2985,
      actualSpendCents: 1697,
      completedAt: mins(-60 * 25),
      events: { create: [
        { type: "JOINED", actorId: ava.id, createdAt: mins(-60 * 27) },
        { type: "PAID", actorId: ava.id, detail: "$29.85 placed in holding", createdAt: mins(-60 * 27) },
        { type: "FOUND", actorId: jordan.id, createdAt: mins(-60 * 26) },
        { type: "RETURNING", actorId: jordan.id, detail: "Back and ready", createdAt: mins(-60 * 25 - 10) },
        { type: "DELIVERED", actorId: jordan.id, detail: "QR handoff confirmed", createdAt: mins(-60 * 25) },
        { type: "SETTLED", detail: "Charged $25.67, released $4.18; runner earned $4.00", createdAt: mins(-60 * 25) }
      ] }
    }
  });
  await db.holding.create({
    data: {
      orderId: order.id,
      provider: "simulated",
      providerRef: "pi_sim_seed",
      status: "SETTLED",
      authorizedCents: 2985,
      capturedCents: 2567,
      releasedCents: 418,
      runnerPayoutCents: 400,
      platformFeeCents: 285,
      merchantSpendCents: 1697,
      ledger: { create: [
        { type: "AUTHORIZE", amountCents: 2985, memo: "Placed in holding" },
        { type: "CAPTURE", amountCents: 2567, memo: "Captured from requester" },
        { type: "MERCHANT_SPEND", amountCents: 1697, memo: "Paid to Walmart via virtual card" },
        { type: "RUNNER_PAYOUT", amountCents: 400, memo: "Runner fee \u2192 Jordan Lee" },
        { type: "PLATFORM_FEE", amountCents: 285, memo: "Piggyback fee" },
        { type: "RELEASE", amountCents: 418, memo: "Unused authorization released" }
      ] }
    }
  });
  await db.virtualCard.create({
    data: {
      orderId: order.id,
      provider: "simulated",
      providerRef: "ic_sim_seed",
      last4: "4242",
      merchantName: "Walmart",
      merchantCategories: "grocery_stores_supermarkets,discount_stores",
      limitCents: 2300,
      spentCents: 1697,
      expiresAt: mins(-60 * 22),
      status: "CANCELLED",
      authorizations: { create: [{ merchantName: "WALMART SUPERCENTER #1123", amountCents: 1697, approved: true }] }
    }
  });
  await db.rating.create({ data: { orderId: order.id, fromId: ava.id, toId: jordan.id, stars: 5, comment: "Super fast, texted me a photo of the shelf." } });
  await db.rating.create({ data: { orderId: order.id, fromId: jordan.id, toId: ava.id, stars: 5, comment: "Easy handoff." } });
  await db.notification.create({ data: { userId: ava.id, title: "Welcome to Piggyback", body: "Hop on a trip that's already happening \u2014 or post your own.", href: "/" } });
  console.log(`Seeded. Demo password for every account: ${DEMO_PASSWORD}`);
}
main().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  DEMO_PASSWORD
});
