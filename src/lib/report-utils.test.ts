import { describe, expect, it } from "vitest";
import {
  buildBillsCsv,
  CSV_BOM,
  changePercent,
  computeItemBreakdown,
  fillDailyBuckets,
  fillHourlyBuckets,
  mergePaymentsIntoDaily,
  mergePaymentsIntoHourly,
  topDaysBySales,
} from "./report-utils";
import { resolveReportPeriod } from "./report-period";

describe("changePercent", () => {
  it("computes rounded up/down percentages", () => {
    expect(changePercent(112, 100)).toBe(12);
    expect(changePercent(90, 100)).toBe(-10);
    expect(changePercent(100, 100)).toBe(0);
  });

  it("returns null when previous is 0 (percentage must not be shown)", () => {
    expect(changePercent(500, 0)).toBeNull();
    expect(changePercent(0, 0)).toBeNull();
  });

  it("handles big roundings deterministically", () => {
    expect(changePercent(1234, 1000)).toBe(23);
    expect(changePercent(999, 1000)).toBe(-0);
  });
});

describe("fillDailyBuckets", () => {
  it("fills every Karachi day inclusive with zeros for missing rows", () => {
    const rows = [{ day: "2026-12-01", sales: 330, received: 330, bills: 2 }];
    const out = fillDailyBuckets(rows, "2026-11-30", "2026-12-02");
    expect(out.map((d) => d.day)).toEqual([
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
    ]);
    expect(out[0]).toEqual({ day: "2026-11-30", sales: 0, received: 0, bills: 0 });
    expect(out[1].sales).toBe(330);
    expect(out[2].bills).toBe(0);
  });

  it("returns [] for bad input instead of looping forever", () => {
    expect(fillDailyBuckets([], "junk", "2026-12-02")).toEqual([]);
  });
});

describe("mergePaymentsIntoDaily / mergePaymentsIntoHourly", () => {
  it("adds payments paid on each day into received", () => {
    const days = fillDailyBuckets(
      [{ day: "2026-12-01", sales: 1000, received: 400, bills: 1 }],
      "2026-12-01",
      "2026-12-01",
    );
    const merged = mergePaymentsIntoDaily(days, [
      { day: "2026-12-01", amount: 150 },
      { day: "2026-12-01", amount: 50 },
    ]);
    expect(merged[0].received).toBe(600);
    expect(merged[0].sales).toBe(1000);
  });

  it("hourly merge lands on the right hour slot", () => {
    const hours = fillHourlyBuckets([{ hour: 14, sales: 500, received: 500, bills: 3 }]);
    expect(hours).toHaveLength(24);
    expect(hours[13].sales).toBe(0);
    const merged = mergePaymentsIntoHourly(hours, [{ hour: 13, amount: 70 }]);
    expect(merged[13].received).toBe(70);
    expect(merged[14].received).toBe(500);
  });
});

describe("computeItemBreakdown", () => {
  it("computes quantities, amounts and rupee shares", () => {
    const result = computeItemBreakdown([
      { type: "FIXED_80", quantity: 10, amount: 800 },
      { type: "FIXED_120", quantity: 5, amount: 600 },
      { type: "OTHER", quantity: 2, amount: 300 },
    ]);
    expect(result.totalQuantity).toBe(17);
    expect(result.totalAmount).toBe(1700);
    expect(result.fixed80).toEqual({ quantity: 10, amount: 800, share: 47.1 });
    expect(result.fixed120).toEqual({ quantity: 5, amount: 600, share: 35.3 });
    expect(result.other).toEqual({ quantity: 2, amount: 300, share: 17.6 });
  });

  it("merges duplicate types and tolerates missing types", () => {
    const result = computeItemBreakdown([
      { type: "FIXED_80", quantity: 1, amount: 80 },
      { type: "FIXED_80", quantity: 2, amount: 160 },
    ]);
    expect(result.fixed80.quantity).toBe(3);
    expect(result.fixed80.amount).toBe(240);
    expect(result.fixed80.share).toBe(100);
    expect(result.fixed120.amount).toBe(0);
    expect(result.other.quantity).toBe(0);
  });

  it("all-zero input yields zero shares (no NaN)", () => {
    const result = computeItemBreakdown([]);
    expect(result.totalAmount).toBe(0);
    expect(result.fixed80.share).toBe(0);
  });
});

describe("topDaysBySales", () => {
  it("returns at most N non-zero days, highest sales first", () => {
    const days = [
      { day: "2026-12-01", sales: 100, received: 100, bills: 1 },
      { day: "2026-12-02", sales: 900, received: 900, bills: 4 },
      { day: "2026-12-03", sales: 0, received: 0, bills: 0 },
      { day: "2026-12-04", sales: 500, received: 500, bills: 2 },
      { day: "2026-12-05", sales: 300, received: 300, bills: 1 },
      { day: "2026-12-06", sales: 200, received: 200, bills: 1 },
      { day: "2026-12-07", sales: 100, received: 100, bills: 1 },
    ];
    const top = topDaysBySales(days, 3);
    expect(top.map((d) => d.day)).toEqual([
      "2026-12-02",
      "2026-12-04",
      "2026-12-05",
    ]);
  });

  it("ignores empty days entirely", () => {
    expect(topDaysBySales([], 5)).toEqual([]);
  });
});

