// Shared Asia/Karachi (business timezone) helpers + formatters.
// Pakistan uses a fixed UTC+05:00 offset (no DST in effect).

export const KARACHI_TIME_ZONE = "Asia/Karachi";
const KARACHI_OFFSET_MS = 5 * 60 * 60 * 1000; // UTC+5

const ymdDtf = new Intl.DateTimeFormat("en-CA", {
  timeZone: KARACHI_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const dateTimeDtf = new Intl.DateTimeFormat("en-GB", {
  timeZone: KARACHI_TIME_ZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

export function karachiDayParts(now: Date): { y: number; m: number; d: number } {
  const [y, m, d] = ymdDtf.format(now).split("-").map(Number);
  return { y, m, d };
}

/** UTC instant of 00:00 Karachi time for the given Karachi calendar day. */
export function karachiMidnightUTC(y: number, m: number, d: number): Date {
  // Karachi 00:00 == UTC 19:00 of the previous day. Date.UTC rolls overflow
  // days/months automatically, so d +/- n is safe.
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0) - KARACHI_OFFSET_MS);
}

const ymdRe = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Parse "yyyy-mm-dd" (as entered in <input type="date">) into Karachi day parts. */
export function parseYmd(value: string | undefined | null): {
  y: number;
  m: number;
  d: number;
} | null {
  if (!value) return null;
  const match = ymdRe.exec(value.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { y, m, d };
}

/** Format a Date as "01 Dec 2026, 04:35 PM" in Asia/Karachi. */
export function formatKarachiDateTime(date: Date): string {
  return dateTimeDtf.format(date);
}

/** Format a Date as "01 Dec 2026" in Asia/Karachi. */
export function formatKarachiDate(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: KARACHI_TIME_ZONE,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Rs. 1,234 */
export function formatRs(amount: number): string {
  return `Rs. ${Math.trunc(amount).toLocaleString("en-PK")}`;
}

/** "01 Dec" — short label for a Karachi civil day given as "yyyy-mm-dd". */
export function shortKarachiDayLabel(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  const [, y, m, d] = match;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), 12)));
}
