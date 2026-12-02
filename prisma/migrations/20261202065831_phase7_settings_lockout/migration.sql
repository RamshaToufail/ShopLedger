-- Phase 7: Settings, account security (login lockout), receipt address toggle.
-- Idempotent by design, like the Phase 5 migration. Mirrors the diff between
-- 20261202061019_phase5_payments_void_closing and the current schema.prisma.

-- AlterTable "User": brute-force login protection (DB-backed so it works on serverless).
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "failedLoginCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "lockedUntil" TIMESTAMP(3);

-- AlterTable "Setting": "Show address and phone on receipt" toggle.
ALTER TABLE "Setting" ADD COLUMN IF NOT EXISTS "showAddressOnReceipt" BOOLEAN NOT NULL DEFAULT true;
