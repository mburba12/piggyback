"use server";
import { LEGAL_VERSION } from "@/lib/legal/company";
import { DRIVER_AGREEMENT_DETAIL, driverAgreementAccepted } from "@/lib/legal/consent";
/**
 * Account & security actions: signup, email verification, sign-in with lockout, password reset
 * and change, email change, sign out everywhere, payment account connection, cash out, blocking.
 */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { db } from "../db";
import { attemptLogin, bumpSessionVersion, currentUser, deviceId, endSession, LoginError, requireMember, requireUser, startSession } from "../auth";
import { hashPassword, passwordProblem, verifyPassword } from "../password";
import { audit, requestMeta } from "../audit";
import { CodeError, consumeCode, issueCode, type CodePurpose } from "../codes";
import { checkSharedSource } from "../fraud";
import { SIMULATED_METHODS, payments } from "../payments/provider";
import { payoutsProvider } from "../payments/payouts";
import { instantCashOut, WalletError } from "../wallet";
import { block, unblock } from "../blocks";
import { sendEmail } from "../email";
import { formatCents } from "../pricing";
import type { FormState } from "./member";
import { ageOn, DRIVER_MIN_AGE, UNDER_18_MESSAGE } from "../account";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const safeNext = (v: string) => (/^\/(?!\/)[\w\-/?=&.]*$/.test(v) ? v : "");
const isRedirect = (e: unknown) => (e as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT");
function fail(e: unknown): FormState {
  if (isRedirect(e)) throw e;
  return { error: e instanceof Error ? e.message : "Something went wrong" };
}

const DEMO_COOKIE = "pb_demo_code";
/** Email demo mode only: remember the code so the next screen can show it. */
async function rememberDemoCode(purpose: CodePurpose, code: string | null) {
  const jar = await cookies();
  if (code) jar.set(DEMO_COOKIE, `${purpose}:${code}`, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 15 * 60 });
  else jar.delete(DEMO_COOKIE);
}
export async function demoCodeFor(purpose: CodePurpose): Promise<string | null> {
  const v = (await cookies()).get(DEMO_COOKIE)?.value;
  return v?.startsWith(`${purpose}:`) ? v.slice(purpose.length + 1) : null;
}

// ───────── signup + email verification ─────────

export async function signupAction(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = z
    .object({
      name: z.string().trim().max(80).refine((n) => /\S+\s+\S+/.test(n), "Enter your legal first and last name").transform((n) => n.replace(/\s+/g, " ")),
      username: z.string().trim().toLowerCase().regex(/^[a-z0-9._]{3,20}$/, "Username: 3–20 letters, numbers, dots, or underscores"),
      email: z.string().email("Enter a valid email").max(200).transform((s) => s.toLowerCase()),
      password: z.string(),
      subgroupId: z.string().min(1, "Pick your community"),
    })
    .safeParse({ name: str(fd, "name"), username: str(fd, "username"), email: str(fd, "email"), password: String(fd.get("password") ?? ""), subgroupId: str(fd, "subgroupId") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const rawBirth = str(fd, "birthDate");
  const birth = /^\d{4}-\d{2}-\d{2}$/.test(rawBirth) ? new Date(`${rawBirth}T00:00:00Z`) : null;
  if (!birth || Number.isNaN(birth.getTime()) || birth > new Date() || birth.getUTCFullYear() < 1900) return { error: "Enter your date of birth" };
  if (ageOn(birth) < DRIVER_MIN_AGE) return { error: "You must be 18 or older to use Piggyback." };
  if (fd.get("agree") !== "on") return { error: "Confirm you're 18 or older and agree to the Terms and Privacy Policy" };
  const pwProblem = passwordProblem(parsed.data.password);
  if (pwProblem) return { error: pwProblem };
  const subgroup = await db.subgroup.findUnique({ where: { id: parsed.data.subgroupId }, include: { community: true } });
  if (!subgroup || !subgroup.community.active) return { error: "Pick your community" };
  if (await db.user.findUnique({ where: { email: parsed.data.email } })) return { error: "An account with that email exists — sign in instead" };
  if (await db.user.findUnique({ where: { username: parsed.data.username } })) return { error: "That username is taken. Try another." };

  const meta = await requestMeta();
  const device = await deviceId();
  const user = await db.user.create({
    data: {
      name: parsed.data.name,
      username: parsed.data.username,
      email: parsed.data.email,
      passwordHash: await hashPassword(parsed.data.password),
      passwordChangedAt: new Date(),
      birthDate: birth,
      signupIp: meta.ip,
      deviceId: device,
      membership: { create: { communityId: subgroup.communityId, subgroupId: subgroup.id } },
    },
  });
  await audit("SIGNUP", { userId: user.id, detail: `${subgroup.community.name} — ${subgroup.name}` });
  await audit("TERMS_ACCEPTED", { userId: user.id, detail: `Terms, Privacy Policy and policies v${LEGAL_VERSION}; confirmed 18+` });
  await checkSharedSource(user);
  try {
    const { demoCode } = await issueCode(user, "VERIFY_EMAIL");
    await rememberDemoCode("VERIFY_EMAIL", demoCode);
  } catch (e) {
    console.error("[signup] could not send code", e);
  }
  await startSession(user.id);
  const next = safeNext(str(fd, "next"));
  redirect(next ? `/verify-email?next=${encodeURIComponent(next)}` : "/verify-email");
}

export async function verifyEmailAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.emailVerified) redirect("/home");
  try {
    await consumeCode(user.id, "VERIFY_EMAIL", str(fd, "code"));
  } catch (e) {
    return fail(e);
  }
  await db.user.update({ where: { id: user.id }, data: { emailVerified: true, emailVerifiedAt: new Date() } });
  await audit("EMAIL_VERIFIED", { userId: user.id, detail: user.email });
  await rememberDemoCode("VERIFY_EMAIL", null);
  const next = safeNext(str(fd, "next"));
  redirect(next || (user.membership ? "/wallet/connect?welcome=1" : "/onboarding"));
}

