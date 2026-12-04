import { db } from "@/lib/db";
import { LEGAL_VERSION } from "./company";

/** Detail string stored on the DRIVER_AGREEMENT_ACCEPTED audit entry for the current version. */
export const DRIVER_AGREEMENT_DETAIL = `Driver Agreement v${LEGAL_VERSION}`;

/** Has this member accepted the current Driver Agreement? A new version asks again. */
export async function driverAgreementAccepted(userId: string): Promise<boolean> {
  const hit = await db.auditLog.findFirst({ where: { userId, action: "DRIVER_AGREEMENT_ACCEPTED", detail: DRIVER_AGREEMENT_DETAIL }, select: { id: true } });
  return !!hit;
}
