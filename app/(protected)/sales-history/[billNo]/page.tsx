import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  FileQuestion,
  History,
  Info,
} from "lucide-react";
import { BillStatus, type Bill, type BillItem, type Payment } from "@prisma/client";
import { requireUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getSalesRange } from "@/lib/date-range";
import { formatKarachiDateTime, formatRs } from "@/lib/format";
import { paidSoFar } from "@/lib/payments";
import { Receipt, type ReceiptItem } from "@/components/receipt/receipt";
import { PrintButton } from "@/components/receipt/print-button";
import { ReceivePaymentButton } from "@/components/payments/receive-payment-dialog";
import { VoidBillButton } from "@/components/void-bill/void-bill-dialog";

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
    payments: (Payment & { receivedBy: { name: string } | null })[];
    createdBy: { name: string };
    voidedBy: { name: string } | null;
  };
  let bill: BillWithRelations | null = null;
  try {
    bill = await prisma.bill.findUnique({
      where: { billNo },
      include: {
        items: { orderBy: { id: "asc" } },
        payments: {
          orderBy: { paidAt: "asc" },
          include: { receivedBy: { select: { name: true } } },
        },
        createdBy: { select: { name: true } },
        voidedBy: { select: { name: true } },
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

  let settingValues = {
    shopName: "Shop Ledger",
    address: null as string | null,
    phone: null as string | null,
    receiptFooter: "Thank You!",
    paperWidthMm: 80,
  };
  try {
    const setting = await prisma.setting.findUnique({ where: { id: 1 } });
    if (setting) {
      settingValues = {
        shopName: setting.shopName,
        address: setting.address,
        phone: setting.phone,
        receiptFooter: setting.receiptFooter,
        paperWidthMm: setting.paperWidthMm,
      };
    }
  } catch {
    // Fall back to defaults — receipt still renders.
  }
  const shopInfo = settingValues;

  const voided = bill.status === BillStatus.VOIDED;
  const paidSoFarAmount = paidSoFar(bill);
  const paymentsCount = bill.payments.length;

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
      label: "Paid So Far",
      value: (
        <span className="text-emerald-700">
          {formatRs(paidSoFarAmount)}
          {paymentsCount > 0 && (
            <span className="ml-1 text-[11px] font-semibold text-slate-400">
              (incl. {paymentsCount} payment{paymentsCount === 1 ? "" : "s"})
            </span>
          )}
        </span>
      ),
    },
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
    shopName: shopInfo.shopName,
    address: shopInfo.address,
    phone: shopInfo.phone,
    footer: shopInfo.receiptFooter,
    paperWidthMm: shopInfo.paperWidthMm,
    billNo: bill.billNo,
    createdAt: bill.createdAt,
    items: receiptItems,
    total: bill.total,
    received: bill.received,
    remaining: bill.remaining,
    customerName: bill.customerName,
    customerPhone: bill.customerPhone,
  };

  const canReceivePayment = !voided && bill.remaining > 0;
  const canVoid = !voided && session.role === "OWNER";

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
          <div className="flex flex-wrap items-center gap-2">
            {canReceivePayment && (
              <ReceivePaymentButton
                bill={{
                  billNo: bill.billNo,
                  customerName: bill.customerName,
                  customerPhone: bill.customerPhone,
                  total: bill.total,
                  paidSoFar: paidSoFarAmount,
                  remaining: bill.remaining,
                }}
                shop={shopInfo}
                receivedByName={session.name}
                className="h-12 px-5 text-base"
                label="Receive Payment"
              />
            )}
            {canVoid && <VoidBillButton billNo={bill.billNo} />}
            <PrintButton className="h-12 px-5 text-base" />
          </div>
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
              {bill.voidedAt && (
                <p className="text-xs font-medium text-red-700/80">
                  Voided at {formatKarachiDateTime(bill.voidedAt)}
                  {bill.voidedBy?.name ? ` by ${bill.voidedBy.name}` : ""}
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

        {/* Payment history */}
        <section className="mt-4 rounded-3xl border border-slate-200 bg-white shadow-sm lg:mt-6">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
            <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wide text-slate-500">
              <History className="h-5 w-5" />
              Payments{" "}
              <span className="font-semibold normal-case text-slate-400">
                ({paymentsCount})
              </span>
            </h2>
                      </div>
          {paymentsCount === 0 ? (
            <p className="px-5 py-6 text-center text-sm font-medium text-slate-400">
              Abhi koi payment nahi hui.
              {!voided && bill.remaining > 0 && (
                <span className="mt-1 block">
                  Use the “Receive Payment” button to collect udhaar.
                </span>
              )}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[520px] w-full text-sm sm:text-base">
                <thead>
                  <tr className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-5 py-2.5">Date &amp; Time</th>
                    <th className="px-5 py-2.5 text-right">Amount</th>
                    <th className="px-5 py-2.5 text-right">Received By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bill.payments.map((payment) => (
                    <tr key={payment.id}>
                      <td className="px-5 py-2.5 font-medium text-slate-600">
                        {formatKarachiDateTime(payment.paidAt)}
                      </td>
                      <td className="px-5 py-2.5 text-right font-bold tabular-nums text-emerald-700">
                        {formatRs(payment.amount)}
                      </td>
                      <td className="px-5 py-2.5 text-right font-medium text-slate-600">
                        {payment.receivedBy?.name ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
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
