"use client";

import { useActionState } from "react";
import { KeyRound, Loader2, LogIn } from "lucide-react";
import {
  changePassword,
  type SettingsFormState,
} from "@/lib/actions/settings";
import { MIN_PASSWORD_LENGTH } from "@/lib/password";
import { FormMessage, inputClass, labelClass } from "@/components/settings/form-bits";

export function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState<SettingsFormState, FormData>(
    changePassword,
    undefined,
  );

  return (
    <form action={formAction} className="space-y-4">
      <FormMessage state={state} />

      <div>
        <label htmlFor="currentPassword" className={labelClass}>
          Current Password
        </label>
        <input
          id="currentPassword"
          name="currentPassword"
          type="password"
          required
          autoComplete="current-password"
          autoFocus
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="newPassword" className={labelClass}>
          New Password
        </label>
        <input
          id="newPassword"
          name="newPassword"
          type="password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="confirmPassword" className={labelClass}>
          Confirm New Password
        </label>
        <input
          id="confirmPassword"
          name="confirmPassword"
          type="password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
          className={inputClass}
        />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-medium leading-relaxed text-slate-600">
        <p className="font-extrabold uppercase tracking-wide text-slate-500">
          Rules
        </p>
        <ul className="mt-1 list-inside list-disc space-y-0.5">
          <li>Kam az kam {MIN_PASSWORD_LENGTH} characters.</li>
          <li>Current password se alag hona chahiye.</li>
          <li>
            Aam/weak passwords reject hote hain (e.g. owner123, cashier123,
            password123).
          </li>
        </ul>
        <p className="mt-2 flex items-center gap-1.5 font-semibold text-navy-900">
          <LogIn className="h-4 w-4" />
          Change ke baad aap automatically logout ho kar login screen par chale
          jayenge.
        </p>
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-600 px-6 text-sm font-extrabold uppercase tracking-wide text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <KeyRound className="h-5 w-5" />
        )}
        {pending ? "Changing…" : "Change Password"}
      </button>
    </form>
  );
}
