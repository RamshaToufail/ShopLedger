// Resolves the Reports period from URL search params. Pure — shared by the
// Reports page and the CSV export route so both always agree.
//
// Rules:
//   daily   = today (Asia/Karachi)
//   weekly  = this week, Monday..today (Asia/Karachi)
//   monthly = month-to-date: 1st of this Karachi month .. today (default tab)
//   custom  = ?from=yyyy-mm-dd&to=yyyy-mm-dd (inclusive, clamped to today)

import {
  getSalesRange,
  karachiDateKey,
  monthToDateRange,
} from "./date-range";
import { KARACHI_TIME_ZONE } from "./format";

export type ReportTab = "daily" | "weekly" | "monthly" | "custom";

export const REPORT_TABS: readonly ReportTab[] = [
  "daily",
  "weekly",
  "monthly",
  "custom",
] as const;

export type ResolvedPeriod = {
  tab: ReportTab;
  /** Inclusive-exclusive UTC window, Karachi day boundaries. */
  start: Date;
  end: Date;
  fromYmd: string;
  toYmd: string;
  /** e.g. "Daily Report — 02 Dec 2026" */
  label: string;
  /** Number of Karachi days in the period. */
  dayCount: number;
};

const YMD = /^\d{4}-\d{2}-\d{2}$/;

function first(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

const dayDtf = new Intl.DateTimeFormat("en-GB", {
  timeZone: KARACHI_TIME_ZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const monthDtf = new Intl.DateTimeFormat("en-GB", {
  timeZone: KARACHI_TIME_ZONE,
  month: "long",
  year: "numeric",
});

const shortDtf = new Intl.DateTimeFormat("en-GB", {
  timeZone: KARACHI_TIME_ZONE,
  day: "2-digit",
  month: "short",
});

export function resolveReportPeriod(
  searchParams: Record<string, string | string[] | undefined>,
  now: Date = new Date(),
): ResolvedPeriod {
  const rawTab = first(searchParams.tab);
  const tab: ReportTab = (REPORT_TABS as readonly string[]).includes(rawTab)
    ? (rawTab as ReportTab)
    : "monthly";

  const todayKey = karachiDateKey(now);

  let start: Date;
  let end: Date;
  let label: string;

  if (tab === "daily") {
    ({ start, end } = getSalesRange("today", {}, now));
    label = `Daily Report — ${dayDtf.format(now)}`;
  } else if (tab === "weekly") {
    ({ start, end } = getSalesRange("week", {}, now));
    const lastDay = new Date(end.getTime() - 24 * 60 * 60 * 1000);
    label = `Weekly Report — This Week (${shortDtf.format(start)} – ${shortDtf.format(lastDay)})`;
  } else if (tab === "monthly") {
    ({ start, end } = monthToDateRange(now));
    const lastDay = new Date(end.getTime() - 24 * 60 * 60 * 1000);
    label = `Monthly Report — ${monthDtf.format(now)} (1 – ${shortDtf.format(lastDay)})`;
  } else {
    // custom
    let from = first(searchParams.from);
    let to = first(searchParams.to);
    if (!YMD.test(from)) from = todayKey;
    if (!YMD.test(to)) to = todayKey;
    // Never into the future — clamp to today (Karachi day keys compare fine as strings).
    if (from > todayKey) from = todayKey;
    if (to > todayKey) to = todayKey;
    ({ start, end } = getSalesRange("custom", { from, to }, now));
    const fromLabel = dayDtf.format(new Date(`${from}T00:00:00.000Z`));
    const toLabel = dayDtf.format(new Date(`${to}T00:00:00.000Z`));
    label = `Custom Report — ${fromLabel} to ${toLabel}`;
  }

  const dayCount = Math.max(
    1,
    Math.round((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)),
  );

  return {
    tab,
    start,
    end,
    fromYmd: karachiDateKey(start),
    toYmd: karachiDateKey(new Date(end.getTime() - 24 * 60 * 60 * 1000)),
    label,
    dayCount,
  };
}