export async function resendVerificationAction(_: FormState): Promise<FormState> {
  const user = await currentUser();
  if (!user) redirect("/login");
  try {
    const { demoCode } = await issueCode(user, "VERIFY_EMAIL");
    await rememberDemoCode("VERIFY_EMAIL", demoCode);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/verify-email");
  return { ok: `New code sent to ${user.email}` };
}

// ───────── sign in / out ─────────

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  let user;
  try {
    user = await attemptLogin(str(fd, "email"), String(fd.get("password") ?? ""));
  } catch (e) {
    if (e instanceof LoginError) return { error: e.message };
    throw e;
  }
  await deviceId();
  await startSession(user.id);
  const next = safeNext(str(fd, "next"));
  if (!user.emailVerified) redirect(next ? `/verify-email?next=${encodeURIComponent(next)}` : "/verify-email");
  redirect(next || (user.role === "ADMIN" && !fd.get("asMember") ? "/admin" : "/home"));
}

export async function logoutAction() {
  const user = await currentUser();
  if (user) await audit("LOGOUT", { userId: user.id });
  await endSession();
  redirect("/login");
}

export async function signOutEverywhereAction() {
  const user = await requireUser();
  await bumpSessionVersion(user.id);
  await audit("SIGNED_OUT_EVERYWHERE", { userId: user.id });
  await endSession();
  redirect("/login");
}

// ───────── password reset (signed out) ─────────

export async function forgotPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, "email").toLowerCase();
  if (!z.string().email().safeParse(email).success) return { error: "Enter your account email" };
  const user = await db.user.findUnique({ where: { email } });
  if (user) {
    try {
      const { demoCode } = await issueCode(user, "RESET_PASSWORD");
      await rememberDemoCode("RESET_PASSWORD", demoCode);
    } catch (e) {
      if (e instanceof CodeError) return { error: e.message };
      throw e;
    }
  }
  // Same answer whether or not the account exists (no email enumeration).
  redirect(`/reset-password?email=${encodeURIComponent(email)}`);
}

export async function resetPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  const user = await db.user.findUnique({ where: { email } });
  if (!user) return { error: "That code isn't right. Check the email and try again." };
  const problem = passwordProblem(password);
  if (problem) return { error: problem };
  try {
    await consumeCode(user.id, "RESET_PASSWORD", str(fd, "code"));
  } catch (e) {
    return fail(e);
  }
  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(password), passwordChangedAt: new Date(), failedLogins: 0, lockedUntil: null, sessionVersion: { increment: 1 }, emailVerified: true, emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
  });
  await audit("PASSWORD_RESET", { userId: user.id });
  await rememberDemoCode("RESET_PASSWORD", null);
  await sendEmail(user.email, "Your Piggyback password was reset", "Your password was just reset and all other devices were signed out. If this wasn't you, contact support right away.").catch(() => {});
  await startSession(user.id);
  redirect("/home");
}

