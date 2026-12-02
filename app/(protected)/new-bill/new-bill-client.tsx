"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Banknote,
  Check,
  CheckCircle2,
  CircleAlert,
  Loader2,
  Minus,
  Plus,
  Printer,
  ReceiptText,
  Trash2,
  TriangleAlert,
  UserRound,
  X,
} from "lucide-react";
import {
  computeSettlement,
  computeTotals,
  hasIncompleteOtherRow,
} from "@/lib/billing";
import { saveBill, type SaveBillResult } from "@/lib/actions/bill";
import { Receipt, type ReceiptItem } from "@/components/receipt/receipt";

type ShopInfo = {
  shopName: string;
  address: string | null;
  phone: string | null;
  receiptFooter: string;
  paperWidthMm: number;
  showAddressOnReceipt: boolean;
};

type NewBillClientProps = {
  priceLow: number;
  priceHigh: number;
  cashierName: string;
  shop: ShopInfo;
  /** true = today's DailyClosing already exists (non-blocking yellow warning) */
  todayClosed?: boolean;
};

type OtherRow = {
  id: number;
  price: string;
  quantity: string;
};

type LastBill = {
  billNo: number;
  createdAt: string;
  total: number;
  received: number;
  remaining: number;
  change: number;
  items: ReceiptItem[];
  customerName?: string | null;
  customerPhone?: string | null;
};

const AUTO_PRINT_KEY = "shop-ledger:auto-print";

const digitsOnly = (value: string, maxLength = 9) =>
  value.replace(/\D/g, "").slice(0, maxLength);

const fmt = (n: number) => n.toLocaleString("en-PK");

