import { describe, expect, it } from "vitest";
import {
  quoteRestaurant, quoteStore, settleStore, spendingCapCents, storePlatformFeeCents, storeRunnerFeeCents,
} from "@/lib/pricing";

describe("store runner fee tiers", () => {
  it.each([
    [1, 400], [3, 400], [4, 600], [8, 600], [9, 800], [15, 800], [16, 1000], [20, 1200],
  ])("%i items → %i cents", (n, fee) => expect(storeRunnerFeeCents(n)).toBe(fee));
});

describe("platform fee", () => {
  it("is $2 + 5% of merchandise", () => {
    expect(storePlatformFeeCents(1800)).toBe(290); // spec example rounds to ~$3
    expect(storePlatformFeeCents(0)).toBe(200);
  });
});

describe("spec example: Tide Pods $18 estimate, $4 runner fee", () => {
  it("quotes ~ $25 total", () => {
    const q = quoteStore({ merchandiseEstCents: 1800, spendingCapCents: 2200, itemCount: 1 });
    expect(q.runnerFeeCents).toBe(400);
    expect(q.estimatedTotalCents).toBe(1800 + 400 + 290);
    expect(q.authorizedTotalCents).toBe(2200 + 400 + 290);
  });
});

describe("spending cap", () => {
  it("adds buffer + tax and rounds up to the dollar", () => {
    expect(spendingCapCents(1900)).toBe(2300); // 19 * 1.1 * 1.08 = 22.57 → 23
    expect(spendingCapCents(1500, 2000)).toBe(2400);
  });
});

describe("restaurant", () => {
  it("standard is $4 + $2", () => expect(quoteRestaurant(false).totalCents).toBe(600));
  it("large meal is $7 + $2", () => expect(quoteRestaurant(true).totalCents).toBe(900));
});

describe("settlement", () => {
  it("captures spend + fees and releases the rest", () => {
    const s = settleStore({ actualSpendCents: 1749, runnerFeeCents: 400, quotedPlatformFeeCents: 290, authorizedCents: 2890 });
    expect(s.platformFeeCents).toBe(287);
    expect(s.captureCents).toBe(1749 + 400 + 287);
    expect(s.releaseCents).toBe(2890 - s.captureCents);
  });
  it("never captures more than authorized", () => {
    const s = settleStore({ actualSpendCents: 5000, runnerFeeCents: 400, quotedPlatformFeeCents: 290, authorizedCents: 2890 });
    expect(s.captureCents).toBe(2890);
    expect(s.releaseCents).toBe(0);
  });
});
