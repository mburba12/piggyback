/**
 * Create or update the company admin account from environment variables. The password is never
 * stored in the code or in git: put it in .env (local) or pass it inline, run once, then remove it.
 *
 *   ADMIN_EMAIL=... ADMIN_USERNAME=... ADMIN_NAME="PIGGYBACK DELIVERY" ADMIN_PASSWORD=... \
 *     npx tsx --env-file-if-exists=.env scripts/create-admin.ts
 *
 * Against Neon: set DATABASE_URL to the Neon URL for this one command.
 */
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/password";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const username = process.env.ADMIN_USERNAME?.trim().toLowerCase() || null;
const name = process.env.ADMIN_NAME?.trim() || "Piggyback Admin";
const password = process.env.ADMIN_PASSWORD ?? "";

async function main() {
  if (!email || !email.includes("@")) throw new Error("Set ADMIN_EMAIL");
  if (password.length < 12) throw new Error("Set ADMIN_PASSWORD (12+ characters)");
  if (username && (username.includes("@") || !/^[a-z0-9._-]{3,40}$/.test(username))) throw new Error("ADMIN_USERNAME: 3-40 letters, digits, . _ -");
  const db = new PrismaClient();
  const passwordHash = await hashPassword(password);
  const data = { username, name, passwordHash, role: "ADMIN", emailVerified: true, emailVerifiedAt: new Date(), suspended: false, failedLogins: 0, lockedUntil: null, passwordChangedAt: new Date() };
  const existing = await db.user.findUnique({ where: { email } });
  const user = existing
    ? await db.user.update({ where: { id: existing.id }, data: { ...data, sessionVersion: { increment: 1 } } })
    : await db.user.create({ data: { email, ...data } });
  await db.auditLog.create({ data: { userId: user.id, action: "ADMIN_PROVISIONED", detail: existing ? "Admin account updated from environment" : "Admin account created from environment" } }).catch(() => {});
  console.log(`${existing ? "Updated" : "Created"} admin ${email}${username ? ` (username ${username})` : ""}`);
  await db.$disconnect();
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
