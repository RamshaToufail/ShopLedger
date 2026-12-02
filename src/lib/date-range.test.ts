import { describe, expect, it } from "vitest";
import {
  closingDateFromYmd,
  closingDateForToday,
  getSalesRange,
  isSalesRangeKey,
  karachiDateKey,
  lastWeekRange,
  monthToDateRange,
  karachiDayKeysBetween,
} from "./date-range";
import { formatKarachiDateTime, karachiDayParts } from "./format";

// 2026-12-01 13:00 Karachi == 08:00 UTC (a Tuesday)
const NOW = new Date("2026-12-01T08:00:00.000Z");

describe("karachiDayParts", () => {
  it("uses the Karachi calendar day, not the UTC day", () => {
    // 2026-12-01 20:30 UTC == 2026-12-02 01:30 Karachi
    const parts = karachiDayParts(new Date("2026-12-01T20:30:00.000Z"));
    expect(parts).toEqual({ y: 2026, m: 12, d: 2 });
  });
});

describe("getSalesRange", () => {
  it("today = Karachi midnight to next Karachi midnight", () => {
    const { start, end } = getSalesRange("today", {}, NOW);
    expect(start.toISOString()).toBe("2026-11-30T19:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-01T19:00:00.000Z");
  });

  it("yesterday is the previous Karachi day", () => {
    const { start, end } = getSalesRange("yesterday", {}, NOW);
    expect(start.toISOString()).toBe("2026-11-29T19:00:00.000Z");
    expect(end.toISOString()).toBe("2026-11-30T19:00:00.000Z");
  });

  it("week starts on Monday and includes today", () => {
    // 2026-12-01 is a Tuesday, so the week starts Monday 2026-11-30.
    const { start, end } = getSalesRange("week", {}, NOW);
    expect(start.toISOString()).toBe("2026-11-29T19:00:00.000Z"); // Mon 00:00 PKT
    expect(end.toISOString()).toBe("2026-12-01T19:00:00.000Z"); // Tue 24:00 PKT
  });

  it("month = 1st of the Karachi month to the 1st of next month", () => {
    const { start, end } = getSalesRange("month", {}, NOW);
    expect(start.toISOString()).toBe("2026-11-30T19:00:00.000Z"); // Dec 1 00:00 PKT
    expect(end.toISOString()).toBe("2026-12-31T19:00:00.000Z"); // Jan 1 00:00 PKT
  });

  it("custom range is inclusive of the 'to' day", () => {
    const { start, end } = getSalesRange(
      "custom",
      { from: "2026-11-20", to: "2026-11-25" },
      NOW
    );
    expect(start.toISOString()).toBe("2026-11-19T19:00:00.000Z");
    expect(end.toISOString()).toBe("2026-11-25T19:00:00.000Z"); // Nov 26 00:00 PKT
  });

  it("custom range with only from defaults 'to' to today", () => {
    const { start, end } = getSalesRange("custom", { from: "2026-11-28" }, NOW);
    expect(start.toISOString()).toBe("2026-11-27T19:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-01T19:00:00.000Z");
  });

  it("custom range swaps reversed from/to instead of going empty", () => {
    const { start, end } = getSalesRange(
      "custom",
      { from: "2026-11-25", to: "2026-11-20" },
      NOW
    );
    expect(start.getTime()).toBeLessThan(end.getTime());
  });

  it("handles month boundaries (Karachi month, not UTC month)", () => {
    // 2026-12-31 20:30 UTC == 2027-01-01 01:30 Karachi -> already January
    const now = new Date("2026-12-31T20:30:00.000Z");
    const { start, end } = getSalesRange("month", {}, now);
    expect(start.toISOString()).toBe("2026-12-31T19:00:00.000Z"); // Jan 1 00:00 PKT
    expect(end.toISOString()).toBe("2027-01-31T19:00:00.000Z"); // Feb 1 00:00 PKT
  });
});

describe("isSalesRangeKey", () => {
  it("accepts known keys and rejects junk", () => {
    expect(isSalesRangeKey("today")).toBe(true);
    expect(isSalesRangeKey("custom")).toBe(true);
    expect(isSalesRangeKey("fortnight")).toBe(false);
    expect(isSalesRangeKey(undefined)).toBe(false);
  });
});

describe("formatKarachiDateTime", () => {
  it("renders in en-GB with Karachi time", () => {
    // 2026-11-30T11:05Z == 16:05 Karachi
    const out = formatKarachiDateTime(new Date("2026-11-30T11:05:00.000Z"));
    expect(out).toContain("04:05 pm");
    expect(out).toContain("30 Nov 2026");
  });
});

describe("closing helpers", () => {
  it("karachiDateKey renders the Karachi calendar day", () => {
    // 2026-11-30T19:30Z == 2026-12-01 00:30 Karachi
    expect(karachiDateKey(new Date("2026-11-30T19:30:00.000Z"))).toBe("2026-12-01");
  });

  it("closingDateFromYmd stores Karachi midnight as a UTC instant", () => {
    const d = closingDateFromYmd("2026-12-01");
    expect(d?.toISOString()).toBe("2026-11-30T19:00:00.000Z");
    expect(closingDateFromYmd("junk")).toBeNull();
    expect(closingDateFromYmd("2026-13-40")).toBeNull();
  });

  it("closingDateForToday normalizes to Karachi midnight", () => {
    expect(closingDateForToday(NOW).toISOString()).toBe("2026-11-30T19:00:00.000Z");
  });
});

describe("lastWeekRange", () => {
  it("returns last Mon–Sun relative to this week (Karachi)", () => {
    // 2026-12-01 is a Tuesday (UTC). Karachi same day.
    const now = new Date(Date.UTC(2026, 11, 1, 10, 0, 0));
    const { start, end } = lastWeekRange(now);
    // This week's Monday (Karachi) = 2026-11-30; last week = Nov 23..Nov 30
    expect(start.toISOString()).toBe("2026-11-22T19:00:00.000Z"); // Nov 23 00:00 PKT = Nov 22 19:00 UTC
    expect(end.toISOString()).toBe("2026-11-29T19:00:00.000Z");   // Nov 30 00:00 PKT
  });
});

describe("monthToDateRange", () => {
  it("spans the 1st of the Karachi month through today", () => {
    const now = new Date(Date.UTC(2026, 11, 31, 20, 0, 0)); // Jan 1 2027 01:00 PKT
    const { start, end } = monthToDateRange(now);
    expect(start.toISOString()).toBe("2026-12-31T19:00:00.000Z"); // Jan 1 00:00 PKT
    expect(end.toISOString()).toBe("2027-01-01T19:00:00.000Z");   // Jan 2 00:00 PKT
  });
  it("for a mid-month 'now' it starts on the 1st (Karachi)", () => {
    const now = new Date(Date.UTC(2026, 11, 15, 10, 0, 0)); // Dec 15 2026 15:00 PKT
    const { start, end } = monthToDateRange(now);
    expect(start.toISOString()).toBe("2026-11-30T19:00:00.000Z"); // Dec 1 00:00 PKT
    expect(end.toISOString()).toBe("2026-12-15T19:00:00.000Z");   // Dec 16 00:00 PKT
  });
});

describe("karachiDayKeysBetween", () => {
  it("lists Karachi calendar days in the window", () => {
    const start = new Date(Date.UTC(2026, 11, 1, 3, 0, 0));  // Dec 1 08:00 PKT
    const end = new Date(Date.UTC(2026, 11, 3, 4, 0, 0));    // Dec 3 09:00 PKT
    expect(karachiDayKeysBetween(start, end)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
    ]);
  });
});
