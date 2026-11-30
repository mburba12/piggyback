import { describe, expect, it } from "vitest";
import { checkFoodPayment } from "@/lib/ai/analyzer";

const claude = (paymentStatus: "PAID" | "PAY_AT_PICKUP" | "UNCLEAR", paymentEvidence: string | null = null) =>
  ({ paymentStatus, paymentEvidence, source: "claude" as const });

describe("restaurant orders must be prepaid", () => {
  it("requires the requester to confirm they prepaid", () => {
    expect(() => checkFoodPayment(claude("PAID"), false, "Chipotle")).toThrow(/already paid/);
  });
  it("accepts a confirmation that shows payment", () => {
    expect(checkFoodPayment(claude("PAID", "Paid with Visa •••• 4242"), true, "Chipotle")).toBe("VERIFIED");
  });
  it("rejects pay-at-pickup orders and quotes what it saw", () => {
    expect(() => checkFoodPayment(claude("PAY_AT_PICKUP", "Pay at restaurant"), true, "Chipotle")).toThrow(/isn't paid yet.*Pay at restaurant/);
  });
  it("rejects confirmations with no visible payment", () => {
    expect(() => checkFoodPayment(claude("UNCLEAR"), true, "Chipotle")).toThrow(/couldn't see that this order is paid/);
  });
  it("offline (no screenshot reading) relies on the requester's confirmation", () => {
    expect(checkFoodPayment({ paymentStatus: "UNCLEAR", paymentEvidence: null, source: "heuristic" }, true, "Chipotle")).toBe("SELF_CONFIRMED");
  });
});
