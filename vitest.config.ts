import { defineConfig } from "vitest/config";
import path from "node:path";

// Integration tests need a throwaway Postgres database (name must contain "test").
// Local default matches the docker container in docs/ARCHITECTURE.md; override with TEST_DATABASE_URL.
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL || "postgresql://postgres:pbdev@localhost:55432/piggyback_test";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/setup-db.ts"],
    env: { DATABASE_URL: TEST_DATABASE_URL, DEMO_MODE: "1", SCHEDULER: "off", ANTHROPIC_API_KEY: "", STRIPE_SECRET_KEY: "" },
    fileParallelism: false,
    testTimeout: 30000,
  },
});
