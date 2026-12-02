import type { Metadata } from "next";
import Link from "next/link";
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  CalendarClock,
  CircleDollarSign,
  Download,
  Hourglass,
  Inbox,
  Receipt,
  ShoppingBag,
  TrendingUp,
  Package,
  Store,
  type LucideIcon,
} from "lucide-react";
import { requireRole } from "@/lib/session";
import { resolveReportPeriod, type ReportTab } from "@/lib/report-period";
import {
  getDailyRows,
  getHourlyRows,
  getItemBreakdownRows,
  getItemPriceSpreadRows,
  getPaymentsByDay,
  getPaymentsByHour,
  getPeriodStats,
} from "@/lib/stats";
import { getShopSettings } from "@/lib/settings";
import {
  computeItemBreakdown,
  fillDailyBuckets,
  fillHourlyBuckets,
  mergePaymentsIntoDaily,
  mergePaymentsIntoHourly,
  topDaysBySales,
  KARACHI_OFFSET_LABEL,
} from "@/lib/report-utils";
import { formatRs, shortKarachiDayLabel } from "@/lib/format";
import { TrendChart, HourlyChart } from "@/components/charts/report-charts";

export const metadata: Metadata = { title: "Reports — Shop Ledger" };

const TAB_META: { key: ReportTab; label: string; icon: LucideIcon }[] = [
  { key: "daily", label: "Daily", icon: CalendarClock },
  { key: "weekly", label: "Weekly", icon: CalendarDays },
  { key: "monthly", label: "Monthly", icon: CalendarRange },
  { key: "custom", label: "Custom", icon: BarChart3 },
];

const weekdayDayDtf = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "2-digit",
  month: "short",
  timeZone: "UTC",
});

