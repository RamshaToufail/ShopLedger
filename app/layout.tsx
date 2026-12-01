import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Shop Ledger",
  description: "Fast billing / POS for a busy shop — Rs. 80 and Rs. 120 price points.",
};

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