// ───────── signed-in security settings ─────────

export async function changePasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("password") ?? "");
  if (!(await verifyPassword(current, user.passwordHash))) {
    await audit("LOGIN_FAILED", { userId: user.id, detail: "Wrong current password on password change" });
    return { error: "Your current password isn't right" };
  }
  const problem = passwordProblem(next);
  if (problem) return { error: problem };
  if (current === next) return { error: "Pick a new password" };
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next), passwordChangedAt: new Date(), sessionVersion: { increment: 1 } } });
  await audit("PASSWORD_CHANGED", { userId: user.id, detail: "Other devices signed out" });
  await sendEmail(user.email, "Your Piggyback password changed", "Your password was just changed and other devices were signed out. If this wasn't you, reset your password now.").catch(() => {});
  await startSession(user.id); // keep this device signed in
  return { ok: "Password changed. Other devices were signed out." };
}

export async function requestEmailChangeAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const newEmail = str(fd, "email").toLowerCase();
  if (!z.string().email().safeParse(newEmail).success) return { error: "Enter a valid email" };
  if (newEmail === user.email) return { error: "That's already your email" };
  if (!(await verifyPassword(String(fd.get("password") ?? ""), user.passwordHash))) return { error: "Your password isn't right" };
  if (await db.user.findUnique({ where: { email: newEmail } })) return { error: "Another account uses that email" };
  try {
    const { demoCode } = await issueCode(user, "CHANGE_EMAIL", newEmail);
    await rememberDemoCode("CHANGE_EMAIL", demoCode);
  } catch (e) {
    return fail(e);
  }
  revalidatePath("/settings");
  return { ok: `We sent a code to ${newEmail}. Enter it below to finish.` };
}

export async function confirmEmailChangeAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  let rec;
  try {
    rec = await consumeCode(user.id, "CHANGE_EMAIL", str(fd, "code"));
  } catch (e) {
    return fail(e);
  }
  if (!rec.newEmail) return { error: "Start the email change again" };
  if (await db.user.findUnique({ where: { email: rec.newEmail } })) return { error: "Another account uses that email" };
  await db.user.update({ where: { id: user.id }, data: { email: rec.newEmail, emailVerified: true, emailVerifiedAt: new Date() } });
  await audit("EMAIL_CHANGED", { userId: user.id, detail: `${user.email} → ${rec.newEmail}` });
  await sendEmail(user.email, "Your Piggyback email changed", `Your account email was changed to ${rec.newEmail}. If this wasn't you, contact support right away.`).catch(() => {});
  await rememberDemoCode("CHANGE_EMAIL", null);
  revalidatePath("/settings");
  return { ok: `Email changed to ${rec.newEmail}` };
}

// ───────── payment account (how you pay AND how you get paid) ─────────

/** Simulator (no Stripe keys): pick a test debit card or test bank — nothing is typed in. */
export async function connectTestPaymentAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  if (payments().name !== "simulated") return { error: "Use the secure form above" };
  const choice = str(fd, "method");
  const m = choice === "BANK" ? SIMULATED_METHODS.BANK : choice === "CREDIT" ? SIMULATED_METHODS.CREDIT : SIMULATED_METHODS.CARD;
  const payout = SIMULATED_METHODS.CARD; // runners are always paid to a debit card
  const customerId = await payments().ensureCustomer(user);
  const accountId = await payoutsProvider().ensureAccount(user);
  await db.user.update({
    where: { id: user.id },
    data: {
      stripeCustomerId: customerId, paymentMethodId: m.paymentMethodId, paymentMethodType: m.type, paymentMethodLabel: m.label,
      stripeAccountId: accountId, payoutsEnabled: true, payoutLabel: payout.label, instantPayoutsEnabled: payout.instant, paymentConnectedAt: new Date(),
    },
  });
  await audit("PAYMENT_METHOD_SETUP", { userId: user.id, detail: m.label });
  await audit("PAYOUT_SETUP", { userId: user.id, detail: `${payout.label} (instant cash out available)` });
  const next = safeNext(str(fd, "next"));
  redirect(next || "/wallet?connected=1");
}

