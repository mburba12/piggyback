import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

/** Fresh SQLite file for integration tests (prisma/test.db). */
export default function setup() {
  for (const s of ["", "-journal"]) rmSync(`prisma/test.db${s}`, { force: true });
  execSync("npx prisma db push --skip-generate", { env: { ...process.env, DATABASE_URL: "file:./test.db" }, stdio: "ignore" });
}
