// Integration: voidBill vs closeDay race (FIX 2).
// Requires SHOPLEDGER_TEST_DATABASE_URL (throwaway database) — skipped by default.
import { describe, it, expect, beforeAll, afterEach } from "vitest";
import { prisma } from "./prisma-test-client";
import { closeDay } from "@/lib/actions/closing";
import { voidBill } from "@/lib/actions/void-bill";
import {
  ensureTestUser,
  cleanupTestData,
  createTestBill,
} from "./helpers";

const RUN = Boolean(process.env.SHOPLEDGER_TEST_DATABASE_URL);
// Fixed past day so the bill is always closable; late-night UTC = next day in PKT-aware code paths.
const DAY = "2025-06-10";
const BILL_CREATED = new Date("2025-06-10T05:00:00.000Z"); // 10:00 PKT, same Karachi day

describe.skipIf(!RUN)("integration: void vs close race", () => {
  beforeAll(ensureTestUser);
  afterEach(cleanupTestData);

  it("concurrent void + close settle consistently (exactly one order wins)", async () => {
    const bill = await createTestBill({
      createdAt: BILL_CREATED,
      total: 1500,
      received: 1500,
      remaining: 0,
    });

    const [voidResult, closeResult] = await Promise.allSettled([
      voidBill({ billNo: bill.billNo, reason: "race test void" }),
      closeDay({ date: DAY, actualCash: 0 }),
    ]);

    const billRow = await prisma.bill.findUniqueOrThrow({
      where: { id: bill.id },
      select: { status: true },
    });
    const closing = await prisma.dailyClosing.findFirst({
      where: { date: new Date("2025-06-09T19:00:00.000Z") },
      select: { expectedCash: true, actualCash: true },
    });

    const voidOutcome =
      voidResult.status === "fulfilled" ? voidResult.value : null;
    const closeOutcome =
      closeResult.status === "fulfilled" ? closeResult.value : null;

    // One of these two consistent end states must hold:
    if (billRow.status === "VOIDED") {
      // Void won: close either didn't happen or excluded the voided bill.
      if (closing && closeOutcome?.ok) {
        expect(Number(closeOutcome.expectedCash)).toBe(0);
        expect(closing.expectedCash).toBe(0);
      }
      expect(voidOutcome?.ok).toBe(true);
    } else {
      // Close won: void must have been refused because the day got closed.
      expect(voidOutcome?.ok).toBe(false);
      if (voidOutcome && !voidOutcome.ok) {
        expect(voidOutcome.error).toMatch(/closed/i);
      }
      expect(closing).not.toBeNull();
      expect(closing!.expectedCash).toBe(1500);
    }
  });

  it("void after close is rejected and the closing total stays correct", async () => {
    const bill = await createTestBill({
      createdAt: BILL_CREATED,
      total: 2200,
      received: 2200,
      remaining: 0,
    });

    const closed = await closeDay({ date: DAY, actualCash: 2200 });
    expect(closed.ok).toBe(true);

    const voided = await voidBill({ billNo: bill.billNo, reason: "after close attempt" });
    expect(voided.ok).toBe(false);
    if (!voided.ok) expect(voided.error).toMatch(/closed/i);

    const billRow = await prisma.bill.findUniqueOrThrow({
      where: { id: bill.id },
      select: { status: true },
    });
    expect(billRow.status).toBe("ACTIVE");

    const closing = await prisma.dailyClosing.findFirstOrThrow({
      where: { date: new Date("2025-06-09T19:00:00.000Z") },
    });
    expect(closing.expectedCash).toBe(2200);
  });
});
