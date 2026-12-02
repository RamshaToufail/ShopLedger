// Pure report/chart math — no Prisma, shared by server components,
// client charts and vitest. All money is integer rupees; percentages are
// rounded to whole numbers and only used for display.

export const KARACHI_OFFSET_LABEL = "Asia/Karachi (UTC+5)";

/** Percentage change from `previous` to `current`, rounded. null when previous is 0 (hide the badge). */
export function changePercent(current: number, previous: number): number | null {
  const cur = Math.trunc(current);
  const prev = Math.trunc(previous);
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev === 0) return null;
  return Math.round(((cur - prev) / Math.abs(prev)) * 100);
}

/* ------------------------------------------------------------------ */
/* Day buckets (for Sales Trend / Top Days)                           */
/* ------------------------------------------------------------------ */

export type DailyBucket = {
  /** "yyyy-mm-dd" (Karachi calendar day) */
  day: string;
  sales: number;
  received: number;
  bills: number;
};

export type RawDayRow = {
  day: string;
  sales?: number | null;
  received?: number | null;
  bills?: number | null;
};

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Fill every Karachi day in [fromYmd, toYmd] inclusive; missing days become zeros. */
export function fillDailyBuckets(
  rows: readonly RawDayRow[],
  fromYmd: string,
  toYmd: string,
): DailyBucket[] {
  const byDay = new Map<string, RawDayRow>();
  for (const row of rows ?? []) byDay.set(row.day, row);

  const from = YMD.exec(fromYmd);
  const to = YMD.exec(toYmd);
  if (!from || !to) return [];

  const out: DailyBucket[] = [];
  let cursor = Date.UTC(Number(from[1]), Number(from[2]) - 1, Number(from[3]));
  const end = Date.UTC(Number(to[1]), Number(to[2]) - 1, Number(to[3]));
  // Hard cap to avoid pathological loops (about 10 years).
  for (let i = 0; cursor <= end && i < 4000; i += 1) {
    const key = new Date(cursor).toISOString().slice(0, 10);
    const row = byDay.get(key);
    out.push({
      day: key,
      sales: Math.trunc(row?.sales ?? 0),
      received: Math.trunc(row?.received ?? 0),
      bills: Math.trunc(row?.bills ?? 0),
    });
    cursor += 24 * 60 * 60 * 1000;
  }
  return out;
}

/** Add payments made ON each day into the daily received line. */
export function mergePaymentsIntoDaily(
  days: readonly DailyBucket[],
  payments: readonly { day: string; amount: number }[],
): DailyBucket[] {
  const byDay = new Map<string, number>();
  for (const row of payments ?? []) {
    byDay.set(row.day, (byDay.get(row.day) ?? 0) + Math.trunc(row.amount));
  }
  return days.map((d) => ({ ...d, received: d.received + (byDay.get(d.day) ?? 0) }));
}

export type RawHourRow = { hour: number; sales?: number | null; received?: number | null; bills?: number | null };

export type HourlyBucket = { hour: number; sales: number; received: number; bills: number };

/** Always returns exactly 24 slots (0..23). */
export function fillHourlyBuckets(rows: readonly RawHourRow[]): HourlyBucket[] {
  const byHour = new Map<number, RawHourRow>();
  for (const row of rows ?? []) {
    const hour = Math.trunc(Number(row.hour));
    if (Number.isFinite(hour) && hour >= 0 && hour <= 23) byHour.set(hour, row);
  }
  return Array.from({ length: 24 }, (_, hour) => {
    const row = byHour.get(hour);
    return {
      hour,
      sales: Math.trunc(row?.sales ?? 0),
      received: Math.trunc(row?.received ?? 0),
      bills: Math.trunc(row?.bills ?? 0),
    };
  });
}

/** Add payments made WITHIN each hour into the hourly received line. */
export function mergePaymentsIntoHourly(
  hours: readonly HourlyBucket[],
  payments: readonly { hour: number; amount: number }[],
): HourlyBucket[] {
  const byHour = new Map<number, number>();
  for (const row of payments ?? []) {
    const hour = Math.trunc(Number(row.hour));
    byHour.set(hour, (byHour.get(hour) ?? 0) + Math.trunc(row.amount));
  }
  return hours.map((h) => ({ ...h, received: h.received + (byHour.get(h.hour) ?? 0) }));
}

