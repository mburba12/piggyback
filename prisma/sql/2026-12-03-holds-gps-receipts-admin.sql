-- Authorization holds, runner GPS, receipts, staff usernames. Additive only. Run in the Neon SQL editor.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "username" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "User_username_key" ON "User"("username");

ALTER TABLE "Trip" ADD COLUMN IF NOT EXISTS "arrivedAt" TIMESTAMP(3);
ALTER TABLE "Trip" ADD COLUMN IF NOT EXISTS "storeLat" DOUBLE PRECISION;
ALTER TABLE "Trip" ADD COLUMN IF NOT EXISTS "storeLng" DOUBLE PRECISION;

ALTER TABLE "Holding" ADD COLUMN IF NOT EXISTS "captureMethod" TEXT NOT NULL DEFAULT 'AUTOMATIC';

CREATE TABLE IF NOT EXISTS "TripLocation" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tripId" TEXT NOT NULL REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "lat" DOUBLE PRECISION NOT NULL,
  "lng" DOUBLE PRECISION NOT NULL,
  "accuracyM" DOUBLE PRECISION,
  "heading" DOUBLE PRECISION,
  "speedMps" DOUBLE PRECISION,
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "TripLocation_tripId_recordedAt_idx" ON "TripLocation"("tripId", "recordedAt");

CREATE TABLE IF NOT EXISTS "Receipt" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tripId" TEXT NOT NULL REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "uploadPath" TEXT,
  "merchant" TEXT,
  "purchasedAt" TIMESTAMP(3),
  "subtotalCents" INTEGER,
  "taxCents" INTEGER NOT NULL DEFAULT 0,
  "totalCents" INTEGER NOT NULL,
  "linesJson" TEXT,
  "source" TEXT NOT NULL,
  "lat" DOUBLE PRECISION,
  "lng" DOUBLE PRECISION,
  "checksJson" TEXT,
  "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "Receipt_tripId_idx" ON "Receipt"("tripId");
CREATE INDEX IF NOT EXISTS "Receipt_status_idx" ON "Receipt"("status");
