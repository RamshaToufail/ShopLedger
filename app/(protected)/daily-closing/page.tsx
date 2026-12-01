import type { Metadata } from "next";
import { CalendarCheck2 } from "lucide-react";
import { PlaceholderPage } from "@/components/placeholders/placeholder-page";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "Daily Closing — Shop Ledger" };

export default async function DailyClosingPage() {
  await requireRole("OWNER");
  return (
    <PlaceholderPage
      icon={CalendarCheck2}
      title="Daily Closing"
      phase={5}
      description="Expected cash vs actual drawer cash, difference, notes and the locked end-of-day record will appear here."
    />
  );
}
