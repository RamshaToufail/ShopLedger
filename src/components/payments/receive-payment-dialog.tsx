"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  Banknote,
  CheckCircle2,
  CircleAlert,
  Loader2,
  Printer,
  X,
} from "lucide-react";
import {
  receivePayment,
  type ReceivePaymentResult,
} from "@/lib/actions/payment";
import {
  PaymentReceipt,
  type PaymentReceiptProps,
} from "@/components/receipt/payment-receipt";

export type PendingBillSnapshot = {
  billNo: number;
  customerName: string | null;
  customerPhone: string | null;
  total: number;
  paidSoFar: number;
  remaining: number;
};

type ShopInfo = {
  shopName: string;
  address: string | null;
  phone: string | null;
  receiptFooter: string;
  paperWidthMm: number;
  showAddressOnReceipt: boolean;
};

type ReceivePaymentButtonProps = {
  bill: PendingBillSnapshot;
  shop: ShopInfo;
  receivedByName: string;
  className?: string;
  label?: string;
};

type PaymentSuccess = Extract<ReceivePaymentResult, { ok: true }>;

const digitsOnly = (value: string, maxLength = 9) =>
  value.replace(/\D/g, "").slice(0, maxLength);

const formatRs = (n: number) => `Rs. ${Math.trunc(n).toLocaleString("en-PK")}`;

