-- Phase 5: Pending payments (udhaar), Void Bill, Daily Closing.
-- Idempotent by design: safe on databases that may already have run
-- `prisma migrate dev --name phase5` out-of-band. Mirrors the diff between
-- 20261201173238_init and the current schema.prisma exactly.

-- AlterTable
ALTER TABLE "Bill" ADD COLUMN IF NOT EXISTS "voidedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "voidedById" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "receivedById" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Bill_status_remaining_idx" ON "Bill"("status", "remaining");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Payment_billId_idx" ON "Payment"("billId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Payment_paidAt_idx" ON "Payment"("paidAt");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public' AND t.relname = 'Bill' AND c.conname = 'Bill_voidedById_fkey'
  ) THEN
    ALTER TABLE "Bill"
      ADD CONSTRAINT "Bill_voidedById_fkey"
      FOREIGN KEY ("voidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public' AND t.relname = 'Payment' AND c.conname = 'Payment_receivedById_fkey'
  ) THEN
    ALTER TABLE "Payment"
      ADD CONSTRAINT "Payment_receivedById_fkey"
      FOREIGN KEY ("receivedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public' AND t.relname = 'DailyClosing' AND c.conname = 'DailyClosing_closedById_fkey'
  ) THEN
    ALTER TABLE "DailyClosing"
      ADD CONSTRAINT "DailyClosing_closedById_fkey"
      FOREIGN KEY ("closedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