export function NewBillClient({
  priceLow,
  priceHigh,
  cashierName,
  shop,
  todayClosed = false,
}: NewBillClientProps) {
  const rowIdRef = useRef(1);

  // ---- Bill state -------------------------------------------------------
  const [lowQty, setLowQty] = useState(0);
  const [highQty, setHighQty] = useState(0);
  const [otherRows, setOtherRows] = useState<OtherRow[]>([]);
  /** null = not touched by cashier -> tendered follows the grand total */
  const [tendered, setTendered] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  // ---- UI state ---------------------------------------------------------
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successBill, setSuccessBill] = useState<LastBill | null>(null);
  const [lastBill, setLastBill] = useState<LastBill | null>(null);
  const [autoPrint, setAutoPrint] = useState(false);
  const [printJob, setPrintJob] = useState<LastBill | null>(null);
  const customerNameRef = useRef<HTMLInputElement>(null);

  // Remember the auto-print preference across sessions (default: off).
  useEffect(() => {
    try {
      // Hydrate the persisted preference once on mount (default: off).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAutoPrint(window.localStorage.getItem(AUTO_PRINT_KEY) === "1");
    } catch {
      // localStorage unavailable — keep default (off)
    }
  }, []);

  const toggleAutoPrint = useCallback(() => {
    setAutoPrint((value) => {
      const next = !value;
      try {
        window.localStorage.setItem(AUTO_PRINT_KEY, next ? "1" : "0");
      } catch {
        // ignore persistence errors
      }
      return next;
    });
  }, []);

  // When a print job is queued, print as soon as the receipt is in the DOM.
  useEffect(() => {
    if (!printJob) return;
    const timer = setTimeout(() => window.print(), 100);
    return () => clearTimeout(timer);
  }, [printJob]);

  // ---- Derived values (same pure function as the server) ----------------
  const totals = useMemo(
    () =>
      computeTotals({
        priceLow,
        priceHigh,
        fixedLowQty: lowQty,
        fixedHighQty: highQty,
        otherItems: otherRows.map((row) => ({
          price: Number(row.price) || 0,
          quantity: Number(row.quantity) || 0,
        })),
      }),
    [priceLow, priceHigh, lowQty, highQty, otherRows]
  );

  const tenderedValue = tendered === null ? totals.total : Number(tendered) || 0;
  const settlement = useMemo(
    () => computeSettlement(totals.total, tenderedValue),
    [totals.total, tenderedValue]
  );
  const remaining = settlement.remaining;
  const change = settlement.change;
  const needsCustomer = remaining > 0;
  const incompleteRows = hasIncompleteOtherRow(otherRows);
  const itemCount = totals.itemCount;

  // ---- Other Price rows -------------------------------------------------
  const addOtherRow = useCallback(() => {
    setOtherRows((rows) => [
      ...rows,
      { id: rowIdRef.current++, price: "", quantity: "" },
    ]);
  }, []);

  const updateOtherRow = useCallback(
    (id: number, field: "price" | "quantity", value: string) => {
      const clean = digitsOnly(value, field === "price" ? 7 : 5);
      setOtherRows((rows) =>
        rows.map((row) => (row.id === id ? { ...row, [field]: clean } : row))
      );
    },
    []
  );

  const removeOtherRow = useCallback((id: number) => {
    setOtherRows((rows) => rows.filter((row) => row.id !== id));
  }, []);

  // ---- Save -------------------------------------------------------------
  const resetForm = useCallback(() => {
    setLowQty(0);
    setHighQty(0);
    setOtherRows([]);
    setTendered(null); // back to auto (= total)
    setCustomerName("");
    setCustomerPhone("");
    setFormError(null);
  }, []);

  const handleSave = useCallback(async () => {
    if (saving || itemCount === 0) return;

    if (incompleteRows) {
      setFormError(
        "Each Other Price row needs both a price and a quantity — or remove the row."
      );
      return;
    }
    if (remaining > 0 && customerName.trim().length === 0) {
      setFormError(
        "Customer name is required when there is a remaining amount."
      );
      customerNameRef.current?.focus();
      return;
    }

    setSaving(true);
    setFormError(null);

    const result: SaveBillResult = await saveBill({
      fixedLowQty: lowQty,
      fixedHighQty: highQty,
      otherItems: otherRows
        .map((row) => ({
          price: Number(row.price) || 0,
          quantity: Number(row.quantity) || 0,
        }))
        .filter((item) => item.price > 0 && item.quantity > 0),
      tendered: tenderedValue,
      customerName: remaining > 0 ? customerName.trim() : undefined,
      customerPhone:
        remaining > 0 && customerPhone.trim() ? customerPhone.trim() : undefined,
    });

    setSaving(false);

    if (!result.ok) {
      setFormError(result.error);
      return;
    }

    // Snapshot the receipt BEFORE the form resets — same pure math as server.
    const receiptItems: ReceiptItem[] = [];
    if (lowQty > 0) {
      receiptItems.push({
        description: `Rs. ${priceLow} Item`,
        quantity: lowQty,
        subtotal: priceLow * lowQty,
      });
    }
    if (highQty > 0) {
      receiptItems.push({
        description: `Rs. ${priceHigh} Item`,
        quantity: highQty,
        subtotal: priceHigh * highQty,
      });
    }
    for (const row of otherRows) {
      const price = Number(row.price) || 0;
      const qty = Number(row.quantity) || 0;
      if (price <= 0 || qty <= 0) continue;
      receiptItems.push({
        description: "Other Price",
        quantity: qty,
        subtotal: price * qty,
      });
    }

    const saved: LastBill = {
      billNo: result.billNo,
      createdAt: result.createdAt,
      total: result.total,
      received: result.received,
      remaining: result.remaining,
      change: result.change,
      items: receiptItems,
      customerName: remaining > 0 ? customerName.trim() : null,
      customerPhone:
        remaining > 0 && customerPhone.trim() ? customerPhone.trim() : null,
    };
    setSuccessBill(saved);
    setLastBill(saved);
    if (autoPrint) {
      // Queue the print on a fresh object so the effect always re-fires.
      setPrintJob({ ...saved });
    }
    resetForm();
  }, [
    saving,
    itemCount,
    incompleteRows,
    remaining,
    customerName,
    customerPhone,
    lowQty,
    highQty,
    otherRows,
    tenderedValue,
    resetForm,
    autoPrint,
    priceLow,
    priceHigh,
  ]);

  // Keep a ref to the latest save handler so the Enter-key listener never
  // goes stale.
  const saveRef = useRef(handleSave);
  useEffect(() => {
    saveRef.current = handleSave;
  });

  // Enter = Save (when the bill is valid). No hijacking in textareas.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.isComposing) return;
      const target = event.target as HTMLElement | null;
      if (target?.tagName === "TEXTAREA") return;
      if (target?.tagName === "BUTTON") return; // let buttons handle their own Enter
      event.preventDefault();
      void saveRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Auto-dismiss the small success toast.
  useEffect(() => {
    if (!successBill) return;
    const timer = setTimeout(() => setSuccessBill(null), 5000);
    return () => clearTimeout(timer);
  }, [successBill]);

  // ---- Render -----------------------------------------------------------
  return (
    <>
    <div className="mx-auto w-full max-w-7xl print:hidden">
      {todayClosed && (
        <div
          role="status"
          className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 shadow-sm"
        >
          <TriangleAlert className="h-6 w-6 shrink-0 text-amber-600" />
          <div className="min-w-0">
            <p className="font-extrabold text-amber-900">
              Aaj ka din close ho chuka hai
            </p>
            <p className="text-sm font-medium text-amber-800">
              Yeh sirf yaad-dihani hai — nayi bill banana band nahi hoga.
            </p>
          </div>
        </div>
      )}

      {/* Success toast */}
      {successBill && (
        <div
          role="status"
          className="mb-4 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 shadow-sm"
        >
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
          <div className="min-w-0 flex-1">
            <p className="font-extrabold text-emerald-900">
              Bill #{successBill.billNo} saved
            </p>
            <p className="text-sm font-medium text-emerald-800">
              Total Rs. {fmt(successBill.total)} · Received Rs.{" "}
              {fmt(successBill.received)}
              {successBill.change > 0 &&
                ` · Return Rs. ${fmt(successBill.change)}`}
              {successBill.remaining > 0 &&
                ` · Remaining Rs. ${fmt(successBill.remaining)}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSuccessBill(null)}
            aria-label="Dismiss"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-emerald-800 hover:bg-emerald-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)] lg:gap-6">
        {/* ============ LEFT: entry area ============ */}
        <div className="space-y-4 lg:space-y-6">
          {/* --- Fixed price big buttons --- */}
          <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-extrabold uppercase tracking-wide text-slate-500">
                Fixed Prices
              </h2>
              <p className="text-xs font-semibold text-slate-400">
                Tap to add · “−” removes one
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:gap-5">
              {/* Rs. priceLow */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setLowQty((q) => q + 1)}
                  aria-label={`Add Rs. ${priceLow} item`}
                  className="flex h-32 w-full touch-manipulation select-none flex-col items-center justify-center rounded-3xl bg-brand-600 text-white shadow-md transition hover:bg-brand-700 active:scale-[0.97] sm:h-40 lg:h-44"
                >
                  <span className="text-xl font-extrabold tracking-tight sm:text-2xl">
                    Rs. {fmt(priceLow)}
                  </span>
                  <span className="mt-1 text-4xl font-black leading-none sm:text-6xl">
                    ×{lowQty}
                  </span>
                  <span className="mt-2 text-[11px] font-bold text-blue-100 sm:text-sm">
                    {priceLow} x {lowQty} = Rs. {fmt(totals.fixedLowSubtotal)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setLowQty((q) => Math.max(0, q - 1))}
                  disabled={lowQty === 0}
                  aria-label={`Remove one Rs. ${priceLow} item`}
                  className="absolute left-2 top-2 flex h-12 w-12 touch-manipulation items-center justify-center rounded-2xl bg-white/15 text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-95 disabled:cursor-not-allowed disabled:opacity-25"
                >
                  <Minus className="h-6 w-6" strokeWidth={3} />
                </button>
              </div>

              {/* Rs. priceHigh */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setHighQty((q) => q + 1)}
                  aria-label={`Add Rs. ${priceHigh} item`}
                  className="flex h-32 w-full touch-manipulation select-none flex-col items-center justify-center rounded-3xl bg-navy-800 text-white shadow-md transition hover:bg-navy-700 active:scale-[0.97] sm:h-40 lg:h-44"
                >
                  <span className="text-xl font-extrabold tracking-tight sm:text-2xl">
                    Rs. {fmt(priceHigh)}
                  </span>
                  <span className="mt-1 text-4xl font-black leading-none sm:text-6xl">
                    ×{highQty}
                  </span>
                  <span className="mt-2 text-[11px] font-bold text-slate-300 sm:text-sm">
                    {priceHigh} x {highQty} = Rs. {fmt(totals.fixedHighSubtotal)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setHighQty((q) => Math.max(0, q - 1))}
                  disabled={highQty === 0}
                  aria-label={`Remove one Rs. ${priceHigh} item`}
                  className="absolute left-2 top-2 flex h-12 w-12 touch-manipulation items-center justify-center rounded-2xl bg-white/15 text-white backdrop-blur-sm transition hover:bg-white/25 active:scale-95 disabled:cursor-not-allowed disabled:opacity-25"
                >
                  <Minus className="h-6 w-6" strokeWidth={3} />
                </button>
              </div>
            </div>
          </section>

          {/* --- Other Price (optional) --- */}
          <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-base font-extrabold uppercase tracking-wide text-slate-500">
                Other Price{" "}
                <span className="font-semibold normal-case text-slate-400">
                  (Optional)
                </span>
              </h2>
              <button
                type="button"
                onClick={addOtherRow}
                className="flex h-12 touch-manipulation items-center gap-2 rounded-xl border-2 border-brand-600 px-4 text-sm font-extrabold text-brand-700 transition hover:bg-blue-50 active:scale-[0.97]"
              >
                <Plus className="h-5 w-5" strokeWidth={3} />
                Add Row
              </button>
            </div>

            {otherRows.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 py-5 text-center text-sm font-medium text-slate-400">
                No &quot;Other Price&quot; items yet — add a row only when needed.
              </p>
            ) : (
              <div className="space-y-2">
                {/* Header row (sm+) */}
                <div className="hidden grid-cols-[minmax(0,1fr)_2rem_minmax(0,1fr)_6.5rem_3rem] gap-2 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 sm:grid">
                  <span>Price (Rs.)</span>
                  <span />
                  <span>Qty</span>
                  <span className="text-right">Subtotal</span>
                  <span />
                </div>

                {otherRows.map((row) => {
                  const price = Number(row.price) || 0;
                  const qty = Number(row.quantity) || 0;
                  const subtotal = price > 0 && qty > 0 ? price * qty : 0;
                  return (
                    <div
                      key={row.id}
                      className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)_3rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_2rem_minmax(0,1fr)_6.5rem_3rem]"
                    >
                      {/* Price */}
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                          Rs.
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          aria-label="Item price"
                          placeholder="0"
                          value={row.price}
                          onChange={(e) =>
                            updateOtherRow(row.id, "price", e.target.value)
                          }
                          className="h-12 w-full rounded-xl border border-slate-300 pl-10 pr-3 text-lg font-bold tabular-nums outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/30"
                        />
                      </div>
                      <span className="hidden text-center font-black text-slate-400 sm:block">
                        ×
                      </span>
                      {/* Qty */}
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        aria-label="Item quantity"
                        placeholder="0"
                        value={row.quantity}
                        onChange={(e) =>
                          updateOtherRow(row.id, "quantity", e.target.value)
                        }
                        className="h-12 w-full rounded-xl border border-slate-300 px-3 text-lg font-bold tabular-nums outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-600/30"
                      />
                      {/* Subtotal + delete (desktop) / delete (mobile) */}
                      <span className="hidden text-right text-lg font-extrabold tabular-nums text-navy-900 sm:block">
                        {subtotal > 0 ? `Rs. ${fmt(subtotal)}` : "—"}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeOtherRow(row.id)}
                        aria-label="Remove row"
                        className="flex h-12 w-12 touch-manipulation items-center justify-center rounded-xl bg-red-50 text-red-600 transition hover:bg-red-100 active:scale-95"
                      >
                        <Trash2 className="h-5 w-5" />
                      </button>
                    </div>
                  );
                })}
                {incompleteRows && (
                  <p className="flex items-center gap-2 px-1 pt-1 text-xs font-bold text-amber-700">
                    <CircleAlert className="h-4 w-4" />
                    Fill both price and quantity in every &quot;Other Price&quot; row — or remove the row.
                  </p>
                )}
              </div>
            )}
          </section>
        </div>

        {/* ============ RIGHT: summary + received + save ============ */}
        <div className="space-y-4">
          {/* --- Bill Summary --- */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-extrabold uppercase tracking-wide text-slate-500">
                <ReceiptText className="h-5 w-5" />
                Bill Summary
              </h2>
              <span className="text-xs font-bold text-slate-400">
                {itemCount} item{itemCount === 1 ? "" : "s"}
              </span>
            </div>

            <dl className="divide-y divide-slate-100 text-sm sm:text-base">
              <div className="flex items-center justify-between py-2.5">
                <dt className="font-semibold text-slate-600">
                  Rs. {fmt(priceLow)} Items
                  <span className="ml-2 text-xs font-medium text-slate-400">
                    {lowQty} × {fmt(priceLow)}
                  </span>
                </dt>
                <dd className="font-bold tabular-nums text-navy-900">
                  Rs. {fmt(totals.fixedLowSubtotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="font-semibold text-slate-600">
                  Rs. {fmt(priceHigh)} Items
                  <span className="ml-2 text-xs font-medium text-slate-400">
                    {highQty} × {fmt(priceHigh)}
                  </span>
                </dt>
                <dd className="font-bold tabular-nums text-navy-900">
                  Rs. {fmt(totals.fixedHighSubtotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="font-semibold text-slate-600">
                  Other Items
                  <span className="ml-2 text-xs font-medium text-slate-400">
                    {totals.otherQty} item{totals.otherQty === 1 ? "" : "s"}
                  </span>
                </dt>
                <dd className="font-bold tabular-nums text-navy-900">
                  Rs. {fmt(totals.otherSubtotal)}
                </dd>
              </div>
            </dl>

            <div className="mt-3 flex items-end justify-between rounded-2xl bg-blue-50 px-5 py-4">
              <span className="text-base font-extrabold text-navy-900 sm:text-lg">
                Grand Total
              </span>
              <span className="text-3xl font-black tabular-nums leading-none text-navy-900 sm:text-4xl">
                Rs. {fmt(totals.total)}
              </span>
            </div>
          </section>

          {/* --- Received Amount --- */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-extrabold uppercase tracking-wide text-slate-500">
                <Banknote className="h-5 w-5" />
                Received Amount
              </h2>
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide ${
                  tendered === null
                    ? "bg-slate-100 text-slate-500"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {tendered === null ? "Auto = total" : "Manual"}
              </span>
            </div>

            <div className="relative">
              <span className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-2xl font-black text-slate-400">
                Rs.
              </span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                aria-label="Received amount"
                value={tendered === null ? String(totals.total) : tendered}
                onChange={(e) =>
                  setTendered(digitsOnly(e.target.value, 9))
                }
                className="h-16 w-full rounded-2xl border-2 border-slate-200 pl-16 pr-4 text-3xl font-black tabular-nums text-navy-900 outline-none transition focus:border-brand-600 focus:ring-4 focus:ring-brand-600/20"
              />
            </div>

            {/* Quick amounts */}
            <div className="mt-3 grid grid-cols-4 gap-2">
              {[
                { label: "Exact", action: () => setTendered(null), active: tendered === null },
                { label: "500", action: () => setTendered("500"), active: tenderedValue === 500 && tendered !== null },
                { label: "1000", action: () => setTendered("1000"), active: tenderedValue === 1000 && tendered !== null },
                { label: "5000", action: () => setTendered("5000"), active: tenderedValue === 5000 && tendered !== null },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={btn.action}
                  aria-pressed={btn.active}
                  className={`h-12 touch-manipulation rounded-xl border-2 text-base font-extrabold tabular-nums transition active:scale-[0.96] ${
                    btn.active
                      ? "border-brand-600 bg-blue-50 text-brand-700"
                      : "border-slate-200 text-slate-600 hover:border-brand-600 hover:text-brand-700"
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            {/* Overpay → Return / Exact / Underpay → Remaining */}
            {change > 0 ? (
              <div className="mt-4 rounded-2xl border-2 border-emerald-300 bg-emerald-50 px-5 py-4 text-center">
                <p className="text-xs font-extrabold uppercase tracking-widest text-emerald-700">
                  Return
                </p>
                <p className="mt-1 text-4xl font-black tabular-nums leading-none text-emerald-700 sm:text-5xl">
                  Rs. {fmt(change)}
                </p>
                <p className="mt-2 text-[11px] font-semibold text-emerald-700/80">
                  Give this change back — it is not stored in the bill
                </p>
              </div>
            ) : needsCustomer ? (
              <div className="mt-4 rounded-2xl border-2 border-amber-300 bg-amber-50 px-5 py-4">
                <div className="text-center">
                  <p className="text-xs font-extrabold uppercase tracking-widest text-amber-800">
                    Remaining
                  </p>
                  <p className="mt-1 text-4xl font-black tabular-nums leading-none text-amber-800 sm:text-5xl">
                    Rs. {fmt(remaining)}
                  </p>
                  <p className="mt-1 text-[11px] font-semibold text-amber-800/80">
                    To be collected later (udhaar) — customer details required
                  </p>
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <label
                      htmlFor="customerName"
                      className="mb-1 block text-xs font-extrabold uppercase tracking-wide text-amber-900"
                    >
                      Customer Name <span aria-hidden>*</span>
                    </label>
                    <div className="relative">
                      <UserRound className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-amber-700/60" />
                      <input
                        ref={customerNameRef}
                        id="customerName"
                        type="text"
                        autoComplete="off"
                        placeholder="e.g. Akhtar Bhai"
                        value={customerName}
                        onChange={(e) => {
                          setCustomerName(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        className="h-14 w-full rounded-xl border-2 border-amber-300 bg-white pl-12 pr-4 text-lg font-bold outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-400/40"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="customerPhone"
                      className="mb-1 block text-xs font-extrabold uppercase tracking-wide text-amber-900"
                    >
                      Phone{" "}
                      <span className="font-semibold normal-case text-amber-800/70">
                        (optional)
                      </span>
                    </label>
                    <input
                      id="customerPhone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="off"
                      placeholder="03xx-xxxxxxx"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="h-14 w-full rounded-xl border-2 border-amber-300 bg-white px-4 text-lg font-bold outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-400/40"
                    />
                  </div>
                </div>
              </div>
            ) : (
              itemCount > 0 && (
                <div className="mt-4 flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
                  <Check className="h-5 w-5" strokeWidth={3} />
                  Exact amount — nothing to return
                </div>
              )
            )}
          </section>

          {/* --- Save --- */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            {/* Auto print toggle (persisted in localStorage) */}
            <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-2.5">
              <label
                htmlFor="auto-print-toggle"
                className="flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-600"
              >
                <Printer className="h-5 w-5 text-slate-500" />
                Auto print receipt
                <span className="font-medium text-slate-400">(after save)</span>
              </label>
              <button
                id="auto-print-toggle"
                type="button"
                role="switch"
                aria-checked={autoPrint}
                aria-label="Auto print receipt after saving"
                onClick={toggleAutoPrint}
                className={`relative h-8 w-14 shrink-0 touch-manipulation rounded-full transition-colors ${
                  autoPrint ? "bg-brand-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`absolute left-1 top-1 h-6 w-6 rounded-full bg-white shadow transition-transform ${
                    autoPrint ? "translate-x-6" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mb-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-800"
              >
                <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={itemCount === 0 || saving}
              className="flex h-16 w-full touch-manipulation items-center justify-center gap-3 rounded-2xl bg-brand-600 text-xl font-black text-white shadow-md transition hover:bg-brand-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 sm:h-[72px] sm:text-2xl"
            >
              {saving ? (
                <>
                  <Loader2 className="h-7 w-7 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-7 w-7" />
                  Save Bill
                </>
              )}
            </button>
            <p className="mt-2 text-center text-[11px] font-semibold text-slate-400">
              Keyboard: <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px]">Enter</kbd> saves the bill · the form resets for the next customer after saving
            </p>
            <p className="sr-only">Billing cashier: {cashierName}</p>
          </section>

          {/* --- Last bill strip --- */}
          {lastBill && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-navy-900 px-5 py-3 text-white">
              <div className="flex items-center gap-2">
                <ReceiptText className="h-5 w-5 text-blue-300" />
                <span className="text-sm font-extrabold text-blue-200">
                  Last Bill
                </span>
                <span className="text-sm font-black">#{lastBill.billNo}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold tabular-nums text-slate-200 sm:text-sm">
                <span>Total Rs. {fmt(lastBill.total)}</span>
                <span>Received Rs. {fmt(lastBill.received)}</span>
                {lastBill.change > 0 ? (
                  <span className="text-emerald-300">
                    Return Rs. {fmt(lastBill.change)}
                  </span>
                ) : lastBill.remaining > 0 ? (
                  <span className="text-amber-300">
                    Remaining Rs. {fmt(lastBill.remaining)}
                  </span>
                ) : (
                  <span className="text-emerald-300">Exact</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPrintJob({ ...lastBill })}
                aria-label={`Print receipt for bill ${lastBill.billNo}`}
                className="flex h-12 touch-manipulation items-center gap-2 rounded-xl bg-white/10 px-4 text-sm font-extrabold text-white ring-1 ring-white/20 transition hover:bg-white/20 active:scale-[0.97]"
              >
                <Printer className="h-5 w-5" />
                Print
              </button>
            </div>
          )}
        </div>
      </div>
    </div>

    {/* Print-only receipt (never visible on screen) */}
    {printJob && (
      <div className="hidden print:block">
        <Receipt
          shopName={shop.shopName}
          address={shop.address}
          phone={shop.phone}
          footer={shop.receiptFooter}
          paperWidthMm={shop.paperWidthMm}
          showAddressInfo={shop.showAddressOnReceipt}
          billNo={printJob.billNo}
          createdAt={new Date(printJob.createdAt)}
          items={printJob.items}
          total={printJob.total}
          received={printJob.received}
          remaining={printJob.remaining}
          customerName={printJob.customerName ?? null}
          customerPhone={printJob.customerPhone ?? null}
        />
      </div>
    )}
    </>
  );
}
