import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Store } from "lucide-react";
import { LoginForm } from "./login-form";
import { getSession, homePathForRole } from "@/lib/session";
import { getShopSettings } from "@/lib/settings";

export async function generateMetadata(): Promise<Metadata> {
  const shop = await getShopSettings();
  return { title: `Sign In — ${shop.shopName}` };
}

export default async function LoginPage() {
  // Already signed in? Go straight to the role home.
  const session = await getSession();
  if (session) redirect(homePathForRole(session.role));
  const shop = await getShopSettings();

  return (
    <main className="flex min-h-screen items-center justify-center bg-navy-900 p-4 sm:p-8">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl sm:p-10">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-600">
            <Store className="h-9 w-9 text-white" strokeWidth={2.2} />
          </div>
          <h1 className="mt-4 break-words text-3xl font-bold text-navy-900">
            {shop.shopName}
          </h1>
          <p className="mt-1 text-sm font-medium text-slate-500">
            Sign in to start billing
          </p>
        </div>

        <LoginForm />

        <p className="mt-6 text-center text-xs text-slate-400">
          Authorized staff only · Sessions expire after 12 hours
        </p>
      </div>
    </main>
  );
}
