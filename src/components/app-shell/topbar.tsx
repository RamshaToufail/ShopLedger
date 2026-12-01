"use client";

import { CalendarDays, Menu } from "lucide-react";
import type { SessionRole } from "@/lib/jwt";
import { pageTitleForPath } from "./nav";

type TopBarProps = {
  user: { name: string; username: string; role: SessionRole };
  pathname: string;
  onMenuClick: () => void;
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "");
  return letters.join("") || "U";
}

export function TopBar({ user, pathname, onMenuClick }: TopBarProps) {
  const title = pageTitleForPath(pathname);
  const today = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Karachi",
  }).format(new Date());

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-slate-200 bg-white px-3 print:hidden sm:gap-4 sm:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Toggle menu"
        className="flex h-12 w-12 items-center justify-center rounded-xl text-navy-900 hover:bg-slate-100 lg:hidden"
      >
        <Menu className="h-6 w-6" />
      </button>

      <h1 className="truncate text-lg font-bold text-navy-900 sm:text-xl">
        {title}
      </h1>

      <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4">
        <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 md:flex">
          <CalendarDays className="h-4 w-4 text-slate-500" />
          <span>{today}</span>
        </div>

        <div className="flex items-center gap-3">
          <div
            aria-hidden
            className="flex h-11 w-11 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white"
          >
            {initials(user.name)}
          </div>
          <div className="hidden leading-tight sm:block">
            <p className="max-w-[140px] truncate text-sm font-bold text-navy-900">
              {user.name}
            </p>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {user.role === "OWNER" ? "Owner" : "Cashier"}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
