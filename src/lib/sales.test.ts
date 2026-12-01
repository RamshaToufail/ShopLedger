import { describe, expect, it } from "vitest";
import { summarizeSales } from "./sales";

describe("summarizeSales", () => {
  it("sums totals and counts bills", () => {
    const s = summarizeSales([
      { total: 330, received: 330, remaining: 0 },
      { total: 480, received: 200, remaining: 280 },
      { total: 120, received: 0, remaining: 120 },
    ]);
    expect(s).toEqual({
      totalSale: 930,
      totalReceived: 530,
      totalRemaining: 400,
      totalBills: 3,
    });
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
    const s = summarizeSales([{ total: 100.9, received: 99.5, remaining: 1.4 }]);
    expect(s.totalSale).toBe(100);
    expect(s.totalReceived).toBe(99);
    expect(s.totalRemaining).toBe(1);
  });
});
