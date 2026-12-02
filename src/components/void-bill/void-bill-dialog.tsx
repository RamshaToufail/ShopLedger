"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, CircleAlert, Loader2, ShieldAlert, X } from "lucide-react";
import { voidBill } from "@/lib/actions/void-bill";

/** Owner-only action: void a bill with a required reason. */
export function VoidBillButton({
  billNo,
  paymentsCount = 0,
}: {
  billNo: number;
  /** ACTIVE bills with payments cannot be voided — button renders disabled with the reason. */
  paymentsCount?: number;
}) {
  const voidBlockedReason =
    paymentsCount > 0
      ? "Is bill par payments hui hain, pehle unka hisaab alag karein."
      : null;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = reason.trim();
  const canConfirm = trimmed.length >= 3 && !pending;

  const submit = async () => {
    if (!canConfirm) return;
    setPending(true);
    setError(null);
    try {
      const result = await voidBill({ billNo, reason: trimmed });
      setPending(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      setReason("");
      router.refresh();
    } catch (actionError) {
      console.error("voidBill action threw", actionError);
      setPending(false);
      setError("Could not reach the server. Check the connection and try again.");
    }
  };

  return (
    <>
      {voidBlockedReason ? (
        <div className="flex flex-col items-stretch gap-1">
          <button
            type="button"
            disabled
            aria-disabled="true"
            title={voidBlockedReason}
            className="flex h-12 cursor-not-allowed touch-manipulation items-center justify-center gap-2 rounded-2xl border-2 border-slate-200 bg-slate-100 px-5 text-base font-extrabold text-slate-400"
          >
            <Ban className="h-5 w-5" />
            Void Bill
          </button>
          <p
            id="void-blocked-reason"
            className="max-w-56 text-[11px] font-semibold leading-tight text-red-700"
          >
            {voidBlockedReason}
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
          className="flex h-12 touch-manipulation items-center justify-center gap-2 rounded-2xl border-2 border-red-200 bg-red-50 px-5 text-base font-extrabold text-red-700 transition hover:border-red-400 hover:bg-red-100 active:scale-[0.98]"
        >
          <Ban className="h-5 w-5" />
          Void Bill
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Void bill ${billNo}`}
          className="fixed inset-0 z-50 flex items-end justify-center bg-navy-900/60 p-4 print:hidden sm:items-center"
          onClick={() => !pending && setOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl sm:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-100 text-red-600">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-red-800">
                    Void Bill #{billNo}
                  </h3>
                  <p className="text-xs font-semibold text-slate-500">
                    This cannot be undone (the bill is voided, never deleted)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !pending && setOpen(false)}
                aria-label="Close"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="h-6 w-6" />
              </button>
            </div>

            <ul className="mt-3 list-disc space-y-1 rounded-2xl bg-red-50 py-3 pl-9 pr-4 text-xs font-medium text-red-800">
              <li>The bill is excluded from all totals and reports.</li>
              <li>No new payment can be taken against a voided bill.</li>
              <li>If that day is already closed, the bill cannot be voided.</li>
            </ul>

            <label
              htmlFor="void-reason"
              className="mt-4 block text-xs font-extrabold uppercase tracking-wide text-slate-500"
            >
              Reason <span aria-hidden>*</span> (min 3 characters)
            </label>
            <textarea
              id="void-reason"
              autoFocus
              rows={3}
              maxLength={500}
              placeholder="e.g. Customer returned the items / wrong bill / test bill"
              value={reason}
              disabled={pending}
              onChange={(e) => {
                setReason(e.target.value);
                setError(null);
              }}
              className="mt-1 w-full rounded-2xl border-2 border-slate-200 px-4 py-3 text-base font-medium outline-none focus:border-red-400 focus:ring-4 focus:ring-red-200/50"
            />
            <p className="mt-1 text-right text-[11px] font-semibold tabular-nums text-slate-400">
              {trimmed.length}/500
            </p>

            {error && (
              <p
                role="alert"
                className="mt-1 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-800"
              >
                <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" />
                {error}
              </p>
            )}

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => !pending && setOpen(false)}
                disabled={pending}
                className="h-12 flex-1 rounded-xl border-2 border-slate-200 px-4 py-3 text-base font-extrabold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submit()}
                disabled={!canConfirm}
                className="flex h-12 flex-1 touch-manipulation items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-3 text-base font-black text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
              >
                {pending ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Voiding…
                  </>
                ) : (
                  <>
                    <Ban className="h-5 w-5" />
                    Void Bill
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
