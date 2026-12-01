import type { Metadata } from "next";
import { History } from "lucide-react";
import { PlaceholderPage } from "@/components/placeholders/placeholder-page";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Sales History — Shop Ledger" };

export default async function SalesHistoryPage() {
  await requireUser();
  return (
    <PlaceholderPage
      icon={History}
      title="Sales History"
      phase={4}
      description="Summary cards, search by bill number, date filter and the paginated bill list with receipt view will appear here."
    />
  );
}
