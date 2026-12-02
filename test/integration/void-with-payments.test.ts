// Integration: void blocked when the ACTIVE bill has payments (FIX 3).
// Requires SHOPLEDGER_TEST_DATABASE_URL (throwaway database) — skipped by default.
import { describe, it, expect, beforeAll, afterEach } from "vitest";
import { prisma } from "./prisma-test-client";
import { voidBill } from "@/lib/actions/void-bill";
import {
  ensureTestUser,
  cleanupTestData,
  createTestBill,
  createTestPayment,
} from "./helpers";

const RUN = Boolean(process.env.SHOPLEDGER_TEST_DATABASE_URL);
const BILL_CREATED = new Date("2025-06-12T05:00:00.000Z");
const PAY_AT = new Date("2025-06-12T08:00:00.000Z");

describe.skipIf(!RUN)("integration: void blocked by payments", () => {
  beforeAll(ensureTestUser);
  afterEach(cleanupTestData);

  it("rejects void when the active bill has a payment row", async () => {
    const bill = await createTestBill({
      createdAt: BILL_CREATED,
      total: 1000,
      received: 400,
      remaining: 600,
    });
    await createTestPayment(bill.id, 400, PAY_AT);

    const result = await voidBill({ billNo: bill.billNo, reason: "customer return" });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("payments hui hain");
    }
    const row = await prisma.bill.findUniqueOrThrow({ where: { id: bill.id } });
    expect(row.status).toBe("ACTIVE");
  });

  it("voids an active bill with zero payments (control)", async () => {
    const bill = await createTestBill({
      createdAt: BILL_CREATED,
      total: 800,
      received: 800,
      remaining: 0,
    });

    const result = await voidBill({ billNo: bill.billNo, reason: "wrong entry" });

    expect(result.ok).toBe(true);
    const row = await prisma.bill.findUniqueOrThrow({ where: { id: bill.id } });
    expect(row.status).toBe("VOIDED");
  });
});
