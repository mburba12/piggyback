import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/setup-db.ts"],
    env: { DATABASE_URL: "file:./test.db", ANTHROPIC_API_KEY: "", STRIPE_SECRET_KEY: "" },
    fileParallelism: false,
    testTimeout: 30000,
  },
});
