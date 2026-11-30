// Deletes the LOCAL SQLite dev database only (prisma/dev.db). Refuses to touch anything else.
import { rmSync } from "node:fs";
const url = process.env.DATABASE_URL ?? "file:./dev.db";
if (!/^file:\.\/[\w.-]+\.db$/.test(url)) {
  console.error(`Refusing to reset non-local database: ${url}`);
  process.exit(1);
}
for (const suffix of ["", "-journal", "-wal", "-shm"]) rmSync(`prisma/${url.slice(7)}${suffix}`, { force: true });
console.log("Local dev database cleared.");
