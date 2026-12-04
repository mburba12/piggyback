-- Decision 122: drivers must be 18 or older. Stores the date of birth given when becoming a driver.
-- Safe to run more than once.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "birthDate" TIMESTAMP(3);
