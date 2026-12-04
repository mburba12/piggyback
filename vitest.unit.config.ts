import { defineConfig } from "vitest/config";
import path from "node:path";

// Unit tests that mock the database, so they run without the Postgres test container: npm run test:unit
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { include: ["tests/unit/**/*.test.ts"] },
});
