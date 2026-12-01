import type { LucideIcon } from "lucide-react";

type PlaceholderPageProps = {
  icon: LucideIcon;
  title: string;
  phase: number;
  description: string;
};

export function PlaceholderPage({
  icon: Icon,
  title,
  phase,
  description,
}: PlaceholderPageProps) {
  return (
    <div className="flex justify-center pt-6 sm:pt-14">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm sm:p-12">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50">
          <Icon className="h-8 w-8 text-brand-600" strokeWidth={2} />
        </div>
        <h2 className="mt-5 text-2xl font-bold text-navy-900">{title}</h2>
        <p className="mt-2 text-slate-600">{description}</p>
        <span className="mt-6 inline-flex items-center rounded-full bg-amber-50 px-4 py-2 text-xs font-bold uppercase tracking-wider text-amber-800 ring-1 ring-amber-200">
          Coming in Phase {phase}
        </span>
      </div>
    </div>
  );
}
