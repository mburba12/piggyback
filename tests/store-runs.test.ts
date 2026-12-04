import { afterEach, describe, expect, it } from "vitest";
import { resetStoreRunsCache, storeRunsOpen } from "../src/lib/cards/readiness";

describe("store runs gate", () => {
  afterEach(() => { delete process.env.STORE_RUNS; resetStoreRunsCache(); });
  it("respects the STORE_RUNS override", async () => {
    process.env.STORE_RUNS = "closed";
    expect(await storeRunsOpen()).toBe(false);
    process.env.STORE_RUNS = "open";
    expect(await storeRunsOpen()).toBe(true);
  });
  it("is open with the card simulator (no Stripe key)", async () => {
    const key = process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_SECRET_KEY;
    expect(await storeRunsOpen()).toBe(true);
    if (key) process.env.STRIPE_SECRET_KEY = key;
  });
});
