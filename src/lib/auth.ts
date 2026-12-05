/**
 * Sessions and sign-in.
 *
 * - Session = signed JWT (HS256) in an HttpOnly, SameSite=Lax cookie, Secure whenever the
 *   request came over HTTPS (always in production behind HTTPS_ONLY=true).
 * - The token carries the user's sessionVersion; changing or resetting the password (or "sign out
 *   everywhere") bumps it, which ends every other session immediately.
 * - 5 wrong passwords in a row lock the account for 15 minutes (audited, admins can unlock).
 * - Passwords: Argon2id (see ./password.ts).
 */
import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { hashPassword, needsRehash, verifyPassword } from "./password";
import { audit } from "./audit";
import { signingSecret } from "./secrets";

export { hashPassword, verifyPassword };

const COOKIE = "pb_session";
const DEVICE_COOKIE = "pb_device";
export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MINUTES = 15;

const key = () => new TextEncoder().encode(signingSecret("SESSION_SECRET", "dev-only-change-me-session-secret-0123456789"));

async function isHttps() {
  const h = await headers();
  return h.get("x-forwarded-proto")?.split(",")[0].trim() === "https" || process.env.COOKIE_SECURE === "true" || process.env.HTTPS_ONLY === "true";
}

export async function startSession(userId: string) {
  const u = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { sessionVersion: true } });
  const token = await new SignJWT({ sub: userId, sv: u.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(key());
  // Secure only when the request actually came over HTTPS. A Secure cookie on plain http
  // (the LAN demo opened from a phone at http://<pc-ip>:3400) is dropped by the browser.
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: await isHttps(), path: "/", maxAge: 60 * 60 * 24 * 30 });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

/** A long-lived random device id (fraud signal: several accounts from one device). */
export async function deviceId() {
  const jar = await cookies();
  const existing = jar.get(DEVICE_COOKIE)?.value;
  if (existing && /^[\w-]{16,64}$/.test(existing)) return existing;
  const id = randomBytes(16).toString("base64url");
  jar.set(DEVICE_COOKIE, id, { httpOnly: true, sameSite: "lax", secure: await isHttps(), path: "/", maxAge: 60 * 60 * 24 * 400 });
  return id;
}

async function readToken(): Promise<{ sub: string; sv: number } | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    if (typeof payload.sub !== "string") return null;
    return { sub: payload.sub, sv: typeof payload.sv === "number" ? payload.sv : 0 };
  } catch {
    return null;
  }
}

export async function currentUserId(): Promise<string | null> {
  const t = await readToken();
  if (!t) return null;
  const u = await db.user.findUnique({ where: { id: t.sub }, select: { sessionVersion: true } });
  return u && u.sessionVersion === t.sv ? t.sub : null;
}

export async function currentUser() {
  const t = await readToken();
  if (!t) return null;
  const user = await db.user.findUnique({
    where: { id: t.sub },
    include: { membership: { include: { community: true, subgroup: true } } },
  });
  if (!user || user.sessionVersion !== t.sv) return null; // signed out by a password change
  return user;
}

export type SessionUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

export class LoginError extends Error {}

let dummyHash: Promise<string> | null = null;

/**
 * Finds the account for a sign-in: email (has "@"), else username, else legal name.
 * A legal name is only used when exactly one member has it; otherwise "AMBIGUOUS".
 */
async function findLoginUser(raw: string) {
  const id = raw.toLowerCase();
  if (id.includes("@")) return db.user.findUnique({ where: { email: id } });
  const byUsername = await db.user.findUnique({ where: { username: id.replace(/^@/, "") } });
  if (byUsername) return byUsername;
  if (!raw.includes(" ")) return null; // a legal name has a first and last name
  const byName = await db.user.findMany({ where: { name: { equals: raw, mode: "insensitive" } }, take: 2 });
  if (byName.length > 1) return "AMBIGUOUS" as const;
  return byName[0] ?? null;
}

/** Checks the password with lockout. Returns the user on success. */
export async function attemptLogin(login: string, password: string) {
  const raw = login.trim().replace(/\s+/g, " ");
  const id = raw.toLowerCase();
  const email = id;
  const user = await findLoginUser(raw);
  if (user === "AMBIGUOUS") {
    dummyHash ??= hashPassword(randomBytes(12).toString("hex"));
    await verifyPassword(password, await dummyHash);
    throw new LoginError("More than one member has that name. Sign in with your username or email instead.");
  }
  if (!user) {
    dummyHash ??= hashPassword(randomBytes(12).toString("hex"));
    await verifyPassword(password, await dummyHash); // same timing as a real check
    await audit("LOGIN_FAILED", { detail: `Unknown email ${email.slice(0, 80)}` });
    throw new LoginError("Wrong sign-in or password");
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
    throw new LoginError(`Too many wrong passwords. This account is locked for ${mins} more minute${mins === 1 ? "" : "s"} — or reset your password.`);
  }
  if (!(await verifyPassword(password, user.passwordHash))) {
    const failed = user.failedLogins + 1;
    const lock = failed >= MAX_FAILED_LOGINS;
    await db.user.update({ where: { id: user.id }, data: lock ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCKOUT_MINUTES * 60_000) } : { failedLogins: failed } });
    await audit(lock ? "LOCKED_OUT" : "LOGIN_FAILED", { userId: user.id, detail: lock ? `Locked for ${LOCKOUT_MINUTES} min after ${MAX_FAILED_LOGINS} wrong passwords` : `Wrong password (${failed}/${MAX_FAILED_LOGINS})` });
    throw new LoginError(lock ? `Too many wrong passwords. This account is locked for ${LOCKOUT_MINUTES} minutes — or reset your password.` : "Wrong sign-in or password");
  }
  await db.user.update({
    where: { id: user.id },
    data: { failedLogins: 0, lockedUntil: null, ...(needsRehash(user.passwordHash) ? { passwordHash: await hashPassword(password) } : {}) },
  });
  await audit("LOGIN", { userId: user.id });
  return user;
}

/** Ends every session of this user. Call startSession afterwards to keep the current device. */
export async function bumpSessionVersion(userId: string) {
  await db.user.update({ where: { id: userId }, data: { sessionVersion: { increment: 1 } } });
}

/** Signed in, not suspended, email verified. (Browsers may lack a payment account.) */
export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (user.suspended) redirect("/suspended");
  if (!user.emailVerified) redirect("/verify-email");
  return user;
}

/** Member pages: signed in, not suspended, email verified, and in a community. */
export async function requireMember() {
  const user = await requireUser();
  if (!user.membership) redirect("/onboarding");
  return user as SessionUser & { membership: NonNullable<SessionUser["membership"]> };
}

/**
 * Admin pages. Anyone who isn't a signed-in admin gets the ordinary 404 page, so members (and
 * visitors) can't tell the admin area exists.
 */
export async function requireAdmin() {
  const user = await currentUser();
  if (!user || user.role !== "ADMIN" || user.suspended) notFound();
  return user;
}
