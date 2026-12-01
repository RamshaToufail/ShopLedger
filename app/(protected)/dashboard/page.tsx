import type { Metadata } from "next";
import { LayoutDashboard } from "lucide-react";
import { PlaceholderPage } from "@/components/placeholders/placeholder-page";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "Dashboard — Shop Ledger" };

export default async function DashboardPage() {
  await requireRole("OWNER");
  return (
    <PlaceholderPage
      icon={LayoutDashboard}
      title="Dashboard"
      phase={6}
      description="Today's sales, total bills, received / remaining, weekly trend and recent bills will appear here."
    />
  );
}
