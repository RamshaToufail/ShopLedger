-- BillItem.billId index: bill-detail and cascade-delete joins fan out on this
-- column and it had no index at all.
-- Idempotent by design (matches the style of the phase5/phase7 migrations).
CREATE INDEX IF NOT EXISTS "BillItem_billId_idx" ON "BillItem"("billId");
