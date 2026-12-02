"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Loader2, Lock, Search, X } from "lucide-react";
import type { SalesRangeKey } from "@/lib/date-range";

type SalesHistoryFiltersProps = {
  q: string;
  range: SalesRangeKey;
  from: string;
  to: string;
  isCashier: boolean;
};

const RANGE_OPTIONS: { key: SalesRangeKey; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "custom", label: "Custom Date" },
];

export function SalesHistoryFilters({
  q,
  range,
  from,
  to,
  isCashier,
}: SalesHistoryFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState(q);

  // Keep the box in sync when the URL changes externally (links, reset).
  const [lastQ, setLastQ] = useState(q);
  if (lastQ !== q) {
    setLastQ(q);
    setQuery(q);
  }

  const pushParams = (mutate: (sp: URLSearchParams) => void) => {
    const next = new URLSearchParams(searchParams.toString());
    mutate(next);
    next.delete("page"); // any filter change returns to page 1
    startTransition(() => {
      router.push(`/sales-history?${next.toString()}`);
    });
  };

  // Debounced bill-number search (URL is the source of truth).
  useEffect(() => {
    const current = searchParams.get("q") ?? "";
    if (query === current) return;
    const timer = setTimeout(() => {
      pushParams((sp) => {
        if (query.trim()) sp.set("q", query.trim());
        else sp.delete("q");
      });
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const setRange = (key: SalesRangeKey) => {
    if (isCashier) return; // locked to Today
    pushParams((sp) => {
      sp.set("range", key);
      if (key !== "custom") {
        sp.delete("from");
        sp.delete("to");
      } else {
        if (!sp.get("from")) sp.set("from", new Date().toISOString().slice(0, 10));
        if (!sp.get("to")) sp.set("to", new Date().toISOString().slice(0, 10));
      }
    });
  };

  const setDatePart = (part: "from" | "to", value: string) => {
    pushParams((sp) => {
      sp.set("range", "custom");
      if (value) sp.set(part, value);
      else sp.delete(part);
    });
  };

  const clearAll = () => {
    startTransition(() => router.push("/sales-history"));
  };

  const hasActiveFilters = q !== "" || range !== "today";

  return (
    <div
      className="relative rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      aria-busy={isPending}
    >
      {isPending && (
        <>
          {/* Floats in the corner — reserves no space, buttons never move. */}
          <span
            aria-hidden
            className="pointer-events-none absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-white/90"
          >
            <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
          </span>
          <span role="status" className="sr-only">
            Updating results…
          </span>
        </>
      )}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
        {/* Bill number search */}
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            inputMode="numeric"
            aria-label="Search by bill number"
            placeholder="Search bill number…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-14 w-full rounded-xl border border-slate-200 pl-12 pr-12 text-lg font-semibold tabular-nums outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/30"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Date range pills */}
        <div className="flex flex-wrap items-center gap-2">
          {RANGE_OPTIONS.map((option) => {
            const active = range === option.key;
            const disabled = isCashier && option.key !== "today";
            return (
              <button
                key={option.key}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => setRange(option.key)}
                className={`flex h-11 touch-manipulation items-center gap-1.5 rounded-xl border-2 px-4 text-sm font-extrabold transition active:scale-[0.97] ${
                  active
                    ? "border-brand-600 bg-blue-50 text-brand-700"
                    : disabled
                      ? "cursor-not-allowed border-slate-100 text-slate-300"
                      : "border-slate-200 text-slate-600 hover:border-brand-600 hover:text-brand-700"
                }`}
              >
                {disabled && <Lock className="h-3.5 w-3.5" />}
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom range inputs */}
      {range === "custom" && !isCashier && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <CalendarDays className="h-5 w-5 text-slate-400" />
          <label className="text-xs font-bold uppercase text-slate-500" htmlFor="from">
            From
          </label>
          <input
            id="from"
            type="date"
            value={from}
            onChange={(e) => setDatePart("from", e.target.value)}
            className="h-11 rounded-xl border border-slate-200 px-3 text-sm font-semibold outline-none focus:border-brand-600"
          />
          <label className="text-xs font-bold uppercase text-slate-500" htmlFor="to">
            To
          </label>
          <input
            id="to"
            type="date"
            value={to}
            onChange={(e) => setDatePart("to", e.target.value)}
            className="h-11 rounded-xl border border-slate-200 px-3 text-sm font-semibold outline-none focus:border-brand-600"
          />
        </div>
      )}

      {/* Footer row: cashier lock note / reset */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
        {isCashier ? (
          <p className="flex items-center gap-1.5 font-semibold text-slate-500">
            <Lock className="h-4 w-4" />
            Cashiers can view today&apos;s bills only.
          </p>
        ) : (
          <p className="font-medium text-slate-400">
            Summary counts ACTIVE bills only — voided bills are listed but excluded from totals.
          </p>
        )}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearAll}
            className="flex h-9 items-center gap-1.5 rounded-lg px-3 font-bold text-brand-700 hover:bg-blue-50"
          >
            <X className="h-4 w-4" />
            Reset filters
          </button>
        )}
      </div>
    </div>
  );
}