describe("buildBillsCsv", () => {
  it("starts with a UTF-8 BOM and uses CRLF line endings", () => {
    const csv = buildBillsCsv([
      {
        billNo: 7,
        dateTime: "02 Dec 2026, 10:52 AM",
        total: 1200,
        received: 1100,
        remaining: 100,
        status: "ACTIVE",
        customerName: "akhtar",
        customerPhone: "03001234567",
      },
    ]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain(CSV_BOM);
    expect(csv).toContain("\r\n");
    expect(csv).toContain('7,"02 Dec 2026, 10:52 AM",1200,1100,100,ACTIVE,akhtar,03001234567');
  });

  it("prefixes formula-injection values in text cells with a single quote", () => {
    const evil = ["=1+1", "+cmd", "-2+3", "@SUM(A1)", "\t=1", "\r=1"];
    for (const value of evil) {
      const csv = buildBillsCsv([
        {
          billNo: 1,
          dateTime: "02 Dec 2026, 10:52 AM",
          total: 100,
          received: 100,
          remaining: 0,
          status: "ACTIVE",
          customerName: value,
          customerPhone: "03001234567",
        },
      ]);
      // The dangerous cell must carry a single-quote prefix before the payload
      // (it may also be RFC-quoted when the payload contains CR).
      expect(csv).toContain(`'${value}`);
      // ... and the raw formula must not appear as a bare cell.
      expect(csv).not.toContain(`,${value},`);
    }
  });

  it("leaves ordinary text and all numeric fields untouched", () => {
    const csv = buildBillsCsv([
      {
        billNo: 9,
        dateTime: "02 Dec 2026, 10:52 AM",
        total: -500, // numbers pass through verbatim, never quoted/prefixed
        received: 0,
        remaining: -500,
        status: "ACTIVE",
        customerName: "akhtar",
        customerPhone: null,
      },
    ]);
    expect(csv).toContain("9,");
    expect(csv).toContain(",-500,");
    expect(csv).toContain(",akhtar,");
    expect(csv).not.toContain("'akhtar");
  });

  it("escapes commas, quotes and newlines in text fields", () => {
    const csv = buildBillsCsv([
      {
        billNo: 1,
        dateTime: "02 Dec 2026, 10:52 AM",
        total: 100,
        received: 100,
        remaining: 0,
        status: "ACTIVE",
        customerName: 'Khan "Bhai", shop',
        customerPhone: null,
      },
    ]);
    expect(csv).toContain('"Khan ""Bhai"", shop"');
    expect(csv.endsWith("\r\n")).toBe(true);
  });
});

describe("resolveReportPeriod", () => {
  const now = new Date(Date.UTC(2026, 11, 2, 10, 0, 0)); // 02 Dec 2026, 15:00 PKT

  it("defaults to monthly (month-to-date)", () => {
    const p = resolveReportPeriod({}, now);
    expect(p.tab).toBe("monthly");
    expect(p.fromYmd).toBe("2026-12-01");
    expect(p.toYmd).toBe("2026-12-02");
    expect(p.dayCount).toBe(2);
  });

  it("daily is exactly the Karachi day", () => {
    const p = resolveReportPeriod({ tab: "daily" }, now);
    expect(p.tab).toBe("daily");
    expect(p.fromYmd).toBe("2026-12-02");
    expect(p.toYmd).toBe("2026-12-02");
    expect(p.dayCount).toBe(1);
  });

  it("weekly starts on Monday", () => {
    const p = resolveReportPeriod({ tab: "weekly" }, now);
    expect(p.fromYmd).toBe("2026-11-30");
    expect(p.toYmd).toBe("2026-12-02");
  });

  it("custom clamps future dates to today and swaps reversed input", () => {
    const p = resolveReportPeriod({ tab: "custom", from: "2026-12-01", to: "2026-12-31" }, now);
    expect(p.toYmd).toBe("2026-12-02");
    const swapped = resolveReportPeriod({ tab: "custom", from: "2026-12-02", to: "2026-11-28" }, now);
    expect(swapped.fromYmd <= swapped.toYmd).toBe(true);
  });

  it("custom rejects garbage input", () => {
    const p = resolveReportPeriod({ tab: "custom", from: "abc", to: "def" }, now);
    expect(p.fromYmd).toBe("2026-12-02");
    expect(p.toYmd).toBe("2026-12-02");
  });
});
