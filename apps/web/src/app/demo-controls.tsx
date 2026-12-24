"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { clinicians, patients } from "../lib/demo-personas";

export default function DemoControls() {
  const router = useRouter();
  const [patient, setPatient] = useState<string>(patients[0].id);
  const [clinician, setClinician] = useState<string>(clinicians[0].id);
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function run(payload: object, destination?: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(
          body.detail ?? "The demo action could not be completed.",
        );
      if (destination) router.push(destination);
      else {
        setConfirmReset(false);
        setNotice(
          body.status === "reset"
            ? "Fictional data restored. You can start a fresh walkthrough."
            : "Overdue review check recorded. Open the clinician queue to inspect the audit timeline.",
        );
      }
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The demo action could not be completed.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="demo-heading"
      className="mb-10 rounded-2xl border border-[var(--border)] bg-white p-5 sm:p-8"
    >
      <h2
        id="demo-heading"
        tabIndex={-1}
        className="scroll-mt-5 m-0 text-2xl font-semibold"
      >
        Explore CareSignal
      </h2>
      <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
        Start with Tariro Moyo. You can switch roles at any time. Use fictional
        information only.
      </p>
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <div className="grid min-w-0 gap-3">
          <p className="m-0 text-sm leading-6 text-slate-600">
            Select <strong>Record blood pressure</strong>. For this example,
            enter <strong>186 / 122</strong> and the current time.
          </p>
          <label htmlFor="demo-patient" className="text-sm font-semibold">
            Choose a patient
          </label>
          <select
            id="demo-patient"
            className="min-h-12 min-w-0 w-full rounded-lg border border-[var(--border)] bg-white px-3 text-base"
            value={patient}
            onChange={(event) => setPatient(event.target.value)}
            disabled={busy}
          >
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.language}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            className="rounded-lg bg-[var(--primary)] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
            onClick={() =>
              void run({ action: "select", user_id: patient }, "/patient")
            }
          >
            Continue as patient
          </button>
        </div>
        <div className="grid min-w-0 gap-3">
          <p className="m-0 text-sm leading-6 text-slate-600">
            After Tariro confirms, open <strong>CS-PAT-001</strong> as Dr Chipo
            Moyo to review her case.
          </p>
          <label htmlFor="demo-clinician" className="text-sm font-semibold">
            Choose a clinician
          </label>
          <select
            id="demo-clinician"
            className="min-h-12 min-w-0 w-full rounded-lg border border-[var(--border)] bg-white px-3 text-base"
            value={clinician}
            onChange={(event) => setClinician(event.target.value)}
            disabled={busy}
          >
            {clinicians.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            className="rounded-lg border border-[var(--primary)] px-4 py-3 text-sm font-semibold text-[var(--primary)] disabled:opacity-50"
            onClick={() =>
              void run({ action: "select", user_id: clinician }, "/clinician")
            }
          >
            Continue as clinician
          </button>
        </div>
      </div>
      <p className="mt-5 text-sm leading-6 text-[var(--muted)]">
        This walkthrough works without AI. Messages stay inside the simulator.
      </p>
      {error ? (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-900"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          role="status"
          className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900"
        >
          {notice}
        </p>
      ) : null}
      <details
        className="mt-5 border-t border-[var(--border)] pt-4"
        onToggle={(e) => {
          if (!e.currentTarget.open) setConfirmReset(false);
        }}
      >
        <summary className="cursor-pointer text-sm font-semibold text-[var(--primary)]">
          Demo settings
        </summary>
        <button
          type="button"
          disabled={busy}
          className="mt-4 min-h-12 text-sm font-semibold underline underline-offset-4"
          onClick={() => void run({ action: "escalate" })}
        >
          Check for overdue reviews
        </button>
        <div className="mt-5 border-t border-[var(--border)] pt-4">
          {confirmReset ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="m-0 text-sm">
                Discard all demo changes and restore fictional data?
              </p>
              <button
                type="button"
                disabled={busy}
                className="rounded-lg border border-red-300 px-4 py-3 text-sm font-semibold text-red-900"
                onClick={() => void run({ action: "reset", confirm: true })}
              >
                Confirm reset
              </button>
              <button
                type="button"
                disabled={busy}
                className="px-4 py-3 text-sm"
                onClick={() => setConfirmReset(false)}
              >
                Keep changes
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busy}
              className="text-sm font-semibold underline underline-offset-4"
              onClick={() => setConfirmReset(true)}
            >
              Reset fictional data
            </button>
          )}
        </div>
      </details>
    </section>
  );
}
