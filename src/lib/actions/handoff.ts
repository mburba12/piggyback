"use server";
import QRCode from "qrcode";
import { requireMember } from "../auth";
import { issueHandoffCode } from "../orders/service";

export async function handoffCodeAction(orderId: string) {
  const me = await requireMember();
  try {
    const { payload, shortCode, expiresAt } = await issueHandoffCode(me.id, orderId);
    const dataUrl = await QRCode.toDataURL(payload, { margin: 1, width: 520, errorCorrectionLevel: "M" });
    return { dataUrl, shortCode, expiresAt: expiresAt.toISOString() };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not create code" };
  }
}
