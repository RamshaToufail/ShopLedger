"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";

/** Debounced search box — URL (?q=) is the source of truth. */
export function PendingPaymentsSearch({ q }: { q: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState(q);

  const [lastQ, setLastQ] = useState(q);
  if (lastQ !== q) {
    setLastQ(q);
    setQuery(q);
  }

  useEffect(() => {
    const current = searchParams.get("q") ?? "";
    if (query === current) return;
    const timer = setTimeout(() => {
      const next = new URLSearchParams(searchParams.toString());
      if (query.trim()) next.set("q", query.trim());
      else next.delete("q");
      router.push(`/pending-payments?${next.toString()}`);
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
      <input
        type="text"
        inputMode="search"
        aria-label="Search pending payments"
        placeholder="Search by customer name, phone or bill number…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="h-14 w-full rounded-2xl border border-slate-200 bg-white pl-12 pr-12 text-lg font-semibold shadow-sm outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/30"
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
  );
}
