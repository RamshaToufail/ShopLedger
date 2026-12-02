import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  ChevronRight,
  Coins,
  Hourglass,
  Lock,
  Plus,
  Receipt,
  ShoppingBag,
  type LucideIcon,
} from "lucide-react";
import { BillStatus } from "@prisma/client";
import { requireRole } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import {
  getSalesRange,
  karachiDateKey,
  closingDateForToday,
  lastWeekRange,
} from "@/lib/date-range";
import {
  getDailyRows,
  getPeriodStats,
  getRemainingAll,
  getRemainingBefore,
} from "@/lib/stats";
import { changePercent, fillDailyBuckets } from "@/lib/report-utils";
import { formatKarachiDateTime, formatRs } from "@/lib/format";
import { WeekCompareChart } from "@/components/charts/report-charts";

export const metadata: Metadata = { title: "Dashboard — Shop Ledger" };

const WEEK_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default async function DashboardPage() {
  await requireRole("OWNER");

  const today = getSalesRange("today");
  const yesterday = getSalesRange("yesterday");
  const thisWeek = getSalesRange("week");
  const lastWeek = lastWeekRange();
  const todayKey = karachiDateKey(new Date());
  const mondayKey = karachiDateKey(thisWeek.start);
  const sundayKey = karachiDateKey(new Date(thisWeek.end.getTime() - 24 * 60 * 60 * 1000));
  const lastMondayKey = karachiDateKey(lastWeek.start);
  const lastSundayKey = karachiDateKey(new Date(lastWeek.end.getTime() - 24 * 60 * 60 * 1000));

  let dbError: string | null = null;
  let todayStats = zeroPeriod();
  let yesterdayStats = zeroPeriod();
  let remainingNow = { remaining: 0, bills: 0 };
  let remainingYesterday = 0;
  let recentBills: {
    billNo: number;
    createdAt: Date;
    total: number;
    remaining: number;
    status: BillStatus;
  }[] = [];
  let todayClosed = false;
  let thisWeekSales: (number | null)[] = WEEK_LABELS.map(() => null);
  let thisWeekSalesFilled: number[] = WEEK_LABELS.map(() => 0);
  let lastWeekSales: number[] = WEEK_LABELS.map(() => 0);

  try {
    const [
      todayRes,
      yesterdayRes,
      remainingNowRes,
      remainingYesterdayRes,
      recentBillsRes,
      closingRes,
      thisWeekRows,
      lastWeekRows,
    ] = await Promise.all([
      getPeriodStats(today.start, today.end),
      getPeriodStats(yesterday.start, yesterday.end),
      getRemainingAll(),
      getRemainingBefore(today.start),
      prisma.bill.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          billNo: true,
          createdAt: true,
          total: true,
          remaining: true,
          status: true,
        },
      }),
      prisma.dailyClosing.findUnique({
        where: { date: closingDateForToday() },
        select: { id: true },
      }),
      getDailyRows(thisWeek.start, thisWeek.end),
      getDailyRows(lastWeek.start, lastWeek.end),
    ]);

    todayStats = todayRes;
    yesterdayStats = yesterdayRes;
    remainingNow = remainingNowRes;
    remainingYesterday = remainingYesterdayRes;
    recentBills = recentBillsRes;
    todayClosed = !!closingRes;

    const thisWeekBuckets = fillDailyBuckets(thisWeekRows, mondayKey, sundayKey);
    const lastWeekBuckets = fillDailyBuckets(lastWeekRows, lastMondayKey, lastSundayKey);
    thisWeekSales = thisWeekBuckets.map((bucket) =>
      bucket.day > todayKey ? null : bucket.sales,
    );
    thisWeekSalesFilled = thisWeekBuckets.map((bucket) => bucket.sales);
    lastWeekSales = lastWeekBuckets.map((bucket) => bucket.sales);
  } catch (error) {
    console.error("[dashboard] database query failed:", error);
    dbError =
      "Could not load dashboard data from the database. Check your DATABASE_URL and that the database is reachable.";
  }

  const todayChartPoints = WEEK_LABELS.map((label, index) => ({
    label,
    thisWeek: thisWeekSales[index],
    lastWeek: lastWeekSales[index] ?? 0,
  }));

  const salesChange = changePercent(todayStats.totalSale, yesterdayStats.totalSale);
  const billsChange = changePercent(todayStats.totalBills, yesterdayStats.totalBills);
  const receivedChange = changePercent(todayStats.cashCollected, yesterdayStats.cashCollected);
  const remainingChange = changePercent(remainingNow.remaining, remainingYesterday);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      {dbError && (
        <p
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-800"
        >
          {dbError}
        </p>
      )}

      {todayClosed && (
        <Link
          href="/daily-closing"
          className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-amber-800 hover:bg-amber-100"
        >
          <Lock className="h-4 w-4" />
          Aaj ka din close ho chuka hai
        </Link>
      )}

      {/* ---------- Summary cards ---------- */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard
          label="Today's Sales"
          value={formatRs(todayStats.totalSale)}
          icon={ShoppingBag}
          tone="blue"
          change={salesChange}
        />
        <StatCard
          label="Total Bills"
          value={String(todayStats.totalBills)}
          icon={Receipt}
          tone="emerald"
          change={billsChange}
        />
        <StatCard
          label="Received"
          value={formatRs(todayStats.cashCollected)}
          icon={Banknote}
          tone="amber"
          change={receivedChange}
        />
        <StatCard
          label="Remaining (udhaar)"
          value={formatRs(remainingNow.remaining)}
          icon={Hourglass}
          tone="rose"
          change={remainingChange}
          changeInverse
          hint="sab ACTIVE bills ka total"
        />
      </div>

      {/* ---------- Chart + Quick actions ---------- */}
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 lg:col-span-2">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold uppercase tracking-wide text-slate-500">
              Sales Overview
            </h2>
            <p className="text-[11px] font-semibold text-slate-400">
              This week vs last week (Mon–Sun, Karachi)
            </p>
          </div>
          <WeekCompareChart points={todayChartPoints} />
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="mb-3 text-base font-extrabold uppercase tracking-wide text-slate-500">
            Quick Actions
          </h2>
          <Link
            href="/new-bill"
            className="flex h-16 w-full touch-manipulation items-center justify-center gap-2 rounded-2xl bg-brand-600 text-xl font-black text-white transition hover:bg-brand-700 active:scale-[0.98]"
          >
            <Plus className="h-7 w-7" strokeWidth={3} />
            New Bill
          </Link>
          <Link
            href="/pending-payments"
            className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 transition hover:border-amber-300 hover:bg-amber-100"
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-200/70 text-amber-800">
                <Coins className="h-6 w-6" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold text-amber-900">
                  Pending Payments
                </p>
                <p className="text-xs font-semibold text-amber-800">
                  Collect udhaar — {remainingNow.bills} bill{remainingNow.bills === 1 ? "" : "s"}
                </p>
              </div>
            </div>
            <span className="flex shrink-0 items-center gap-1 text-sm font-black tabular-nums text-amber-900">
              {formatRs(remainingNow.remaining)}
              <ChevronRight className="h-4 w-4" />
            </span>
          </Link>
        </section>
      </div>

      {/* ---------- Recent bills ---------- */}
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500">
            Recent Bills
          </h2>
          <Link
            href="/sales-history"
            className="flex items-center gap-1 text-xs font-extrabold uppercase tracking-wide text-brand-700 hover:underline"
          >
            View all
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>
        {recentBills.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm font-medium text-slate-400">
            Abhi koi bill nahi bana.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recentBills.map((bill) => {
              const voided = bill.status === BillStatus.VOIDED;
              return (
                <li key={bill.billNo}>
                  <Link
                    href={`/sales-history/${bill.billNo}`}
                    className="flex items-center gap-4 px-5 py-3 transition hover:bg-slate-50"
                  >
                    <span className="w-16 shrink-0 font-extrabold tabular-nums text-brand-700">
                      #{bill.billNo}
                    </span>
                    <span className="hidden min-w-0 flex-1 text-xs font-medium text-slate-500 sm:block">
                      {formatKarachiDateTime(bill.createdAt)}
                    </span>
                    <span className="ml-auto font-bold tabular-nums text-navy-900">
                      {formatRs(bill.total)}
                    </span>
                    {voided ? (
                      <span className="rounded-full bg-red-100 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-red-700 ring-1 ring-red-200">
                        Voided
                      </span>
                    ) : bill.remaining > 0 ? (
                      <span className="rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-red-700 ring-1 ring-red-100">
                        {formatRs(bill.remaining)} udhaar
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-100">
                        Paid
                      </span>
                    )}
                    <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {thisWeekSalesFilled.every((v) => v === 0) && lastWeekSales.every((v) => v === 0) && (
        <p className="text-center text-[11px] font-semibold text-slate-400">
          Is week aur pichle week dono mein koi sale nahi — chart zero line par hai.
        </p>
      )}
    </div>
  );
}

function zeroPeriod() {
  return {
    totalSale: 0,
    totalBills: 0,
    receivedInitial: 0,
    paymentsIn: 0,
    cashCollected: 0,
    remainingPeriod: 0,
  };
}

/* ------------------------------------------------------------------ */
/* Local bits                                                          */
/* ------------------------------------------------------------------ */

const tones = {
  blue: "bg-blue-100 text-brand-700",
  emerald: "bg-emerald-100 text-emerald-700",
  amber: "bg-amber-100 text-amber-700",
  rose: "bg-rose-100 text-rose-600",
} as const;

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
  change,
  changeInverse = false,
  hint,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  tone: keyof typeof tones;
  change: number | null;
  /** For Remaining: a rise is bad news, so colors are inverted. */
  changeInverse?: boolean;
  hint?: string;
}) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-center gap-2.5">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${tones[tone]}`}
        >
          <Icon className="h-6 w-6" strokeWidth={2} />
        </div>
        <p className="text-[11px] font-extrabold uppercase leading-tight tracking-wide text-slate-500">
          {label}
        </p>
      </div>
      <p className="mt-2 text-2xl font-black tabular-nums text-navy-900 sm:text-3xl">
        {value}
      </p>
      <div className="mt-1 flex h-5 items-center gap-2">
        {change !== null ? (
          <ChangeBadge change={change} inverse={changeInverse} />
        ) : (
          <span className="text-[10px] font-semibold text-slate-400">
            {hint ?? "kal ka data nahi"}
          </span>
        )}
        {change !== null && hint && (
          <span className="hidden text-[10px] font-semibold text-slate-400 sm:inline">
            {hint}
          </span>
        )}
      </div>
    </div>
  );
}

function ChangeBadge({ change, inverse }: { change: number; inverse: boolean }) {
  const up = change > 0;
  const flat = change === 0;
  // For Remaining (inverse): rise = bad (red), fall = good (green)
  const good = flat ? true : inverse ? !up : up;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  const color = flat
    ? "text-slate-500"
    : good
      ? "text-emerald-600"
      : "text-red-500";
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-xs font-extrabold tabular-nums ${color}`}
      title="Kal ke muqable"
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={3} />
      {Math.abs(change)}%
      <span className="font-semibold text-slate-400">vs kal</span>
    </span>
  );
}
