import type { Metadata } from "next";
import { KeyRound } from "lucide-react";
import { requireUser } from "@/lib/session";
import { ChangePasswordForm } from "@/components/settings/change-password-form";

export const metadata: Metadata = { title: "Change Password — Shop Ledger" };

// Reachable by BOTH roles (owner + cashier) — everyone changes their own
// password here. No role gate beyond being signed in.
export default async function AccountPasswordPage() {
  await requireUser();

  return (
    <div className="mx-auto w-full max-w-md">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-brand-700">
            <KeyRound className="h-6 w-6" strokeWidth={2} />
          </div>
          <div>
            <h1 className="text-lg font-black text-navy-900">Change Password</h1>
            <p className="text-xs font-medium text-slate-500">
              Apna password yahan badlein — koi aur (na owner, na cashier) aapka
              password nahi dekh sakta.
            </p>
          </div>
        </div>
        <div className="mt-5">
          <ChangePasswordForm />
        </div>
      </div>
    </div>
  );
}
