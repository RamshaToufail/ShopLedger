"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { SessionRole } from "@/lib/jwt";
import { Sidebar } from "./sidebar";
import { TopBar } from "./topbar";

type AppShellProps = {
  user: { name: string; username: string; role: SessionRole };
  children: React.ReactNode;
  shopName?: string;
};

export function AppShell({ user, children, shopName }: AppShellProps) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Close the drawer when the route changes by adjusting state during render
  // (React-recommended alternative to setState inside an effect).
  const [lastPathname, setLastPathname] = useState(pathname);
  if (lastPathname !== pathname) {
    setLastPathname(pathname);
    setSidebarOpen(false);
  }

  // Close on Escape.
  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sidebarOpen]);

  // Prevent background scroll while the drawer is open.
  useEffect(() => {
    document.body.style.overflow = sidebarOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [sidebarOpen]);

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white">
      <Sidebar
        user={user}
        pathname={pathname}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        shopName={shopName}
      />

      {/* Drawer overlay (tablet / phone only) */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-navy-900/50 backdrop-blur-[2px] lg:hidden print:hidden"
        />
      )}

      <div className="flex min-h-screen flex-col lg:pl-64">
        <TopBar
          user={user}
          pathname={pathname}
          onMenuClick={() => setSidebarOpen((open) => !open)}
        />
        <main className="flex-1 p-4 sm:p-6 print:p-0">{children}</main>
      </div>
    </div>
  );
}
