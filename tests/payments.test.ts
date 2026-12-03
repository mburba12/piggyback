import { beforeAll, describe, expect, it, vi } from "vitest";

// auth.ts / audit.ts read request headers and cookies; tests run outside a request.
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "piggyback.test" }),
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
}));

import { db } from "@/lib/db";
import * as svc from "@/lib/orders/service";
import { accountType } from "@/lib/account";
import { attemptLogin } from "@/lib/auth";
import { block } from "@/lib/blocks";
import { hashPassword, verifyPassword } from "@/lib/password";
import { balances, creditEarning, instantCashOut, instantFeeCents, REVIEW_HOURS, weeklyPayoutFor } from "@/lib/wallet";
import { testCommunity, testMember } from "./helpers";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const shot = () => new File([PNG], "shot.png", { type: "image/png" });
const soon = () => new Date(Date.now() + 30 * 60_000);

let c: Awaited<ReturnType<typeof testCommunity>>;
beforeAll(async () => {
  c = await testCommunity("Pay U");
});

const request = (userId: string, title = "Need gum") =>
  svc.createRequest({ userId, communityId: c.id, groupId: null, kind: "STORE", title, destination: "Target", withinHours: 2, note: "$2.99", screenshot: shot(), itemCount: 1, largeMeal: false, prepaidConfirmed: false });

describe("account types", () => {
  it("a Browser (no payment account) can't order; a Verified Member can", async () => {
    const browser = await testMember(c, "browser", { browser: true });
    const verified = await testMember(c, "verified");
    expect(accountType(browser)).toBe("BROWSER");
    expect(accountType(verified)).toBe("VERIFIED");
    await expect(request(browser.id)).rejects.toThrow(/payment account/);
    const o = await request(verified.id);
    expect(o.status).toBe("AWAITING_PAYMENT");
  });

  it("new accounts are limited to 3 active orders", async () => {
    const u = await testMember(c, "busy");
    for (let i = 0; i < 3; i++) await svc.payOrder(u.id, (await request(u.id, `Need item ${i}`)).id);
    await expect(request(u.id, "Need one more")).rejects.toThrow(/3/);
  });
});

describe("earnings and cash out", () => {
  it("earnings wait 24 hours, then cash out instantly for 1% (min $0.50) or free on Friday", async () => {
    const runner = await testMember(c, "earner");
    const order = await request((await testMember(c, "cust")).id);
    await creditEarning(runner.id, order.id, 400, "Test run");
    await creditEarning(runner.id, order.id, 400, "Test run"); // idempotent
    let b = await balances(runner.id);
    expect(b.pendingCents).toBe(400);
    expect(b.availableCents).toBe(0);
    await expect(instantCashOut(runner.id, 400, "k1")).rejects.toThrow(/available/);

    b = await balances(runner.id, new Date(Date.now() + (REVIEW_HOURS + 1) * 3600_000));
    expect(b.availableCents).toBe(400);
    await db.walletEntry.updateMany({ where: { userId: runner.id }, data: { availableAt: new Date(Date.now() - 1000) } });

    expect(instantFeeCents(400)).toBe(50);
    expect(instantFeeCents(10_000)).toBe(100);
    const p = await instantCashOut(runner.id, 400, "k2");
    const again = await instantCashOut(runner.id, 400, "k2"); // same request key → same payout
    expect(again.id).toBe(p.id);
    expect(p.amountCents).toBe(350);
    expect(p.feeCents).toBe(50);
    expect(p.status).toBe("PAID");
    expect((await balances(runner.id)).availableCents).toBe(0);
    const ledger = await db.walletEntry.findMany({ where: { userId: runner.id }, orderBy: { createdAt: "asc" } });
    expect(ledger.map((e) => e.type)).toEqual(["EARNING", "WITHDRAWAL", "INSTANT_FEE"]);
    expect(await weeklyPayoutFor(runner.id, "test-week")).toBeNull(); // nothing left
  });
});

describe("safety", () => {
  it("blocked users can't take each other's requests", async () => {
    const a = await testMember(c, "blocker");
    const r = await testMember(c, "blocked");
    const o = await request(a.id);
    await svc.payOrder(a.id, o.id);
    await block(a.id, r.id);
    await expect(svc.acceptOpenRequest(r.id, c.id, o.openRequestId!, soon())).rejects.toThrow(/not found/);
  });

  it("passwords use Argon2id; 5 wrong passwords lock the account", async () => {
    const hash = await hashPassword("correct horse battery");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword("correct horse battery", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);

    const u = await testMember(c, "locky");
    await db.user.update({ where: { id: u.id }, data: { passwordHash: hash } });
    for (let i = 0; i < 5; i++) await expect(attemptLogin(u.email, "nope-nope")).rejects.toThrow();
    await expect(attemptLogin(u.email, "correct horse battery")).rejects.toThrow(/locked/);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).lockedUntil).not.toBeNull();
  });
});
