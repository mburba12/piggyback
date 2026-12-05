import { signingSecret } from "./secrets";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

const secret = () => signingSecret("QR_SECRET", "dev-only-change-me-qr-secret-0123456789");

export function sign(orderId: string, nonce: string, expiresAtMs: number) {
  return createHmac("sha256", secret()).update(`${orderId}.${nonce}.${expiresAtMs}`).digest("base64url");
}

export function newHandoffPayload(orderId: string, ttlMinutes: number) {
  const nonce = randomBytes(12).toString("base64url");
  const expiresAtMs = Date.now() + ttlMinutes * 60_000;
  const shortCode = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const payload = `pb1.${orderId}.${nonce}.${expiresAtMs}.${sign(orderId, nonce, expiresAtMs)}`;
  return { nonce, shortCode, expiresAt: new Date(expiresAtMs), payload };
}

export type ParsedHandoff = { orderId: string; nonce: string; expiresAtMs: number };

/** Verifies signature and expiry. One-time-use is enforced against the DB by the caller. */
export function parseHandoffPayload(payload: string, now = Date.now()): ParsedHandoff | { error: string } {
  const parts = payload.trim().split(".");
  if (parts.length !== 5 || parts[0] !== "pb1") return { error: "Not a Piggyback handoff code" };
  const [, orderId, nonce, exp, sig] = parts;
  const expiresAtMs = Number(exp);
  const expected = Buffer.from(sign(orderId, nonce, expiresAtMs));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { error: "Invalid code signature" };
  if (!Number.isFinite(expiresAtMs) || now > expiresAtMs) return { error: "Code expired — ask the requester to refresh it" };
  return { orderId, nonce, expiresAtMs };
}
