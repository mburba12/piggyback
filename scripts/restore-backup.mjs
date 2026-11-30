#!/usr/bin/env node
/**
 * Restore an encrypted Piggyback backup.
 *
 *   BACKUP_KEY=<same key> node scripts/restore-backup.mjs backups/piggyback-2026-11-27-0300.db.enc restored.db
 *
 * Then stop the app, replace the database file (keep the old one), and start the app again.
 * Full procedure: docs/OPERATIONS.md.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createDecipheriv, createHash } from "node:crypto";

const [, , input, output] = process.argv;
if (!input || !output) {
  console.error("Usage: BACKUP_KEY=... node scripts/restore-backup.mjs <backup.db.enc> <restored.db>");
  process.exit(1);
}
const k = process.env.BACKUP_KEY;
if (!k) {
  console.error("Set BACKUP_KEY to the key the backup was made with.");
  process.exit(1);
}
if (existsSync(output)) {
  console.error(`${output} already exists — choose a new file name.`);
  process.exit(1);
}
const key = /^[0-9a-f]{64}$/i.test(k) ? Buffer.from(k, "hex") : createHash("sha256").update(k).digest();
const buf = readFileSync(input);
if (buf.subarray(0, 4).toString() !== "PBK1") {
  console.error("Not a Piggyback backup file.");
  process.exit(1);
}
const iv = buf.subarray(4, 16);
const tag = buf.subarray(16, 32);
const d = createDecipheriv("aes-256-gcm", key, iv);
d.setAuthTag(tag);
try {
  writeFileSync(output, Buffer.concat([d.update(buf.subarray(32)), d.final()]));
} catch {
  console.error("Could not decrypt: wrong BACKUP_KEY or the file is damaged.");
  process.exit(1);
}
console.log(`Restored to ${output}. Verify it (e.g. open with sqlite3) before swapping it in.`);
