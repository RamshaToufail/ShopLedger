import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Inbox,
  Receipt,
  Wallet,
} from "lucide-react";
import { BillStatus } from "@prisma/client";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getSalesRange, isSalesRangeKey, type SalesRangeKey } from "@/lib/date-range";
import { formatKarachiDateTime, formatRs } from "@/lib/format";
import { summarizeSales } from "@/lib/sales";
import { SalesHistoryFilters } from "@/components/sales-history/filter-bar";

export const metadata: Metadata = { title: "Sales History — Shop Ledger" };

const PAGE_SIZE = 20;

function first(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

export default async function SalesHistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireUser();
  const sp = await searchParams;

  const isCashier = session.role === "CASHIER";

  // Cashiers are locked to Today — enforced server-side regardless of URL.
  const rawRange = first(sp.range);
  const range: SalesRangeKey = isCashier
    ? "today"
    : isSalesRangeKey(rawRange)
      ? rawRange
      : "today";
  const from = first(sp.from);
  const to = first(sp.to);
  const q = first(sp.q).trim();
  const parsedPage = Number.parseInt(first(sp.page), 10);
  const requestedPage =
    Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const { start, end } = getSalesRange(range, { from, to });
  let dbError: string | null = null;

  // Bill-number search: digits only. A non-numeric query matches nothing.
  const qIsDigits = /^\d+$/.test(q);
  const billNo = qIsDigits ? Number.parseInt(q, 10) : null;
  const searchFilter =
    q === "" ? {} : { billNo: billNo ?? -1 }; // -1 = impossible match

  const dateFilter = { createdAt: { gte: start, lt: end } };
  const tableWhere = { ...dateFilter, ...searchFilter };
  const summaryWhere = { ...tableWhere, status: BillStatus.ACTIVE };

  // Summary = ACTIVE bills only; paid-so-far aware (initial received + later payments).
  let summary = {
    totalSale: 0,
    totalReceived: 0,
    totalRemaining: 0,
    totalBills: 0,
  };
  let totalCount = 0;
  try {
    // A shop does at most a few thousand bills per filter window — fine to sum in code
    // (keeps the math identical to the tested summarizeSales helper).
    const [activeBills, count] = await Promise.all([
      prisma.bill.findMany({
        where: summaryWhere,
        select: {
          total: true,
          received: true,
          remaining: true,
          payments: { select: { amount: true } },
        },
      }),
      prisma.bill.count({ where: tableWhere }),
    ]);
    summary = summarizeSales(activeBills);
    totalCount = count;
  } catch (error) {
    console.error("Sales History: database query failed", error);
    dbError =
      "Could not load bills from the database. Check your DATABASE_URL and that the database is reachable.";
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);

  let bills: {
    billNo: number;
    createdAt: Date;
    total: number;
    received: number;
    remaining: number;
    status: BillStatus;
    createdBy: { name: string };
  }[] = [];
  if (!dbError) {
    try {
      bills = await prisma.bill.findMany({
        where: tableWhere,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          billNo: true,
          createdAt: true,
          total: true,
          received: true,
          remaining: true,
          status: true,
          createdBy: { select: { name: true } },
        },
      });
    } catch (error) {
      console.error("Sales History: bill list query failed", error);
      dbError =
        "Could not load bills from the database. Check your DATABASE_URL and that the database is reachable.";
      bills = [];
    }
  }

  const totalSale = summary.totalSale;
  const totalReceived = summary.totalReceived;
  const totalRemaining = summary.totalRemaining;
  const totalBills = summary.totalBills;

  // Preserve filters in pagination links.
  const buildPageHref = (targetPage: number) => {
    const params = new URLSearchParams();
    params.set("range", range);
    if (range === "custom") {
      if (from) params.set("from", from);
      if (to) params.set("to", to);
    }
    if (q) params.set("q", q);
    params.set("page", String(targetPage));
    return `/sales-history?${params.toString()}`;
  };

  const cards = [
    {
      label: "Total Sale",
      value: formatRs(totalSale),
      icon: Banknote,
      chip: "bg-blue-100 text-brand-700",
      card: "bg-blue-50",
    },
    {
      label: "Total Received",
      value: formatRs(totalReceived),
      icon: Wallet,
      chip: "bg-emerald-100 text-emerald-700",
      card: "bg-emerald-50",
    },
    {
      label: "Remaining",
      value: formatRs(totalRemaining),
      icon: Clock3,
      chip: "bg-red-100 text-red-700",
      card: "bg-red-50",
    },
    {
      label: "Total Bills",
      value: String(totalBills),
      icon: Receipt,
      chip: "bg-violet-100 text-violet-700",
      card: "bg-violet-50",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4">
      {/* Summary cards (ACTIVE bills only) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className={`flex items-center gap-3 rounded-2xl border border-slate-200 p-4 shadow-sm sm:gap-4 sm:p-5 ${card.card}`}
            >
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl sm:h-14 sm:w-14 ${card.chip}`}
              >
                <Icon className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={2} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 sm:text-xs">
                  {card.label}
                </p>
                <p className="truncate text-lg font-black tabular-nums text-navy-900 sm:text-2xl">
                  {card.value}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters */}
      <Suspense
        fallback={
          <div className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        }
      >
        <SalesHistoryFilters
          q={q}
          range={range}
          from={from}
          to={to}
          isCashier={isCashier}
        />
      </Suspense>

      {q !== "" && !qIsDigits && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-800">
          Search matches bill number only — enter digits (e.g. 1033).
        </p>
      )}

      {dbError && (
        <p
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-800"
        >
          {dbError}
        </p>
      )}

      {/* Table card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-6">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500">
            Bills
          </h2>
          <p className="text-xs font-semibold tabular-nums text-slate-400">
            {totalCount} bill{totalCount === 1 ? "" : "s"} found
          </p>
        </div>

        {bills.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
            <Inbox className="h-12 w-12 text-slate-300" strokeWidth={1.5} />
            <p className="text-lg font-bold text-navy-900">No bills found</p>
            <p className="max-w-sm text-sm text-slate-500">
              {q
                ? `No bill #${q} in this date range.`
                : "No bills match this filter — try changing the date range or the search."}
            </p>
            <Link
              href="/sales-history"
              className="mt-1 flex h-11 items-center rounded-xl border-2 border-brand-600 px-5 text-sm font-extrabold text-brand-700 hover:bg-blue-50"
            >
              Back to today
            </Link>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-[680px] w-full text-sm sm:text-base">
                <thead>
                  <tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs">
                    <th className="px-4 py-3 sm:px-6">Bill #</th>
                    <th className="px-4 py-3">Date &amp; Time</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Received</th>
                    <th className="px-4 py-3 text-right">Remaining</th>
                    <th className="px-4 py-3 text-right sm:px-6">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bills.map((bill) => {
                    const voided = bill.status === BillStatus.VOIDED;
                    return (
                      <tr
                        key={bill.billNo}
                        className={`transition-colors hover:bg-slate-50 ${
                          voided ? "opacity-60" : ""
                        }`}
                      >
                        <td className="px-4 py-3 font-extrabold tabular-nums text-navy-900 sm:px-6">
                          <span className="flex items-center gap-2">
                            #{bill.billNo}
                            {voided && (
                              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-red-700 ring-1 ring-red-200">
                                Voided
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-600">
                          {formatKarachiDateTime(bill.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums text-navy-900">
                          {formatRs(bill.total)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums text-emerald-700">
                          {formatRs(bill.received)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-extrabold tabular-nums ${
                            bill.remaining > 0
                              ? "text-red-600"
                              : "text-emerald-600"
                          }`}
                        >
                          {formatRs(bill.remaining)}
                        </td>
                        <td className="px-4 py-3 text-right sm:px-6">
                          <Link
                            href={`/sales-history/${bill.billNo}`}
                            className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-slate-50 px-4 text-sm font-bold text-brand-700 transition hover:border-brand-600 hover:bg-blue-50"
                          >
                            View
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:px-6">
              <Link
                href={buildPageHref(Math.max(1, page - 1))}
                aria-disabled={page <= 1}
                tabIndex={page <= 1 ? -1 : 0}
                className={`flex h-11 items-center gap-1 rounded-xl border border-slate-200 px-3 text-sm font-bold sm:px-4 ${
                  page <= 1
                    ? "pointer-events-none text-slate-300"
                    : "text-slate-600 hover:border-brand-600 hover:text-brand-700"
                }`}
              >
                <ChevronLeft className="h-5 w-5" />
                <span className="hidden sm:inline">Prev</span>
              </Link>
              <p className="text-sm font-bold tabular-nums text-slate-500">
                Page {page} of {totalPages}
              </p>
              <Link
                href={buildPageHref(Math.min(totalPages, page + 1))}
                aria-disabled={page >= totalPages}
                tabIndex={page >= totalPages ? -1 : 0}
                className={`flex h-11 items-center gap-1 rounded-xl border border-slate-200 px-3 text-sm font-bold sm:px-4 ${
                  page >= totalPages
                    ? "pointer-events-none text-slate-300"
                    : "text-slate-600 hover:border-brand-600 hover:text-brand-700"
                }`}
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight className="h-5 w-5" />
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