/* ------------------------------------------------------------------ */
/* Item breakdown (Rs. 80 / Rs. 120 / Other)                          */
/* ------------------------------------------------------------------ */

export type ItemTypeKey = "FIXED_80" | "FIXED_120" | "OTHER";

export type RawItemGroup = {
  type: ItemTypeKey;
  quantity?: number | null;
  amount?: number | null;
};

export type ItemBreakdownEntry = {
  quantity: number;
  amount: number;
  /** Share of total rupees in the period, 0–100 (1 decimal). */
  share: number;
};

export type ItemBreakdown = {
  fixed80: ItemBreakdownEntry;
  fixed120: ItemBreakdownEntry;
  other: ItemBreakdownEntry;
  totalQuantity: number;
  totalAmount: number;
};

export function computeItemBreakdown(rows: readonly RawItemGroup[]): ItemBreakdown {
  const byType = new Map<ItemTypeKey, { quantity: number; amount: number }>();
  for (const row of rows ?? []) {
    const current = byType.get(row.type) ?? { quantity: 0, amount: 0 };
    current.quantity += Math.trunc(row.quantity ?? 0);
    current.amount += Math.trunc(row.amount ?? 0);
    byType.set(row.type, current);
  }

  const fixed80 = byType.get("FIXED_80") ?? { quantity: 0, amount: 0 };
  const fixed120 = byType.get("FIXED_120") ?? { quantity: 0, amount: 0 };
  const other = byType.get("OTHER") ?? { quantity: 0, amount: 0 };
  const totalQuantity = fixed80.quantity + fixed120.quantity + other.quantity;
  const totalAmount = fixed80.amount + fixed120.amount + other.amount;

  const withShare = (value: { quantity: number; amount: number }): ItemBreakdownEntry => ({
    quantity: value.quantity,
    amount: value.amount,
    share: totalAmount > 0 ? Math.round((value.amount / totalAmount) * 1000) / 10 : 0,
  });

  return {
    fixed80: withShare(fixed80),
    fixed120: withShare(fixed120),
    other: withShare(other),
    totalQuantity,
    totalAmount,
  };
}

/* ------------------------------------------------------------------ */
/* Top days                                                           */
/* ------------------------------------------------------------------ */

/** Top N days by sales from FILLED buckets (skips zero days). */
export function topDaysBySales(
  days: readonly DailyBucket[],
  count = 5,
): DailyBucket[] {
  return [...days]
    .filter((d) => d.sales > 0 || d.bills > 0)
    .sort((a, b) => b.sales - a.sales || a.day.localeCompare(b.day))
    .slice(0, Math.max(0, count));
}

/* ------------------------------------------------------------------ */
/* CSV export (UTF-8 BOM so Excel renders Urdu correctly)             */
/* ------------------------------------------------------------------ */

export type CsvBillRow = {
  billNo: number;
  /** Pre-formatted "dd MMM yyyy, hh:mm AM/PM" (Asia/Karachi) */
  dateTime: string;
  total: number;
  received: number;
  remaining: number;
  status: string;
  customerName: string | null;
  customerPhone: string | null;
};

export const CSV_BOM = "\uFEFF";

// Text cells that start with = + - @ (or tab/CR) are formula-injection vectors
// when the CSV is opened in Excel/Sheets: the cell is evaluated as a formula.
// Prefix such values with a single quote (the standard spreadsheet escape).
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function csvEscape(value: string): string {
  const safe = FORMULA_PREFIX.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildBillsCsv(rows: readonly CsvBillRow[]): string {
  const header =
    "Bill No,Date & Time,Total (Rs.),Received (Rs.),Remaining (Rs.),Status,Customer,Phone";
  const lines = rows.map((row) =>
    [
      String(Math.trunc(row.billNo)),
      csvEscape(row.dateTime),
      String(Math.trunc(row.total)),
      String(Math.trunc(row.received)),
      String(Math.trunc(row.remaining)),
      csvEscape(row.status),
      csvEscape(row.customerName ?? ""),
      csvEscape(row.customerPhone ?? ""),
    ].join(","),
  );
  // Excel needs the BOM to render UTF-8 (Urdu names) correctly.
  return CSV_BOM + [header, ...lines].join("\r\n") + "\r\n";
}
