import DemoControls from "./demo-controls";

const steps = [
  ["At home", "Tariro checks the numbers before saving her reading."],
  [
    "At the clinic",
    "The team sees why the reading needs review and who is following up.",
  ],
  [
    "Back with Tariro",
    "The reply appears once the clinician approves and sends it.",
  ],
];

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-6 sm:px-10 lg:px-16">
      <header className="flex items-center justify-between border-b border-[var(--border)] pb-5">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-[var(--primary)] text-lg font-bold text-white">
            C
          </span>
          <div>
            <p className="m-0 text-lg font-semibold">CareSignal</p>
            <p className="m-0 text-xs text-[var(--muted)]">
              Hypertension follow-up
            </p>
          </div>
        </div>
        <span className="rounded-full border border-[var(--border)] bg-white text-center px-3 py-1.5 text-xs font-medium text-[var(--muted)]">
          Fictional data only
        </span>
      </header>

      <section className="grid flex-1 items-center gap-7 py-9 lg:grid-cols-[1.15fr_0.85fr]">
        <div>
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.18em] text-[var(--primary)]">
            English · chiShona · isiNdebele
          </p>
          <h1 className="m-0 max-w-3xl text-4xl font-semibold leading-tight tracking-[-0.035em] sm:text-5xl">
            What happens after a patient shares a blood pressure reading?
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-[var(--muted)]">
            Follow one fictional case from Tariro Moyo’s first entry to the
            reply she receives from her care team.
          </p>
          <a
            className="mt-6 inline-block rounded-lg bg-[var(--primary)] px-5 py-3 font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-4"
            href="#demo-heading"
          >
            Start the walkthrough ↓
          </a>
        </div>

        <aside className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-7 shadow-[0_24px_80px_rgba(17,38,58,0.08)]">
          <h2 className="m-0 text-xl font-semibold">How the review works</h2>
          <ol className="mt-5 mb-0 grid list-none gap-5 p-0">
            {steps.map(([title, body], index) => (
              <li key={title} className="flex items-start gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-sm font-semibold text-[var(--primary)]"
                >
                  {index + 1}
                </span>
                <div>
                  <strong>{title}</strong>
                  <p className="mt-1 mb-0 text-sm leading-5 text-slate-600">
                    {body}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      </section>

      <DemoControls />

      <footer className="border-t border-[var(--border)] py-5 text-xs leading-5 text-[var(--muted)]">
        CareSignal does not diagnose conditions, recommend medication changes,
        replace a healthcare professional, or provide emergency services.
      </footer>
    </main>
  );
}
