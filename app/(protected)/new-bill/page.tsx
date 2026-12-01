import type { Metadata } from "next";
import { ReceiptText } from "lucide-react";
import { PlaceholderPage } from "@/components/placeholders/placeholder-page";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "New Bill — Shop Ledger" };

export default async function NewBillPage() {
  await requireUser();
  return (
    <PlaceholderPage
      icon={ReceiptText}
      title="New Bill"
      phase={3}
      description="Two big Rs. 80 / Rs. 120 buttons, Other Price rows, received amount quick buttons and Save Bill will appear here."
    />
  );
}