export function ReceivePaymentButton({
  bill,
  shop,
  receivedByName,
  className = "",
  label = "Receive Payment",
}: ReceivePaymentButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<PaymentSuccess | null>(null);

  const openDialog = () => {
    setAmount("");
    setError(null);
    setSuccess(null);
    setOpen(true);
  };

  const closeDialog = () => {
    if (pending) return;
    setOpen(false);
    router.refresh();
  };

  // Lock body scroll while the dialog is open; reset when closed.
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!pending) closeDialog();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, pending]);

  const submit = async (explicitAmount?: string) => {
    const value = Number(explicitAmount ?? amount) || 0;
    if (value <= 0) {
      setError("Enter an amount of at least Rs. 1.");
      return;
    }
    if (value > bill.remaining) {
      setError(`Amount cannot be more than the remaining ${formatRs(bill.remaining)}.`);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await receivePayment({ billNo: bill.billNo, amount: value });
      setPending(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSuccess(result);
    } catch (actionError) {
      console.error("receivePayment action threw", actionError);
      setPending(false);
      setError("Could not reach the server. Check the connection and try again.");
    }
  };

  const receiptProps: PaymentReceiptProps | null = success
    ? {
        shopName: shop.shopName,
        address: shop.address,
        phone: shop.phone,
        showAddressInfo: shop.showAddressOnReceipt,
        footer: shop.receiptFooter,
        paperWidthMm: shop.paperWidthMm,
        billNo: success.billNo,
        paidAt: new Date(success.paidAt),
        amount: success.amount,
        previousRemaining: success.previousRemaining,
        newRemaining: success.newRemaining,
        paidSoFarAfter: success.paidSoFarAfter,
        customerName: success.customerName,
        receivedBy: receivedByName,
      }
    : null;

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        className={`flex h-11 touch-manipulation items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-extrabold text-white transition hover:bg-brand-700 active:scale-[0.97] ${className}`}
      >
        <Banknote className="h-5 w-5" />
        {label}
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Receive payment for bill ${bill.billNo}`}
          className="fixed inset-0 z-50 flex items-end justify-center bg-navy-900/60 p-4 print:hidden sm:items-center"
          onClick={closeDialog}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            {/* ---------- Success state (printable) ---------- */}
            {success ? (
              <div>
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-8 w-8 shrink-0 text-emerald-600" />
                  <div className="min-w-0">
                    <p className="text-lg font-extrabold text-emerald-800">
                      Payment saved — Bill #{success.billNo}
                    </p>
                    <p className="text-sm font-semibold text-emerald-700">
                      Remaining: {formatRs(success.newRemaining)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeDialog}
                    aria-label="Close"
                    className="ml-auto flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
                  >
                    <X className="h-6 w-6" />
                  </button>
                </div>

                {/* Screen preview of the payment receipt */}
                <div className="mx-auto mt-4 w-fit max-w-full overflow-x-auto rounded-xl border border-slate-200 shadow-sm">
                  {receiptProps && <PaymentReceipt {...receiptProps} />}
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex h-12 flex-1 touch-manipulation items-center justify-center gap-2 rounded-xl border-2 border-brand-600 px-4 py-3 text-base font-extrabold text-brand-700 hover:bg-blue-50"
                  >
                    <Printer className="h-5 w-5" />
                    Print Receipt
                  </button>
                  <button
                    type="button"
                    onClick={closeDialog}
                    className="h-12 flex-1 touch-manipulation rounded-xl bg-brand-600 px-4 py-3 text-base font-extrabold text-white hover:bg-brand-700"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              /* ---------- Entry state ---------- */
              <div>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-lg font-extrabold text-navy-900">
                    Receive Payment <span className="text-slate-400">#{bill.billNo}</span>
                  </h3>
                  <button
                    type="button"
                    onClick={closeDialog}
                    aria-label="Close"
                    disabled={pending}
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
                  >
                    <X className="h-6 w-6" />
                  </button>
                </div>

                <div className="mt-3 rounded-2xl bg-slate-50 p-4 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Customer</span>
                    <span className="font-bold text-navy-900">
                      {bill.customerName ?? "—"}
                      {bill.customerPhone ? (
                        <span className="font-semibold text-slate-500"> · {bill.customerPhone}</span>
                      ) : null}
                    </span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span className="text-slate-500">Total</span>
                    <span className="font-bold tabular-nums text-navy-900">{formatRs(bill.total)}</span>
                  </div>
                  <div className="mt-1 flex justify-between">
                    <span className="text-slate-500">Paid so far</span>
                    <span className="font-bold tabular-nums text-emerald-700">{formatRs(bill.paidSoFar)}</span>
                  </div>
                  <div className="mt-1 flex justify-between border-t border-slate-200 pt-2">
                    <span className="font-bold text-slate-600">Remaining</span>
                    <span className="font-black tabular-nums text-red-600">{formatRs(bill.remaining)}</span>
                  </div>
                </div>

                <label
                  htmlFor="payment-amount"
                  className="mt-4 block text-xs font-extrabold uppercase tracking-wide text-slate-500"
                >
                  Amount Received (Rs.)
                </label>
                <div className="mt-1 flex flex-col gap-2">
                  <input
                    id="payment-amount"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoFocus
                    placeholder="0"
                    value={amount}
                    disabled={pending}
                    onChange={(e) => {
                      setAmount(digitsOnly(e.target.value));
                      setError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !pending) {
                        e.preventDefault();
                        void submit();
                      }
                    }}
                    className="h-14 w-full rounded-2xl border-2 border-slate-200 px-4 text-2xl font-black tabular-nums outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-600/20"
                  />
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => submit(String(bill.remaining))}
                    className="flex h-14 w-full touch-manipulation items-center justify-center gap-2 rounded-2xl border-2 border-blue-200 bg-blue-50 px-4 text-base font-extrabold text-blue-800 transition hover:border-blue-300 hover:bg-blue-100 active:scale-[0.98] disabled:opacity-50"
                  >
                    <Banknote className="h-5 w-5" />
                    Full ({formatRs(bill.remaining)})
                  </button>
                </div>

                {error && (
                  <p
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-800"
                  >
                    <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" />
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => void submit()}
                  disabled={pending || (Number(amount) || 0) <= 0}
                  className="mt-4 flex h-14 w-full touch-manipulation items-center justify-center gap-2 rounded-2xl bg-brand-600 text-lg font-black text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
                >
                  {pending ? (
                    <>
                      <Loader2 className="h-6 w-6 animate-spin" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-6 w-6" />
                      Save Payment
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Print-only payment receipt — portaled to <body> so it escapes print:hidden wrappers */}
      {success && receiptProps &&
        createPortal(
          <div className="hidden print:block">
            <PaymentReceipt {...receiptProps} />
          </div>,
          document.body
        )}
    </>
  );
}
