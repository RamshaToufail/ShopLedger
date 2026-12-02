import { describe, expect, it } from "vitest";
import { summarizeSales } from "./sales";

describe("summarizeSales", () => {
  it("sums totals and counts bills", () => {
    const s = summarizeSales([
      { total: 330, received: 330, payments: [] },
      { total: 480, received: 200, payments: [{ amount: 150 }] },
      { total: 120, received: 0, payments: [] },
    ]);
    expect(s).toEqual({
      totalSale: 930,
      totalReceived: 680, // 330 + (200 + 150) + 0
      totalRemaining: 250, // 480-350 + 120
      totalBills: 3,
    });
  });

  it("remaining follows partial payments until fully paid", () => {
    const bills = [{ total: 500, received: 0, payments: [{ amount: 100 }] }];
    expect(summarizeSales(bills).totalRemaining).toBe(400);
    bills[0].payments.push({ amount: 400 });
    expect(summarizeSales(bills).totalRemaining).toBe(0);
  });

  it("returns zeros for an empty list", () => {
    expect(summarizeSales([])).toEqual({
      totalSale: 0,
      totalReceived: 0,
      totalRemaining: 0,
      totalBills: 0,
    });
  });

  it("truncates float garbage instead of propagating it", () => {
    const s = summarizeSales([
      { total: 100.9, received: 99.5, payments: [{ amount: 0.9 }] },
    ]);
    expect(s.totalSale).toBe(100);
    expect(s.totalReceived).toBe(99); // 99 + 0
    expect(s.totalRemaining).toBe(1); // 100 - 99
  });
});
