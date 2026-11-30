import { describe, expect, it } from "vitest";
import { newHandoffPayload, parseHandoffPayload } from "@/lib/qr";

describe("QR handoff payload", () => {
  it("round-trips", () => {
    const p = newHandoffPayload("order123", 10);
    const parsed = parseHandoffPayload(p.payload);
    expect(parsed).toMatchObject({ orderId: "order123", nonce: p.nonce });
    expect(p.shortCode).toMatch(/^\d{6}$/);
  });
  it("rejects tampering", () => {
    const p = newHandoffPayload("order123", 10);
    const forged = p.payload.replace("order123", "order999");
    expect(parseHandoffPayload(forged)).toHaveProperty("error");
  });
  it("rejects expired codes", () => {
    const p = newHandoffPayload("order123", 10);
    expect(parseHandoffPayload(p.payload, Date.now() + 11 * 60_000)).toHaveProperty("error");
  });
});
