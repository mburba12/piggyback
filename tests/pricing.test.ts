import { describe, expect, it } from "vitest";
import {
  quoteRestaurant, quoteStore, settleStore, spendingCapCents, storePlatformFeeCents, storeRunnerFeeCents,
} from "@/lib/pricing";

describe("store driver fee", () => {
  it.each([1, 3, 5])("is a flat $5.50 for %i items", (n) => expect(storeRunnerFeeCents(n)).toBe(550));
});

describe("store platform fee", () => {
  it("is $2.50 + 5% of (receipt + $5.50 driver fee)", () => {
    expect(storePlatformFeeCents(4000)).toBe(250 + 228); // 5% of $45.50 = $2.275 → $2.28
    expect(storePlatformFeeCents(0)).toBe(250 + 28); // 5% of $5.50 = $0.275 → $0.28
    expect(storePlatformFeeCents(10_000)).toBe(250 + 528);
  });
});

describe("example: $40 grocery receipt", () => {
  it("buyer pays receipt + $5.50 + $4.78 = $50.28", () => {
    const s = settleStore({ actualSpendCents: 4000, runnerFeeCents: 550, quotedPlatformFeeCents: 0, authorizedCents: 10_000 });
    expect(s.runnerPayoutCents).toBe(550);
    expect(s.platformFeeCents).toBe(478);
    expect(s.captureCents).toBe(5028);
    expect(s.releaseCents).toBe(10_000 - 5028);
  });
});

describe("store quote", () => {
  it("estimates on the estimate and holds enough for a receipt at the cap", () => {
    const q = quoteStore({ merchandiseEstCents: 1800, spendingCapCents: 2200, itemCount: 1 });
    expect(q.runnerFeeCents).toBe(550);
    expect(q.platformFeeCents).toBe(250 + 118); // 5% of $23.50
    expect(q.estimatedTotalCents).toBe(1800 + 550 + 368);
    expect(q.authorizedTotalCents).toBe(2200 + 550 + 250 + 138); // 5% of $27.50
  });
});

describe("spending cap", () => {
  it("adds buffer + tax and rounds up to the dollar", () => {
    expect(spendingCapCents(1900)).toBe(2300);
    expect(spendingCapCents(1500, 2000)).toBe(2400);
  });
});

describe("fast food", () => {
  it("is $8 flat: $5 driver + $3 Piggyback", () => {
    for (const large of [false, true]) {
      const q = quoteRestaurant(large);
      expect(q.runnerFeeCents).toBe(500);
      expect(q.platformFeeCents).toBe(300);
      expect(q.totalCents).toBe(800);
    }
  });
});

describe("settlement", () => {
  it("never captures more than authorized", () => {
    const s = settleStore({ actualSpendCents: 5000, runnerFeeCents: 550, quotedPlatformFeeCents: 0, authorizedCents: 3138 });
    expect(s.captureCents).toBe(3138);
    expect(s.releaseCents).toBe(0);
  });
});
