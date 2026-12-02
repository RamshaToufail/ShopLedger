import {
  BarChart3,
  CalendarCheck2,
  HandCoins,
  History,
  KeyRound,
  LayoutDashboard,
  ReceiptText,
  Settings,
  type LucideIcon,
} from "lucide-react";
import type { SessionRole } from "@/lib/jwt";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  roles: SessionRole[];
};

// Single source of truth for the sidebar menu AND the top bar page title.
// `roles` controls which roles see the item.
export const NAV_ITEMS: NavItem[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    roles: ["OWNER"],
  },
  {
    href: "/new-bill",
    label: "New Bill",
    icon: ReceiptText,
    roles: ["OWNER", "CASHIER"],
  },
  {
    href: "/sales-history",
    label: "Sales History",
    icon: History,
    roles: ["OWNER", "CASHIER"],
  },
  {
    href: "/pending-payments",
    label: "Pending Payments",
    icon: HandCoins,
    roles: ["OWNER", "CASHIER"],
  },
  {
    href: "/daily-closing",
    label: "Daily Closing",
    icon: CalendarCheck2,
    roles: ["OWNER"],
  },
  {
    href: "/reports",
    label: "Reports",
    icon: BarChart3,
    roles: ["OWNER"],
  },
  {
    href: "/settings",
    label: "Settings",
    icon: Settings,
    roles: ["OWNER"],
  },
  {
    href: "/account/password",
    label: "Change Password",
    icon: KeyRound,
    roles: ["OWNER", "CASHIER"],
  },
];

export function navItemsForRole(role: SessionRole): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

export function pageTitleForPath(pathname: string): string {
  const match = NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  return match?.label ?? "Shop Ledger";
}

export function isNavItemActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
