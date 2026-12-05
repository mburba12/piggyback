/**
 * Security audit log (append-only). Records logins, password/email changes, payout setup,
 * withdrawals and every admin action, with IP and device.
 */
import { headers } from "next/headers";
import { db } from "./db";

export type AuditAction =
  | "SIGNUP"
  | "AI_CALL"
  | "DRIVER_BIRTHDATE"
  | "TERMS_ACCEPTED"
  | "DRIVER_AGREEMENT_ACCEPTED"
  | "EMAIL_VERIFIED"
  | "LOGIN"
  | "LOGIN_FAILED"
  | "LOCKED_OUT"
  | "LOGOUT"
  | "PASSWORD_CHANGED"
  | "PASSWORD_RESET"
  | "EMAIL_CHANGED"
  | "SIGNED_OUT_EVERYWHERE"
  | "PAYMENT_METHOD_SETUP"
  | "PAYOUT_SETUP"
  | "WITHDRAWAL"
  | "WITHDRAWAL_FAILED"
  | "USER_BLOCKED"
  | "USER_UNBLOCKED"
  | "MEMBERSHIP_CHANGED"
  | `ADMIN_${string}`;

export async function requestMeta(): Promise<{ ip: string | null; userAgent: string | null }> {
  try {
    const h = await headers();
    const ip = h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || null;
    return { ip, userAgent: h.get("user-agent")?.slice(0, 300) ?? null };
  } catch {
    return { ip: null, userAgent: null }; // background job / test: no request
  }
}

export async function audit(action: AuditAction, p: { userId?: string | null; actorId?: string | null; detail?: string } = {}) {
  const meta = await requestMeta();
  await db.auditLog.create({
    data: { action, userId: p.userId ?? null, actorId: p.actorId ?? p.userId ?? null, detail: p.detail?.slice(0, 1000) ?? null, ...meta },
  });
}
