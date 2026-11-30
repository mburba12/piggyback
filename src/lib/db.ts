import { PrismaClient } from "@prisma/client";
import { PrismaBetterSQLite3 } from "@prisma/adapter-better-sqlite3";
import path from "node:path";

function resolveSqliteUrl(): string {
  const url = process.env.DATABASE_URL ?? "file:./dev.db";
  const file = url.replace(/^file:/, "");
  // Prisma resolves relative SQLite paths against prisma/; mirror that here.
  return path.isAbsolute(file) ? file : path.join(process.cwd(), "prisma", file);
}

function create() {
  const adapter = new PrismaBetterSQLite3({ url: resolveSqliteUrl() });
  return new PrismaClient({ adapter });
}

const g = globalThis as unknown as { __prisma?: ReturnType<typeof create> };
export const db = g.__prisma ?? create();
if (process.env.NODE_ENV !== "production") g.__prisma = db;
