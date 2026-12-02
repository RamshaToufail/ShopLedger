import { describe, expect, it } from "vitest";
import {
  expectedCashForDay,
  paidSoFar,
  remainingFor,
  sumPayments,
} from "./payments";

describe("sumPayments / paidSoFar / remainingFor", () => {
  it("sums integer payments", () => {
    expect(sumPayments([{ amount: 100 }, { amount: 250 }, { amount: 10 }])).toBe(360);
    expect(sumPayments([])).toBe(0);
    expect(sumPayments([{ amount: 10.9 } as never])).toBe(10);
  });

  it("paidSoFar = initial received + later payments", () => {
    expect(
      paidSoFar({ total: 1000, received: 300, payments: [{ amount: 200 }] })
    ).toBe(500);
  });

  it("remaining = total - paid so far, clamped at 0", () => {
    expect(
      remainingFor({ total: 1000, received: 300, payments: [{ amount: 200 }] })
    ).toBe(500);
    // Overpayment can't push remaining negative
    expect(
      remainingFor({ total: 100, received: 100, payments: [{ amount: 50 }] })
    ).toBe(0);
  });

  it("partial payments reduce remaining step by step", () => {
    const bill = { total: 500, received: 100, payments: [] as { amount: number }[] };
    expect(remainingFor(bill)).toBe(400);
    bill.payments.push({ amount: 150 });
    expect(remainingFor(bill)).toBe(250);
    bill.payments.push({ amount: 250 });
    expect(remainingFor(bill)).toBe(0);
    expect(paidSoFar(bill)).toBe(500);
  });
});

describe("expectedCashForDay", () => {
  it("counts only ACTIVE bills of the day", () => {
    const result = expectedCashForDay(
      [
        { total: 1000, received: 1000, payments: [], status: "ACTIVE" },
        { total: 500, received: 250, payments: [], status: "ACTIVE" },
        { total: 900, received: 900, payments: [], status: "VOIDED" },
      ],
      []
    );
    expect(result).toEqual({
      billsCount: 2,
      totalSales: 1500,
      cashFromBills: 1250,
      cashFromPayments: 0,
      expectedCash: 1250,
    });
  });

  it("expected cash = initial received + payments paid that day (ACTIVE bills only)", () => {
    const result = expectedCashForDay(
      [{ total: 1000, received: 400, payments: [], status: "ACTIVE" }],
      [
        { amount: 100, billStatus: "ACTIVE" }, // paid today against active bill
        { amount: 50, billStatus: "ACTIVE" }, // another active-bill payment
        { amount: 900, billStatus: "VOIDED" }, // voided bill -> excluded
      ]
    );
    expect(result.cashFromBills).toBe(400);
    expect(result.cashFromPayments).toBe(150);
    expect(result.expectedCash).toBe(550);
  });

  it("payments made today against an OLD bill still count as cash", () => {
    // billsOfDay is today's CREATED bills; paymentsPaidOnDay is ALL payments today,
    // including those settling older udhaar.
    const result = expectedCashForDay(
      [{ total: 330, received: 330, payments: [], status: "ACTIVE" }],
      [{ amount: 480, billStatus: "ACTIVE" }] // old bill, paid today
    );
    expect(result.expectedCash).toBe(810);
  });

  it("a voided bill's initial received does not count", () => {
    const result = expectedCashForDay(
      [
        { total: 500, received: 500, payments: [], status: "VOIDED" },
        { total: 200, received: 100, payments: [], status: "ACTIVE" },
      ],
      []
    );
    expect(result.expectedCash).toBe(100);
    expect(result.totalSales).toBe(200);
    expect(result.billsCount).toBe(1);
  });

  it("empty day closes to zero", () => {
    expect(expectedCashForDay([], [])).toEqual({
      billsCount: 0,
      totalSales: 0,
      cashFromBills: 0,
      cashFromPayments: 0,
      expectedCash: 0,
    });
  });
});
