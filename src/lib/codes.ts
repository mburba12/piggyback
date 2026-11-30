/**
 * 6-digit one-time codes for email verification, email change and password reset.
 * Only a SHA-256 of the code is stored. Codes expire after 15 minutes and allow 5 tries.
 */
import { createHash, randomInt } from "node:crypto";
import { db } from "./db";
import { emailDemoMode, sendEmail } from "./email";

export type CodePurpose = "VERIFY_EMAIL" | "CHANGE_EMAIL" | "RESET_PASSWORD";
const TTL_MIN = 15;
const MAX_TRIES = 5;
const MAX_PER_HOUR = 5;

export class CodeError extends Error {}
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

const SUBJECT: Record<CodePurpose, string> = {
  VERIFY_EMAIL: "Your Piggyback verification code",
  CHANGE_EMAIL: "Confirm your new Piggyback email",
  RESET_PASSWORD: "Reset your Piggyback password",
};

/** Creates and sends a code. Returns the code only in email demo mode (to show on screen). */
export async function issueCode(user: { id: string; email: string }, purpose: CodePurpose, newEmail?: string): Promise<{ demoCode: string | null }> {
  const recent = await db.verificationCode.count({ where: { userId: user.id, purpose, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
  if (recent >= MAX_PER_HOUR) throw new CodeError("Too many codes requested. Try again in an hour.");
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  // Older unused codes for the same purpose stop working.
  await db.verificationCode.updateMany({ where: { userId: user.id, purpose, usedAt: null }, data: { usedAt: new Date() } });
  await db.verificationCode.create({
    data: { userId: user.id, purpose, codeHash: sha(code), newEmail: newEmail ?? null, expiresAt: new Date(Date.now() + TTL_MIN * 60_000) },
  });
  const to = newEmail ?? user.email;
  await sendEmail(to, SUBJECT[purpose], `Your Piggyback code is ${code}. It expires in ${TTL_MIN} minutes. If you didn't ask for this, you can ignore this email.`);
  return { demoCode: emailDemoMode() ? code : null };
}

/** Checks a code; on success marks it used and returns the record (with newEmail for changes). */
export async function consumeCode(userId: string, purpose: CodePurpose, code: string) {
  const rec = await db.verificationCode.findFirst({ where: { userId, purpose, usedAt: null }, orderBy: { createdAt: "desc" } });
  if (!rec || rec.expiresAt < new Date()) throw new CodeError("That code expired. Send a new one.");
  if (rec.attempts >= MAX_TRIES) throw new CodeError("Too many wrong tries. Send a new code.");
  if (sha(code.replace(/\D/g, "")) !== rec.codeHash) {
    await db.verificationCode.update({ where: { id: rec.id }, data: { attempts: { increment: 1 } } });
    throw new CodeError("That code isn't right. Check the email and try again.");
  }
  await db.verificationCode.update({ where: { id: rec.id }, data: { usedAt: new Date() } });
  return rec;
}
