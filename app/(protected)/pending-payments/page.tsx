import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { HandCoins, Inbox, UserRound } from "lucide-react";
import { BillStatus } from "@prisma/client";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { paidSoFar } from "@/lib/payments";
import { formatKarachiDateTime, formatRs } from "@/lib/format";
import { ReceivePaymentButton } from "@/components/payments/receive-payment-dialog";
import { PendingPaymentsSearch } from "@/components/payments/pending-search";

export const metadata: Metadata = { title: "Pending Payments — Shop Ledger" };

function first(value: string | string[] | undefined): string {
  return typeof value === "string" ? value : "";
}

export default async function PendingPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireUser();
  const sp = await searchParams;
  const q = first(sp.q).trim();

  // Search: bill number (digits), or customer name / phone (partial, case-insensitive)
  const qIsDigits = /^\d+$/.test(q);
  const searchFilter =
    q === ""
      ? {}
      : qIsDigits
        ? {
            OR: [
              { billNo: Number.parseInt(q, 10) },
              { customerName: { contains: q, mode: "insensitive" as const } },
              { customerPhone: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {
            OR: [
              { customerName: { contains: q, mode: "insensitive" as const } },
              { customerPhone: { contains: q, mode: "insensitive" as const } },
            ],
          };

  const pendingWhere = {
    status: BillStatus.ACTIVE,
    remaining: { gt: 0 },
    ...searchFilter,
  };

  let setting: {
    shopName: string;
    address: string | null;
    phone: string | null;
    receiptFooter: string;
    paperWidthMm: number;
  } = {
    shopName: "Shop Ledger",
    address: null,
    phone: null,
    receiptFooter: "Thank You!",
    paperWidthMm: 80,
  };
  let dbError: string | null = null;
  let bills: {
    billNo: number;
    createdAt: Date;
    customerName: string | null;
    customerPhone: string | null;
    total: number;
    received: number;
    remaining: number;
    payments: { amount: number }[];
  }[] = [];

  try {
    setting =
      (await prisma.setting.findUnique({ where: { id: 1 } })) ?? setting;
    bills = await prisma.bill.findMany({
      where: pendingWhere,
      orderBy: { createdAt: "asc" }, // oldest first
      select: {
        billNo: true,
        createdAt: true,
        customerName: true,
        customerPhone: true,
        total: true,
        received: true,
        remaining: true,
        payments: { select: { amount: true } },
      },
    });
  } catch (error) {
    console.error("Pending Payments: database query failed", error);
    dbError =
      "Could not load pending payments from the database. Check your DATABASE_URL and that the database is reachable.";
  }

  const totalPending = bills.reduce((sum, bill) => sum + bill.remaining, 0);
  const shopInfo = {
    shopName: setting.shopName,
    address: setting.address,
    phone: setting.phone,
    receiptFooter: setting.receiptFooter,
    paperWidthMm: setting.paperWidthMm,
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 print:hidden">
      {/* Total pending card */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-red-200 bg-red-50 p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-100 text-red-600">
            <HandCoins className="h-8 w-8" strokeWidth={2} />
          </div>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-widest text-red-700/80">
              Total Pending
            </p>
            <p className="text-3xl font-black tabular-nums text-red-700 sm:text-4xl">
              {formatRs(totalPending)}
            </p>
          </div>
        </div>
        <p className="max-w-[220px] text-right text-xs font-semibold leading-snug text-red-800/80">
          {bills.length} bill{bills.length === 1 ? "" : "s"} with udhaar
          {q ? " (matching your search)" : ""}
        </p>
      </div>

      {dbError && (
        <p
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-800"
        >
          {dbError}
        </p>
      )}

      {/* Search */}
      <Suspense
        fallback={
          <div className="h-14 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        }
      >
        <PendingPaymentsSearch q={q} />
      </Suspense>

      {/* List */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 sm:px-6">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-slate-500">
            Udhaar / Pending
          </h2>
          <p className="text-xs font-semibold text-slate-400">
            Oldest first · {bills.length} shown
          </p>
        </div>

        {bills.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <Inbox className="h-12 w-12 text-slate-300" strokeWidth={1.5} />
            <p className="text-lg font-bold text-navy-900">
              {q ? "No pending bill matches your search" : "No pending payments"}
            </p>
            <p className="max-w-sm text-sm text-slate-500">
              {q
                ? "Try a different name, phone or bill number."
                : "Every bill is settled — nothing outstanding."}
            </p>
            {q && (
              <Link
                href="/pending-payments"
                className="mt-1 flex h-11 items-center rounded-xl border-2 border-brand-600 px-5 text-sm font-extrabold text-brand-700 hover:bg-blue-50"
              >
                Clear search
              </Link>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[760px] w-full text-sm sm:text-base">
              <thead>
                <tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500 sm:text-xs">
                  <th className="px-4 py-3 sm:px-6">Bill # / Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Paid So Far</th>
                  <th className="px-4 py-3 text-right">Remaining</th>
                  <th className="px-4 py-3 text-right sm:px-6">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bills.map((bill) => (
                  <tr
                    key={bill.billNo}
                    className="transition-colors hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 sm:px-6">
                      <Link
                        href={`/sales-history/${bill.billNo}`}
                        className="font-extrabold tabular-nums text-brand-700 hover:underline"
                      >
                        #{bill.billNo}
                      </Link>
                      <span className="block text-xs font-medium text-slate-500">
                        {formatKarachiDateTime(bill.createdAt)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-1.5 font-semibold text-navy-900">
                        <UserRound className="h-4 w-4 shrink-0 text-slate-400" />
                        {bill.customerName ?? "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium tabular-nums text-slate-600">
                      {bill.customerPhone ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-navy-900">
                      {formatRs(bill.total)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums text-emerald-700">
                      {formatRs(paidSoFar(bill))}
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold tabular-nums text-red-600">
                      {formatRs(bill.remaining)}
                    </td>
                    <td className="px-4 py-3 text-right sm:px-6">
                      <ReceivePaymentButton
                        bill={{
                          billNo: bill.billNo,
                          customerName: bill.customerName,
                          customerPhone: bill.customerPhone,
                          total: bill.total,
                          paidSoFar: paidSoFar(bill),
                          remaining: bill.remaining,
                        }}
                        shop={shopInfo}
                        receivedByName={session.name}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
