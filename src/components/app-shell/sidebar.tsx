"use client";

import Link from "next/link";
import { LogOut, Store, X } from "lucide-react";
import { logout } from "@/lib/actions/auth";
import type { SessionRole } from "@/lib/jwt";
import { isNavItemActive, navItemsForRole } from "./nav";

type SidebarProps = {
  user: { name: string; username: string; role: SessionRole };
  pathname: string;
  open: boolean;
  onClose: () => void;
  /** Shop name from Settings (falls back to "Shop Ledger"). */
  shopName?: string;
};

export function Sidebar({ user, pathname, open, onClose, shopName = "Shop Ledger" }: SidebarProps) {
  const items = navItemsForRole(user.role);

  return (
    <aside
      aria-label="Main navigation"
      className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col bg-navy-900 text-slate-200 shadow-xl transition-transform duration-200 ease-in-out print:hidden sm:w-64 ${
        open ? "translate-x-0" : "-translate-x-full"
      } lg:translate-x-0`}
    >
      {/* Brand */}
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-white/10 px-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600">
          <Store className="h-6 w-6 text-white" strokeWidth={2.2} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-lg font-bold leading-tight text-white" title={shopName}>
            {shopName}
          </p>
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Fast counter billing
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close menu"
          className="ml-auto flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 lg:hidden"
        >
          <X className="h-6 w-6" />
        </button>
      </div>

      {/* Menu — only one item is active at a time */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        <ul className="space-y-1.5">
          {items.map((item) => {
            const active = isNavItemActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={onClose}
                  className={`flex min-h-[48px] items-center gap-3 rounded-xl px-4 text-[15px] font-semibold transition-colors ${
                    active
                      ? "bg-brand-600 text-white"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" strokeWidth={2} />
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Logout */}
      <div className="shrink-0 border-t border-white/10 p-3">
        <form action={logout}>
          <button
            type="submit"
            className="flex min-h-[48px] w-full items-center gap-3 rounded-xl px-4 text-[15px] font-semibold text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-5 w-5 shrink-0" strokeWidth={2} />
            <span>Logout</span>
          </button>
        </form>
      </div>
    </aside>
  );
}
