import type { Metadata } from "next";
import { BarChart3 } from "lucide-react";
import { PlaceholderPage } from "@/components/placeholders/placeholder-page";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "Reports — Shop Ledger" };

export default async function ReportsPage() {
  await requireRole("OWNER");
  return (
    <PlaceholderPage
      icon={BarChart3}
      title="Reports"
      phase={6}
      description="Daily / weekly / monthly / custom reports with sales vs received trend, category breakdown and peak hours will appear here."
    />
  );
}
