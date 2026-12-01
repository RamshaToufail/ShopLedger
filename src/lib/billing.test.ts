import { describe, expect, it } from "vitest";
import {
  computeSettlement,
  computeTotals,
  hasIncompleteOtherRow,
  toInt,
} from "./billing";

const base = {
  priceLow: 80,
  priceHigh: 120,
  fixedLowQty: 0,
  fixedHighQty: 0,
  otherItems: [] as { price: number; quantity: number }[],
};

describe("toInt", () => {
  it("truncates floats and clamps negatives/NaN", () => {
    expect(toInt(500.9)).toBe(500);
    expect(toInt(-50)).toBe(0);
    expect(toInt(NaN)).toBe(0);
    expect(toInt("250")).toBe(250);
    expect(toInt("abc")).toBe(0);
    expect(toInt(undefined)).toBe(0);
  });
});

describe("computeTotals", () => {
  it("computes fixed-price subtotals and grand total", () => {
    const t = computeTotals({ ...base, fixedLowQty: 3, fixedHighQty: 2 });
    expect(t.fixedLowSubtotal).toBe(240);
    expect(t.fixedHighSubtotal).toBe(240);
    expect(t.otherSubtotal).toBe(0);
    expect(t.total).toBe(480);
    expect(t.itemCount).toBe(5);
  });

  it("adds Other Price rows and ignores invalid ones", () => {
    const t = computeTotals({
      ...base,
      fixedLowQty: 1,
      otherItems: [
        { price: 150, quantity: 2 },
        { price: 0, quantity: 3 }, // incomplete -> ignored
        { price: 50, quantity: 0 }, // incomplete -> ignored
        { price: -20, quantity: 1 }, // invalid -> ignored
      ],
    });
    expect(t.otherSubtotal).toBe(300);
    expect(t.otherQty).toBe(2);
    expect(t.total).toBe(380);
    expect(t.itemCount).toBe(3);
  });

  it("respects custom prices from Settings (not hardcoded)", () => {
    const t = computeTotals({
      ...base,
      priceLow: 90,
      priceHigh: 150,
      fixedLowQty: 1,
      fixedHighQty: 1,
    });
    expect(t.total).toBe(240);
  });

  it("empty bill totals to 0", () => {
    const t = computeTotals(base);
    expect(t.total).toBe(0);
    expect(t.itemCount).toBe(0);
  });

  it("never produces floats", () => {
    const t = computeTotals({
      ...base,
      fixedLowQty: 3,
      otherItems: [{ price: 33.7, quantity: 3.9 }],
    });
    // 33.7 -> 33, 3.9 -> 3
    expect(t.otherSubtotal).toBe(99);
    expect(t.total).toBe(339);
    expect(Number.isInteger(t.total)).toBe(true);
  });
});

describe("computeSettlement", () => {
  it("exact payment: received = total, no change, no remaining", () => {
    const s = computeSettlement(330, 330);
    expect(s).toEqual({ tendered: 330, received: 330, remaining: 0, change: 0 });
  });

  it("overpayment: received capped at total, rest is change (not received)", () => {
    const s = computeSettlement(330, 500);
    expect(s.tendered).toBe(500);
    expect(s.received).toBe(330);
    expect(s.remaining).toBe(0);
    expect(s.change).toBe(170);
  });

  it("underpayment: remaining is what the customer still owes", () => {
    const s = computeSettlement(330, 200);
    expect(s.received).toBe(200);
    expect(s.remaining).toBe(130);
    expect(s.change).toBe(0);
  });

  it("zero tendered: received 0, remaining = total", () => {
    const s = computeSettlement(330, 0);
    expect(s.received).toBe(0);
    expect(s.remaining).toBe(330);
  });

  it("clamps negative and float tendered, received never exceeds total", () => {
    expect(computeSettlement(100, -500)).toEqual({
      tendered: 0,
      received: 0,
      remaining: 100,
      change: 0,
    });
    const s = computeSettlement(100, 250.9);
    expect(s.tendered).toBe(250);
    expect(s.received).toBe(100);
    expect(s.change).toBe(150);
  });

  it("received + remaining always equals total", () => {
    for (const tendered of [0, 1, 99, 100, 101, 10_000]) {
      const s = computeSettlement(100, tendered);
      expect(s.received + s.remaining).toBe(100);
    }
  });
});

describe("hasIncompleteOtherRow", () => {
  it("flags rows with only one field filled", () => {
    expect(hasIncompleteOtherRow([{ price: 50, quantity: 0 }])).toBe(true);
    expect(hasIncompleteOtherRow([{ price: 0, quantity: 2 }])).toBe(true);
    expect(hasIncompleteOtherRow([{ price: 50, quantity: 2 }])).toBe(false);
    expect(hasIncompleteOtherRow([{ price: 0, quantity: 0 }])).toBe(false);
    expect(hasIncompleteOtherRow([])).toBe(false);
  });
});