function dayLabelWithWeekday(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  return weekdayDayDtf.format(
    new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12)),
  );
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireRole("OWNER");
  const sp = await searchParams;
  const period = resolveReportPeriod(sp);

  let dbError: string | null = null;
  let stats = {
    totalSale: 0,
    totalBills: 0,
    receivedInitial: 0,
    paymentsIn: 0,
    cashCollected: 0,
    remainingPeriod: 0,
  };
  let trendPoints: { label: string; sales: number; received: number }[] = [];
  let hourlyPoints: { label: string; sales: number; bills: number }[] = [];
  let breakdown = computeItemBreakdown([]);
  let topDays: { day: string; sales: number; bills: number }[] = [];
  let mixedPriceNote: string | null = null;
  // Never throws — returns defaults if the DB is down.
  const shop = await getShopSettings();
  const priceLow = shop.priceLow;
  const priceHigh = shop.priceHigh;

  try {
    const [
      statsRes,
      dailyRows,
      paymentsByDay,
      hourlyRows,
      paymentsByHour,
      itemRows,
      spreadRows,
    ] = await Promise.all([
      getPeriodStats(period.start, period.end),
      getDailyRows(period.start, period.end),
      getPaymentsByDay(period.start, period.end),
      getHourlyRows(period.start, period.end),
      getPaymentsByHour(period.start, period.end),
      getItemBreakdownRows(period.start, period.end),
      getItemPriceSpreadRows(period.start, period.end),
    ]);

    const lowPrices = [
      ...new Set(
        spreadRows
          .filter((row) => row.type === "FIXED_80")
          .map((row) => row.price),
      ),
    ].sort((a, b) => a - b);
    const highPrices = [
      ...new Set(
        spreadRows
          .filter((row) => row.type === "FIXED_120")
          .map((row) => row.price),
      ),
    ].sort((a, b) => a - b);
    mixedPriceNote =
      lowPrices.length > 1 || highPrices.length > 1
        ? [
            lowPrices.length > 1
              ? `Low-price category mein Rs. ${lowPrices.join(" / Rs. ")} — purani aur nayi price dono`
              : null,
            highPrices.length > 1
              ? `High-price category mein Rs. ${highPrices.join(" / Rs. ")} — purani aur nayi price dono`
              : null,
          ]
            .filter(Boolean)
            .join(" · ") +
          " (prices change hui hain is period mein — category totals mixed ho sakte hain)"
        : null;

    stats = statsRes;

    const dailyBuckets = mergePaymentsIntoDaily(
      fillDailyBuckets(dailyRows, period.fromYmd, period.toYmd),
      paymentsByDay,
    );
    const hourlyBuckets = mergePaymentsIntoHourly(
      fillHourlyBuckets(hourlyRows),
      paymentsByHour,
    );

    if (period.tab === "daily") {
      // Per-hour trend on the Daily tab.
      trendPoints = hourlyBuckets.map((h) => ({
        label: `${String(h.hour).padStart(2, "0")}:00`,
        sales: h.sales,
        received: h.received,
      }));
    } else {
      trendPoints = dailyBuckets.map((d) => ({
        label: shortKarachiDayLabel(d.day),
        sales: d.sales,
        received: d.received,
      }));
    }

    hourlyPoints = hourlyBuckets.map((h) => ({
      label: String(h.hour),
      sales: h.sales,
      bills: h.bills,
    }));

    breakdown = computeItemBreakdown(itemRows);
    topDays =
      period.dayCount > 1
        ? topDaysBySales(dailyBuckets, 5).map((d) => ({
            day: d.day,
            sales: d.sales,
            bills: d.bills,
          }))
        : [];
  } catch (error) {
    console.error("[reports] database query failed:", error);
    dbError =
      "Could not load report data from the database. Check your DATABASE_URL and that the database is reachable.";
  }

  const isEmpty = !dbError && stats.totalBills === 0;
  const todayYmd = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
  const exportHref = `/api/reports/export?tab=${period.tab}&from=${period.fromYmd}&to=${period.toYmd}`;
  const customHref = (key: ReportTab) =>
    key === "monthly" ? "/reports" : `/reports?tab=${key}`;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      {/* ---------- Header + export ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-black text-navy-900 sm:text-xl">
            {period.label}
          </h1>
          <p className="text-[11px] font-semibold text-slate-400">
            All times in {KARACHI_OFFSET_LABEL}
          </p>
        </div>
        {!isEmpty && (
          <a
            href={exportHref}
            download
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-extrabold uppercase tracking-wide text-navy-900 shadow-sm transition hover:border-brand-600 hover:text-brand-700"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </a>
        )}
      </div>

      {/* ---------- Tabs ---------- */}
      <div
        role="tablist"
        aria-label="Report period"
        className="flex flex-wrap gap-2"
      >
        {TAB_META.map(({ key, label, icon: Icon }) => {
          const active = period.tab === key;
          return (
            <Link
              key={key}
              role="tab"
              aria-selected={active}
              href={customHref(key)}
              className={`inline-flex h-11 items-center gap-2 rounded-full border px-5 text-sm font-bold transition ${
                active
                  ? "border-brand-600 bg-brand-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-600 hover:border-brand-600 hover:text-brand-700"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          );
        })}
      </div>

      {/* ---------- Custom range picker ---------- */}
      {period.tab === "custom" && (
        <form
          action="/reports"
          method="get"
          className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <input type="hidden" name="tab" value="custom" />
          <label className="flex flex-col gap-1 text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
            From
            <input
              type="date"
              name="from"
              defaultValue={period.fromYmd}
              max={period.toYmd}
              className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-navy-900"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
            To
            <input
              type="date"
              name="to"
              defaultValue={period.toYmd}
              max={todayYmd}
              className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-navy-900"
            />
          </label>
          <button
            type="submit"
            className="h-11 rounded-xl bg-navy-900 px-5 text-xs font-extrabold uppercase tracking-wide text-white transition hover:bg-navy-800"
          >
            Apply
          </button>
        </form>
      )}

      {dbError && (
        <p
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-800"
        >
          {dbError}
        </p>
      )}

      {/* ---------- Empty state ---------- */}
      {isEmpty && (
        <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center shadow-sm">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <Inbox className="h-8 w-8" />
          </div>
          <p className="text-base font-extrabold text-navy-900">
            Is period mein koi bill nahi bana
          </p>
          <p className="max-w-sm text-sm font-medium text-slate-500">
            {period.label.split("—")[0].trim()} ke liye abhi koi data nahi hai.
            Koi aur period chunein.
          </p>
          <Link
            href="/reports"
            className="mt-1 inline-flex h-11 items-center gap-2 rounded-xl bg-brand-600 px-5 text-xs font-extrabold uppercase tracking-wide text-white hover:bg-brand-700"
          >
            <CalendarRange className="h-4 w-4" />
            This month dekhein
          </Link>
        </div>
      )}

      {!dbError && !isEmpty && (
        <>
          {/* ---------- Summary cards ---------- */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <ReportCard
              label="Total Sales"
              value={formatRs(stats.totalSale)}
              icon={ShoppingBag}
              tone="blue"
            />
            <ReportCard
              label="Received"
              value={formatRs(stats.cashCollected)}
              icon={CircleDollarSign}
              tone="emerald"
            />
            <ReportCard
              label="Remaining (is period)"
              value={formatRs(stats.remainingPeriod)}
              icon={Hourglass}
              tone="amber"
            />
            <ReportCard
              label="Total Bills"
              value={String(stats.totalBills)}
              icon={Receipt}
              tone="slate"
            />
          </div>

          {/* ---------- Sales trend ---------- */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-extrabold uppercase tracking-wide text-slate-500">
                <TrendingUp className="h-5 w-5 text-brand-600" />
                Sales Trend
              </h2>
              <p className="text-[11px] font-semibold text-slate-400">
                {period.tab === "daily"
                  ? "Per hour, today (Asia/Karachi)"
                  : "Per day (Asia/Karachi)"}
              </p>
            </div>
            <TrendChart points={trendPoints} />
          </section>

          {/* ---------- Hourly rush hours ---------- */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold uppercase tracking-wide text-slate-500">
                Hourly Sales (rush hours)
              </h2>
              <p className="text-[11px] font-semibold text-slate-400">
                Bills ki quantity, 00–23 (Asia/Karachi)
              </p>
            </div>
            <HourlyChart points={hourlyPoints} />
          </section>

          <div className="grid items-start gap-4 lg:grid-cols-5">
            {/* ---------- Item breakdown ---------- */}
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-3">
              <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold uppercase tracking-wide text-slate-500">
                <Package className="h-5 w-5 text-brand-600" />
                Item Breakdown
              </h2>
              <div className="overflow-hidden rounded-2xl border border-slate-100">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-[10px] font-extrabold uppercase tracking-wide text-slate-500">
                      <th className="px-4 py-2.5">Type</th>
                      <th className="px-4 py-2.5 text-right">Units</th>
                      <th className="px-4 py-2.5 text-right">Rupees</th>
                      <th className="px-4 py-2.5 text-right">Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[
                      { label: `Rs. ${priceLow} items`, entry: breakdown.fixed80, bar: "bg-brand-600" },
                      { label: `Rs. ${priceHigh} items`, entry: breakdown.fixed120, bar: "bg-emerald-600" },
                      { label: "Other", entry: breakdown.other, bar: "bg-slate-400" },
                    ].map(({ label, entry, bar }) => (
                      <tr key={label} className="align-middle">
                        <td className="px-4 py-3">
                          <p className="font-extrabold text-navy-900">{label}</p>
                          <div className="mt-1.5 h-1.5 w-full max-w-40 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${bar}`}
                              style={{ width: `${Math.min(100, entry.share)}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums text-navy-900">
                          {entry.quantity.toLocaleString("en-PK")}
                        </td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums text-navy-900">
                          {formatRs(entry.amount)}
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold tabular-nums text-slate-600">
                          {entry.share.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-extrabold text-navy-900">
                      <td className="px-4 py-3">Total</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {breakdown.totalQuantity.toLocaleString("en-PK")}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatRs(breakdown.totalAmount)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">100.0%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              {mixedPriceNote && (
                <p
                  role="note"
                  className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold leading-snug text-amber-900"
                >
                  Price change note: {mixedPriceNote}
                </p>
              )}
            </section>

            {/* ---------- Top days ---------- */}
            {period.dayCount > 1 && (
              <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-2">
                <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold uppercase tracking-wide text-slate-500">
                  <Store className="h-5 w-5 text-brand-600" />
                  Top Days
                </h2>
                {topDays.length === 0 ? (
                  <p className="py-6 text-center text-sm font-medium text-slate-400">
                    Top days dikhane ke liye data nahi.
                  </p>
                ) : (
                  <ol className="space-y-2.5">
                    {topDays.map((day, index) => {
                      const maxSales = topDays[0]?.sales ?? 1;
                      const width = Math.max(4, Math.round((day.sales / maxSales) * 100));
                      return (
                        <li
                          key={day.day}
                          className="rounded-2xl border border-slate-100 bg-slate-50/60 px-4 py-2.5"
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
                              <span className="mr-1.5 text-brand-700">#{index + 1}</span>
                              {dayLabelWithWeekday(day.day)}
                            </p>
                            <p className="text-xs font-bold tabular-nums text-slate-400">
                              {day.bills} bill{day.bills === 1 ? "" : "s"}
                            </p>
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-brand-600"
                                style={{ width: `${width}%` }}
                              />
                            </div>
                            <p className="w-20 text-right text-xs font-black tabular-nums text-navy-900">
                              {formatRs(day.sales)}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const tones = {
  blue: "bg-blue-100 text-brand-700",
  emerald: "bg-emerald-100 text-emerald-700",
  amber: "bg-amber-100 text-amber-700",
  slate: "bg-slate-100 text-slate-600",
} as const;

function ReportCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  tone: keyof typeof tones;
}) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-center gap-2.5">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${tones[tone]}`}
        >
          <Icon className="h-6 w-6" strokeWidth={2} />
        </div>
        <p className="text-[10px] font-extrabold uppercase leading-tight tracking-wide text-slate-500">
          {label}
        </p>
      </div>
      <p className="mt-2 text-xl font-black tabular-nums text-navy-900 sm:text-2xl">
        {value}
      </p>
    </div>
  );
}
