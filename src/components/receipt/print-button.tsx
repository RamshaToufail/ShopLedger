"use client";

import { Printer } from "lucide-react";

export function PrintButton({
  className = "",
  label = "Print Receipt",
}: {
  className?: string;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className={`flex h-14 touch-manipulation items-center justify-center gap-2 rounded-2xl bg-brand-600 px-6 text-lg font-extrabold text-white shadow-sm transition hover:bg-brand-700 active:scale-[0.98] ${className}`}
    >
      <Printer className="h-6 w-6" />
      {label}
    </button>
  );
}
