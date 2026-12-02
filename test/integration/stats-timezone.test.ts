// Integration test for audit fix 1: Karachi day/hour bucketing must be
// session-timezone independent. Runs against SHOPLEDGER_TEST_DATABASE_URL.
import {
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
} from "vitest";
import {
  getDailyRows,
  getHourlyRows,
  getPaymentsByDay,
  getPaymentsByHour,
} from "@/lib/stats";
import { prisma } from "./prisma-test-client";
import { TEST_USER_ID, cleanupTestData, createTestBill, ensureTestUser } from "./helpers";

const RUN = Boolean(process.env.SHOPLEDGER_TEST_DATABASE_URL);

describe.skipIf(!RUN)("integration: Karachi day/hour bucketing", () => {
  beforeAll(ensureTestUser);
  afterEach(cleanupTestData);

  it("bill at 2026-06-15 00:30 PKT lands in 2025-06-15, not the UTC day", async () => {
    await createTestBill({
      createdAt: new Date("2025-06-14T19:30:00.000Z"),
      total: 4827,
      received: 4827,
      remaining: 0,
    });
    const rows = await getDailyRows(
      new Date("2025-06-14T00:00:00.000Z"),
      new Date("2025-06-18T00:00:00.000Z"),
    );
    expect(rows.find((r) => r.day === "2025-06-15")?.sales).toBe(4827);
    expect(rows.find((r) => r.day === "2025-06-14")?.sales ?? 0).toBe(0);
  });

  it("bill at 2025-06-16 12:00 PKT lands in hour 12, not hour 2", async () => {
    await createTestBill({
      createdAt: new Date("2025-06-16T07:00:00.000Z"),
      total: 91337,
      received: 0,
      remaining: 91337,
    });
    const rows = await getHourlyRows(
      new Date("2025-06-16T00:00:00.000Z"),
      new Date("2025-06-17T00:00:00.000Z"),
    );
    expect(rows.find((r) => r.hour === 12)?.sales).toBe(91337);
    const others = rows
      .filter((r) => r.hour !== 12)
      .reduce((sum, r) => sum + r.sales, 0);
    expect(others).toBe(0);
  });

  it("payments are bucketed by payment Karachi day and hour", async () => {
    const bill = await createTestBill({
      createdAt: new Date("2025-06-16T07:00:00.000Z"),
      total: 5000,
      received: 1000,
      remaining: 4000,
    });
    await prisma.payment.create({
      data: {
        billId: bill.id,
        amount: 777,
        paidAt: new Date("2025-06-16T09:30:00.000Z"), // 2025-06-16 14:30 PKT
        receivedById: TEST_USER_ID,
      },
    });
    const byDay = await getPaymentsByDay(
      new Date("2025-06-16T00:00:00.000Z"),
      new Date("2025-06-18T00:00:00.000Z"),
    );
    expect(byDay.find((r) => r.day === "2025-06-16")?.amount).toBe(777);
    const byHour = await getPaymentsByHour(
      new Date("2025-06-16T00:00:00.000Z"),
      new Date("2025-06-17T00:00:00.000Z"),
    );
    expect(byHour.find((r) => r.hour === 14)?.amount).toBe(777);
  });
});
