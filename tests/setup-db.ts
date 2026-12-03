import { execSync } from "node:child_process";

/**
 * Fresh Postgres schema for integration tests. Uses TEST_DATABASE_URL (see vitest.config.ts) and
 * refuses any database whose name does not contain "test", so it can never wipe real data (Neon).
 */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL || "postgresql://postgres:pbdev@localhost:55432/piggyback_test"; // same default as vitest.config.ts
  const name = url.split("/").pop()?.split("?")[0] ?? "";
  if (!url.startsWith("postgres") || !/test/i.test(name)) {
    throw new Error(`Refusing to reset "${name}": tests need TEST_DATABASE_URL pointing at a database with "test" in its name.`);
  }
  execSync("npx prisma db push --force-reset --skip-generate --accept-data-loss", { env: { ...process.env, DATABASE_URL: url }, stdio: "ignore" });
}
