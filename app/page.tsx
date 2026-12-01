const quickFacts = [
  { label: "Fixed price 1", value: "Rs. 80" },
  { label: "Fixed price 2", value: "Rs. 120" },
  { label: "Currency", value: "Pakistani Rupee (integers only)" },
];

export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <section className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-12">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">
          Shop Ledger
        </p>
        <h1 className="mt-2 text-3xl font-bold text-navy-900 sm:text-4xl">
          Busy shop ka fastest billing / POS
        </h1>
        <p className="mt-3 text-slate-600">
          Phase 1 setup complete hai — project skeleton, Prisma schema, seed
          script aur base configuration ready hain. Billing screens upcoming
          phases mein aayenge.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {quickFacts.map((fact) => (
            <div
              key={fact.label}
              className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200"
            >
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                {fact.label}
              </p>
              <p className="mt-1 text-lg font-semibold text-navy-900">
                {fact.value}
              </p>
            </div>
          ))}
        </div>

        <p className="mt-6 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          Next phases: Auth + layout (Phase 2) · New Bill screen (Phase 3) ·
          Sales History &amp; Receipt (Phase 4)
        </p>
      </section>
    </main>
  );
}