/** Stripe: SetupIntent client secret for the Payment Element (card or bank). */
export async function startPaymentSetupAction(): Promise<{ clientSecret?: string; error?: string }> {
  const user = await requireUser();
  try {
    const provider = payments();
    const customerId = await provider.ensureCustomer(user);
    if (customerId !== user.stripeCustomerId) await db.user.update({ where: { id: user.id }, data: { stripeCustomerId: customerId } });
    const setup = await provider.createSetup(customerId);
    return setup ? { clientSecret: setup.clientSecret } : { error: "Card payments aren't set up yet" };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not start setup" };
  }
}

/** Stripe: hosted Connect onboarding (identity + where payouts go). Stripe collects SSN/bank details. */
export async function startPayoutOnboardingAction() {
  const user = await requireUser();
  const provider = payoutsProvider();
  const accountId = await provider.ensureAccount(user);
  if (accountId !== user.stripeAccountId) await db.user.update({ where: { id: user.id }, data: { stripeAccountId: accountId } });
  const h = await headers();
  const origin = process.env.PUBLIC_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const url = await provider.onboardingUrl(accountId, `${origin}/api/payment/connect-return`, `${origin}/wallet/connect`);
  if (!url) redirect("/wallet/connect");
  redirect(url);
}

// ───────── earnings ─────────

export async function cashOutAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireMember();
  const cents = Math.round(Number(str(fd, "amount")) * 100);
  if (!(cents > 0)) return { error: "Enter an amount" };
  if (fd.get("feeOk") !== "on") return { error: "Confirm the instant cash-out fee" };
  try {
    const p = await instantCashOut(user.id, cents, str(fd, "requestKey") || crypto.randomUUID());
    revalidatePath("/wallet");
    if (p.status === "PENDING_REVIEW") return { ok: `Your cash out of ${formatCents(p.amountCents)} is waiting for a quick review (${p.reviewReason}). We'll notify you.` };
    if (p.status === "FAILED") return { error: `Cash out failed: ${p.failureReason}. The money is back in your balance.` };
    return { ok: `${formatCents(p.amountCents)} sent to ${p.destinationLabel} (fee ${formatCents(p.feeCents)}).` };
  } catch (e) {
    if (e instanceof WalletError) return { error: e.message };
    return fail(e);
  }
}

// ───────── block ─────────

export async function blockUserAction(targetId: string) {
  const me = await requireMember();
  await block(me.id, targetId);
  revalidatePath(`/u/${targetId}`);
  revalidatePath("/settings");
}

export async function unblockUserAction(targetId: string) {
  const me = await requireMember();
  await unblock(me.id, targetId);
  revalidatePath(`/u/${targetId}`);
  revalidatePath("/settings");
}

// ───────── becoming a driver (18+) ─────────

/** Saves the date of birth once. Drivers must be 18+ (decision 122); only an admin can change it later. */
export async function setBirthDateAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const raw = str(fd, "birthDate");
  const birth = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T00:00:00Z`) : null;
  if (!birth || Number.isNaN(birth.getTime()) || birth > new Date() || birth.getUTCFullYear() < 1900) return { error: "Enter your date of birth" };
  if (fd.get("confirm") !== "on") return { error: "Confirm that your date of birth is correct" };
  if (fd.get("agree") !== "on") return { error: "Accept the Driver Agreement to drive" };
  const existing = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { birthDate: true } });
  if (!existing.birthDate) {
    await db.user.update({ where: { id: user.id }, data: { birthDate: birth } });
    await audit("DRIVER_BIRTHDATE", { userId: user.id, detail: `Age ${ageOn(birth)}` });
  }
  if (!(await driverAgreementAccepted(user.id))) await audit("DRIVER_AGREEMENT_ACCEPTED", { userId: user.id, detail: DRIVER_AGREEMENT_DETAIL });
  const saved = existing.birthDate ?? birth;
  if (ageOn(saved) < DRIVER_MIN_AGE) return { error: UNDER_18_MESSAGE };
  const next = str(fd, "next");
  redirect(next && /^\/(?!\/)[\w\-/?=&.%]*$/.test(next) ? next : "/post?type=trip");
}

export async function acceptDriverAgreementAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  if (fd.get("agree") !== "on") return { error: "Accept the Driver Agreement to drive" };
  if (!(await driverAgreementAccepted(user.id))) await audit("DRIVER_AGREEMENT_ACCEPTED", { userId: user.id, detail: DRIVER_AGREEMENT_DETAIL });
  const next = str(fd, "next");
  redirect(next && /^\/(?!\/)[\w\-/?=&.%]*$/.test(next) ? next : "/post?type=trip");
}
