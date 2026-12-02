import type { Metadata } from "next";
import "./globals.css";
import { getShopSettings } from "@/lib/settings";

export async function generateMetadata(): Promise<Metadata> {
  const shop = await getShopSettings();
  return {
    title: shop.shopName,
    description: "Fast billing / POS for a busy shop.",
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-100 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
