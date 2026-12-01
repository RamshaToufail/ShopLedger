import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  FileQuestion,
  Info,
} from "lucide-react";
import { BillStatus, type Bill, type BillItem } from "@prisma/client";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getSalesRange } from "@/lib/date-range";
import { formatKarachiDateTime, formatRs } from "@/lib/format";
import { Receipt, type ReceiptItem } from "@/components/receipt/receipt";
import { PrintButton } from "@/components/receipt/print-button";

export const metadata: Metadata = { title: "Bill Details — Shop Ledger" };

export default async function BillDetailsPage({
  params,
}: {
  params: Promise<{ billNo: string }>;
}) {
  const session = await requireUser();
  const { billNo: billNoParam } = await params;
  const billNo = Number.parseInt(billNoParam, 10);

  // 1) Not a number -> clean "not found" panel (not a bare 404).
  if (!Number.isFinite(billNo)) {
    return <BillNotFound />;
  }

  type BillWithRelations = Bill & {
    items: BillItem[];
    createdBy: { name: string };
  };
  let bill: BillWithRelations | null = null;
  try {
    bill = await prisma.bill.findUnique({
      where: { billNo },
      include: {
        items: { orderBy: { id: "asc" } },
        createdBy: { select: { name: true } },
      },
    });
  } catch (error) {
    console.error("Bill Details: database query failed", error);
    return (
      <div className="mx-auto w-full max-w-md rounded-3xl border border-red-200 bg-red-50 p-8 text-center">
        <p className="text-lg font-extrabold text-red-800">
          Could not load this bill
        </p>
        <p className="mt-2 text-sm text-red-700">
          Database is unreachable. Check DATABASE_URL and try again.
        </p>
        <Link
          href="/sales-history"
          className="mt-4 inline-flex h-12 items-center gap-2 rounded-xl bg-brand-600 px-6 font-bold text-white hover:bg-brand-700"
        >
          <ArrowLeft className="h-5 w-5" />
          Sales History
        </Link>
      </div>
    );
  }

  if (!bill) {
    return <BillNotFound />;
  }

  // 2) Cashiers may only open today's bills (server-side enforcement).
  if (session.role === "CASHIER") {
    const { start, end } = getSalesRange("today");
    if (bill.createdAt < start || bill.createdAt >= end) {
      redirect("/sales-history");
    }
  }

  const setting = await prisma.setting.findUnique({ where: { id: 1 } });
  const shopName = setting?.shopName ?? "Shop Ledger";
  const address = setting?.address ?? null;
  const phone = setting?.phone ?? null;
  const footer = setting?.receiptFooter ?? "Thank You!";
  const paperWidthMm = setting?.paperWidthMm ?? 80;

  const voided = bill.status === BillStatus.VOIDED;

  const receiptItems: ReceiptItem[] = bill.items.map((item) => ({
    description:
      item.type === "OTHER" ? "Other Price" : `Rs. ${item.price} Item`,
    quantity: item.quantity,
    subtotal: item.subtotal,
  }));

  const infoRows: { label: string; value: React.ReactNode }[] = [
    { label: "Bill Number", value: `#${bill.billNo}` },
    { label: "Date & Time", value: formatKarachiDateTime(bill.createdAt) },
    { label: "Total", value: formatRs(bill.total) },
    { label: "Received", value: formatRs(bill.received) },
    {
      label: "Remaining",
      value: (
        <span
          className={
            bill.remaining > 0
              ? "font-extrabold text-red-600"
              : "font-extrabold text-emerald-600"
          }
        >
          {formatRs(bill.remaining)}
        </span>
      ),
    },
    { label: "Created By", value: bill.createdBy.name },
  ];
  if (bill.customerName) {
    infoRows.push({ label: "Customer", value: bill.customerName });
  }
  if (bill.customerPhone) {
    infoRows.push({ label: "Customer Phone", value: bill.customerPhone });
  }

  const receiptProps = {
    shopName,
    address,
    phone,
    footer,
    paperWidthMm,
    billNo: bill.billNo,
    createdAt: bill.createdAt,
    items: receiptItems,
    total: bill.total,
    received: bill.received,
    remaining: bill.remaining,
    customerName: bill.customerName,
    customerPhone: bill.customerPhone,
  };

  return (
    <div className="mx-auto w-full max-w-6xl">
      {/* Everything screen-only is hidden when printing */}
      <div className="print:hidden">
        {/* Back link + actions */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/sales-history"
            className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-600 transition hover:border-brand-600 hover:text-brand-700"
          >
            <ArrowLeft className="h-5 w-5" />
            Sales History
          </Link>
          <PrintButton className="h-12 px-5 text-base" />
        </div>

        {voided && (
          <div className="mb-4 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3">
            <Ban className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <p className="font-extrabold text-red-800">This bill is VOIDED</p>
              {bill.voidReason && (
                <p className="text-sm font-medium text-red-700">
                  Reason: {bill.voidReason}
                </p>
              )}
              <p className="text-xs font-medium text-red-700/80">
                Voided bills are excluded from all totals and reports.
              </p>
            </div>
          </div>
        )}

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)] lg:gap-6">
          {/* Receipt preview (screen) */}
          <div className="rounded-3xl border border-slate-200 bg-slate-200/60 p-4 shadow-sm sm:p-8">
            <p className="mb-3 text-center text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
              Receipt Preview
            </p>
            <div className="mx-auto w-fit max-w-full overflow-x-auto rounded-xl bg-white shadow-md">
              <Receipt {...receiptProps} />
            </div>
          </div>

          {/* Bill Information panel */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="mb-3 flex items-center gap-2 text-base font-extrabold uppercase tracking-wide text-slate-500">
              <Info className="h-5 w-5" />
              Bill Information
            </h2>
            <dl className="divide-y divide-slate-100">
              {infoRows.map((row) => (
                <div
                  key={row.label}
                  className="flex items-baseline justify-between gap-4 py-3"
                >
                  <dt className="text-sm font-semibold text-slate-500">
                    {row.label}
                  </dt>
                  <dd className="text-right text-sm font-bold tabular-nums text-navy-900">
                    {row.value}
                  </dd>
                </div>
              ))}
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-sm font-semibold text-slate-500">Status</dt>
                <dd>
                  {voided ? (
                    <span className="rounded-full bg-red-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-red-700 ring-1 ring-red-200">
                      Voided
                    </span>
                  ) : (
                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-200">
                      Active
                    </span>
                  )}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>

      {/* Print-only: the receipt and nothing else */}
      <div className="hidden print:block">
        <Receipt {...receiptProps} />
      </div>
    </div>
  );
}

function BillNotFound() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4 rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-sm">
      <FileQuestion className="h-14 w-14 text-slate-300" strokeWidth={1.5} />
      <h2 className="text-2xl font-extrabold text-navy-900">Bill not found</h2>
      <p className="text-sm text-slate-500">
        This bill number does not exist. The number might be mis-typed.
      </p>
      <Link
        href="/sales-history"
        className="flex h-12 items-center gap-2 rounded-xl bg-brand-600 px-6 font-bold text-white hover:bg-brand-700"
      >
        <ArrowLeft className="h-5 w-5" />
        Back to Sales History
      </Link>
    </div>
  );
}
