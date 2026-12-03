-- One virtual card per store trip. Run after 2026-12-03-holds-gps-receipts-admin.sql. Additive.
ALTER TABLE "VirtualCard" ADD COLUMN IF NOT EXISTS "tripId" TEXT;
ALTER TABLE "VirtualCard" ALTER COLUMN "orderId" DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "VirtualCard_tripId_key" ON "VirtualCard"("tripId");
DO $$ BEGIN
  ALTER TABLE "VirtualCard" ADD CONSTRAINT "VirtualCard_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "Trip"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
