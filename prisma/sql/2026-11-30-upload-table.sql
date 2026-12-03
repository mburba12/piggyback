-- 2026-11-30: screenshot uploads stored in Postgres (Vercel has no writable disk).
-- Additive only: creates one new table, touches nothing else. Safe to run twice.
-- Run in the Neon SQL editor (or psql "$DATABASE_URL" -f prisma/sql/2026-11-30-upload-table.sql).
CREATE TABLE IF NOT EXISTS "Upload" (
  "name"      TEXT         NOT NULL,
  "type"      TEXT         NOT NULL,
  "data"      BYTEA        NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Upload_pkey" PRIMARY KEY ("name")
);
