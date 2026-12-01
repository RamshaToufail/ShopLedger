import type { Metadata } from "next";
import { Settings } from "lucide-react";
import { PlaceholderPage } from "@/components/placeholders/placeholder-page";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "Settings — Shop Ledger" };

export default async function SettingsPage() {
  await requireRole("OWNER");
  return (
    <PlaceholderPage
      icon={Settings}
      title="Settings"
      phase={7}
      description="Shop info, fixed prices (Rs. 80 / Rs. 120), receipt header/footer, paper width and change password will appear here."
    />
  );
}
