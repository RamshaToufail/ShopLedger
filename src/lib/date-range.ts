// Date range computation for Sales History filters.
// All day boundaries are Asia/Karachi calendar days, returned as UTC Dates.

import {
  karachiDayParts,
  karachiMidnightUTC,
  parseYmd,
} from "./format";

export type SalesRangeKey = "today" | "yesterday" | "week" | "month" | "custom";

export const SALES_RANGE_KEYS: readonly SalesRangeKey[] = [
  "today",
  "yesterday",
  "week",
  "month",
  "custom",
] as const;

export function isSalesRangeKey(value: unknown): value is SalesRangeKey {
  return (
    typeof value === "string" &&
    (SALES_RANGE_KEYS as readonly string[]).includes(value)
  );
}

export type DateRange = { start: Date; end: Date };

export type CustomRangeInput = {
  from?: string | null;
  to?: string | null;
};

/**
 * Resolve a range key to a [start, end) UTC window.
 * `week` starts on Monday (Pakistani business convention) and includes today.
 * `custom` treats `from`/`to` (yyyy-mm-dd, Karachi calendar days) as inclusive.
 */
export function getSalesRange(
  key: SalesRangeKey,
  custom: CustomRangeInput = {},
  now: Date = new Date()
): DateRange {
  const { y, m, d } = karachiDayParts(now);

  switch (key) {
    case "today":
      return {
        start: karachiMidnightUTC(y, m, d),
        end: karachiMidnightUTC(y, m, d + 1),
      };

    case "yesterday":
      return {
        start: karachiMidnightUTC(y, m, d - 1),
        end: karachiMidnightUTC(y, m, d),
      };

    case "week": {
      // How many days since Monday (week starts Monday)?
      const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
      const sinceMonday = (weekday + 6) % 7;
      return {
        start: karachiMidnightUTC(y, m, d - sinceMonday),
        end: karachiMidnightUTC(y, m, d + 1), // includes all of today
      };
    }

    case "month":
      return {
        start: karachiMidnightUTC(y, m, 1),
        end: karachiMidnightUTC(y, m + 1, 1),
      };

    case "custom": {
      const from = parseYmd(custom.from);
      const to = parseYmd(custom.to);
      const todayStart = karachiMidnightUTC(y, m, d);

      let start = from
        ? karachiMidnightUTC(from.y, from.m, from.d)
        : todayStart;
      let end = to
        ? karachiMidnightUTC(to.y, to.m, to.d + 1) // inclusive 'to'
        : karachiMidnightUTC(y, m, d + 1);

      // Guard against reversed input.
      if (start.getTime() > end.getTime()) {
        const swapStart = karachiMidnightUTC(to!.y, to!.m, to!.d);
        const swapEnd = karachiMidnightUTC(from!.y, from!.m, from!.d + 1);
        start = swapStart;
        end = swapEnd;
      }
      return { start, end };
    }
  }
}

/** "2026-12-01" in Asia/Karachi — used as the canonical Daily Closing day key. */
export function karachiDateKey(date: Date): string {
  const { y, m, d } = karachiDayParts(date);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Normalize a "yyyy-mm-dd" Karachi day key to the UTC instant that must be
 * stored in DailyClosing.date (Karachi calendar midnight). Returns null on bad input.
 */
export function closingDateFromYmd(value: string | undefined | null): Date | null {
  const parsed = parseYmd(value);
  if (!parsed) return null;
  return karachiMidnightUTC(parsed.y, parsed.m, parsed.d);
}

/** The normalized DailyClosing.date for the day containing `now` (Karachi). */
export function closingDateForToday(now: Date = new Date()): Date {
  const { y, m, d } = karachiDayParts(now);
  return karachiMidnightUTC(y, m, d);
}

/** Previous week (Mon–Sun) in Asia/Karachi, for the "This Week vs Last Week" chart. */
export function lastWeekRange(now: Date = new Date()): DateRange {
  const { y, m, d } = karachiDayParts(now);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
  const sinceMonday = (weekday + 6) % 7;
  const thisMonday = d - sinceMonday;
  return {
    start: karachiMidnightUTC(y, m, thisMonday - 7),
    end: karachiMidnightUTC(y, m, thisMonday),
  };
}

/**
 * 1st of the Karachi month through today (inclusive).
 * Used for the Reports "Monthly" tab — month-to-date, never into the future.
 */
export function monthToDateRange(now: Date = new Date()): DateRange {
  const { y, m, d } = karachiDayParts(now);
  return {
    start: karachiMidnightUTC(y, m, 1),
    end: karachiMidnightUTC(y, m, d + 1),
  };
}

/** "2026-12-01" for every Karachi calendar day in [start, end). Used to fill chart buckets. */
export function karachiDayKeysBetween(start: Date, end: Date): string[] {
  const keys: string[] = [];
  const cursor = new Date(start.getTime());
  while (cursor.getTime() < end.getTime()) {
    keys.push(karachiDateKey(cursor));
    cursor.setTime(cursor.getTime() + 24 * 60 * 60 * 1000);
  }
  return keys;
}
