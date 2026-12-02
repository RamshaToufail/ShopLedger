// Shared presentational bits for the Settings forms — no hooks,
// client-safe (imported by "use client" form components).

import type { LucideIcon } from "lucide-react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

export const inputClass =
  "h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-navy-900 outline-none transition placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-600/30 disabled:opacity-60";

export const labelClass =
  "mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-slate-500";

export type FormState = { error?: string; success?: string } | undefined;

export function FormMessage({ state }: { state: FormState }) {
  if (state?.error) {
    return (
      <p
        role="alert"
        className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-800"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{state.error}</span>
      </p>
    );
  }
  if (state?.success) {
    return (
      <p
        role="status"
        className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-800"
      >
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{state.success}</span>
      </p>
    );
  }
  return null;
}

export function SubmitButton({
  pending,
  label,
  pendingLabel = "Saving…",
  icon: Icon,
}: {
  pending: boolean;
  label: string;
  pendingLabel?: string;
  icon?: LucideIcon;
}) {
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-600 px-6 text-sm font-extrabold uppercase tracking-wide text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : Icon ? (
        <Icon className="h-5 w-5" />
      ) : null}
      {pending ? pendingLabel : label}
    </button>
  );
}

export function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-black text-navy-900">{title}</h2>
      {description && (
        <p className="mt-0.5 text-sm font-medium text-slate-500">
          {description}
        </p>
      )}
      <div className="mt-4 space-y-4">{children}</div>
    </section>
  );
}
