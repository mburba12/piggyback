import { describe, expect, it } from "vitest";
import { decideAuthorization } from "@/lib/cards/issuer";

const card = { status: "ACTIVE", merchantName: "Target", limitCents: 2300, spentCents: 0, expiresAt: new Date(Date.now() + 3600_000) };

describe("virtual card authorization", () => {
  it("approves the right merchant within limit", () => {
    expect(decideAuthorization(card, { merchantName: "TARGET T-1234 BOURBONNAIS", amountCents: 1849 }).approved).toBe(true);
  });
  it("declines a different merchant", () => {
    expect(decideAuthorization(card, { merchantName: "WALMART #55", amountCents: 500 })).toMatchObject({ approved: false });
  });
  it("declines over the cap", () => {
    expect(decideAuthorization(card, { merchantName: "Target", amountCents: 2301 }).approved).toBe(false);
  });
  it("declines after expiry", () => {
    expect(decideAuthorization({ ...card, expiresAt: new Date(Date.now() - 1) }, { merchantName: "Target", amountCents: 100 }).approved).toBe(false);
  });
});
