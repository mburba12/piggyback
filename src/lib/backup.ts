/**
 * Encrypted daily backups.
 *
 * SQLite: a consistent snapshot via `VACUUM INTO`, encrypted with AES-256-GCM using BACKUP_KEY
 * (64 hex chars), written to BACKUP_DIR as `piggyback-YYYY-MM-DD-HHmm.db.enc`, kept for
 * BACKUP_RETENTION_DAYS (default 35 — the plan asks for at least 30).
 *
 * File format: "PBK1" | 12-byte IV | 16-byte auth tag | ciphertext.
 * Restore: `node scripts/restore-backup.mjs <file.enc> <out.db>` (see docs/OPERATIONS.md).
 *
 * Production on Postgres: use the host's encrypted, point-in-time backups (e.g. Neon / RDS) with
 * 30+ day retention; this job then only records that it ran.
 */
import { createCipheriv, randomBytes, createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync, unlinkSync, readdirSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { db } from "./db";

export const RETENTION_DAYS = Number(process.env.BACKUP_RETENTION_DAYS || 35);

export function backupDir() {
  return process.env.BACKUP_DIR || path.join(process.cwd(), "backups");
}

function backupKey(): Buffer | null {
  const k = process.env.BACKUP_KEY;
  if (!k) return null;
  if (/^[0-9a-f]{64}$/i.test(k)) return Buffer.from(k, "hex");
  return createHash("sha256").update(k).digest(); // passphrase → 32-byte key
}

export function backupStatus() {
  const dir = backupDir();
  const files = existsSync(dir)
    ? readdirSync(dir).filter((f) => f.endsWith(".db.enc")).map((f) => ({ name: f, bytes: statSync(path.join(dir, f)).size, at: statSync(path.join(dir, f)).mtime })).sort((a, b) => b.at.getTime() - a.at.getTime())
    : [];
  return { dir, encrypted: Boolean(backupKey()), retentionDays: RETENTION_DAYS, files, postgres: (process.env.DATABASE_URL ?? "").startsWith("postgres") };
}

export async function runBackup(now = new Date()) {
  if ((process.env.DATABASE_URL ?? "").startsWith("postgres")) return { skipped: "Postgres: managed by the database host" };
  const key = backupKey();
  if (!key) return { skipped: "BACKUP_KEY is not set — backups are never written unencrypted" };
  const dir = backupDir();
  mkdirSync(dir, { recursive: true });
  const stamp = now.toISOString().slice(0, 16).replace("T", "-").replace(":", "");
  const tmp = path.join(dir, `.snapshot-${stamp}.db`);
  if (existsSync(tmp)) unlinkSync(tmp);
  await db.$executeRawUnsafe(`VACUUM INTO '${tmp.replace(/'/g, "''")}'`);
  try {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const enc = Buffer.concat([cipher.update(readFileSync(tmp)), cipher.final()]);
    const out = path.join(dir, `piggyback-${stamp}.db.enc`);
    writeFileSync(out, Buffer.concat([Buffer.from("PBK1"), iv, cipher.getAuthTag(), enc]));
    const removed = pruneBackups(now);
    return { file: out, bytes: enc.length, removed };
  } finally {
    unlinkSync(tmp);
  }
}

export function pruneBackups(now = new Date()) {
  const cutoff = now.getTime() - RETENTION_DAYS * 86_400_000;
  let removed = 0;
  for (const f of backupStatus().files) {
    if (f.at.getTime() < cutoff) {
      unlinkSync(path.join(backupDir(), f.name));
      removed++;
    }
  }
  return removed;
}
