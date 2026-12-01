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
