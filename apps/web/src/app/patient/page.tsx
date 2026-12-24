"use client";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { patientText, type PatientLanguage } from "../../lib/patient-i18n";
import {
  contextCodes,
  reasonCodes,
  valueLabel,
  workspaceText,
} from "../../lib/patient-workspace-text";
import LanguageControl from "./language-control";
import ReadingDetails, { type ReadingCandidate } from "./reading-details";

interface HomeData {
  pending_submissions?: PendingSubmission[];
  profile: {
    display_name: string;
    synthetic_identifier: string;
    preferred_language: PatientLanguage;
  };
  readings: Array<{
    id: string;
    systolic: number;
    diastolic: number;
    measured_at: string;
  }>;
  follow_up: {
    status: string;
    message: string;
    latest_care_message: { content: string; sent_at: string } | null;
  };
}
interface PendingSubmission {
  id: string;
  candidate_payload: ReadingCandidate;
}
const field =
  "min-h-12 min-w-0 rounded-lg border border-slate-300 px-3 text-base";
const button =
  "min-h-12 rounded-lg bg-[#075e54] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50";
export default function PatientPage() {
  const [home, setHome] = useState<HomeData | null>(null);
  const [error, setError] = useState<
    "loadError" | "saveError" | "actionError" | "validation" | null
  >(null);
  const [showForm, setShowForm] = useState(false);
  const [pending, setPending] = useState<PendingSubmission | null>(null);
  const [busy, setBusy] = useState(false);
  const [languageBusy, setLanguageBusy] = useState(false);
  const [medication, setMedication] = useState("yes");
  const [acknowledgement, setAcknowledgement] = useState<string | null>(null);
  const language = home?.profile.preferred_language ?? "en";
  const t = workspaceText(language);
  async function loadHome(preserveEditingId?: string) {
    setError(null);
    try {
      const response = await fetch("/api/patient/home", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.detail ?? "Unable to load patient workspace.");
      setHome(body);
      const recovered = body.pending_submissions?.[0] ?? null;
      setPending(recovered);
      if (recovered && recovered.id !== preserveEditingId) setShowForm(false);
      return recovered;
    } catch {
      setError("loadError");
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/patient/home", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.detail ?? "Unable to load patient workspace.");
        return body as HomeData;
      })
      .then((body) => {
        if (active) {
          setHome(body);
          setPending(body.pending_submissions?.[0] ?? null);
        }
      })
      .catch(() => {
        if (active) setError("loadError");
      });
    return () => {
      active = false;
    };
  }, []);

  async function submitReading(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const measured = String(form.get("measured_at"));
    const payload = {
      systolic: Number(form.get("systolic")),
      diastolic: Number(form.get("diastolic")),
      measured_at: new Date(measured).toISOString(),
      medication_taken: form.get("medication_taken"),
      context_codes: form.getAll("context_codes"),
      missed_medication_reason_code:
        form.get("medication_taken") === "no"
          ? form.get("missed_medication_reason_code") || null
          : null,
      note: String(form.get("note") ?? "").trim() || null,
    };
    try {
      const response = await fetch(
        pending
          ? `/api/patient/submissions/${pending.id}/correct`
          : "/api/patient/submissions",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const body = await response.json();
      if (!response.ok)
        throw new Error(
          Array.isArray(body.detail) ? t.validation : body.detail,
        );
      setPending(body.revised_submission ?? body);
      setShowForm(false);
    } catch {
      // A lost response may still mean the server created the candidate. Recover it
      // before permitting another submission; preserve unsent form fields otherwise.
      const recovered = await loadHome(pending?.id);
      setError(recovered && recovered.id !== pending?.id ? null : "saveError");
    } finally {
      setBusy(false);
    }
  }

  async function finish(action: "confirm" | "reject") {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/patient/submissions/${pending.id}/${action}`,
        { method: "POST" },
      );
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.detail ?? "Unable to complete confirmation.");
      setAcknowledgement(
        action === "confirm" ? body.acknowledgement : t.cancelled,
      );
      setPending(null);
      await loadHome();
    } catch {
      setError("actionError");
    } finally {
      setBusy(false);
    }
  }

  const latest = home?.readings[0];
  const candidate = pending?.candidate_payload;
  function editReading() {
    setMedication(candidate?.medication_taken ?? "yes");
    setShowForm(true);
    setAcknowledgement(null);
  }
  const measurementDefault = candidate
    ? new Date(
        new Date(candidate.measured_at).getTime() -
          new Date(candidate.measured_at).getTimezoneOffset() * 60000,
      )
        .toISOString()
        .slice(0, 16)
    : undefined;
  return (
    <div lang={language} className="min-h-screen bg-[#f4f7f9] text-slate-950">
      <header className="bg-[#063f3a] text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-4 sm:px-6">
          <Link className="font-semibold" href="/">
            CareSignal
          </Link>
          <span className="rounded-full border border-white/20 px-3 py-1 text-xs">
            {t.synthetic}
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-7 sm:px-6">
        <div className="flex flex-wrap justify-between gap-4">
          <div>
            <p className="m-0 text-xs font-semibold uppercase tracking-widest text-[#08766b]">
              {t.home}
            </p>
            <h1 className="mb-0 mt-2 text-3xl font-semibold">
              {t.hello} {home?.profile.display_name ?? t.patient}
            </h1>
            <p className="text-sm text-slate-500">
              {home?.profile.synthetic_identifier}
            </p>
          </div>
          <LanguageControl
            onBusyChange={setLanguageBusy}
            language={language}
            disabled={!home || busy || Boolean(pending) || showForm}
            onChanged={(value) => {
              setHome((current) =>
                current
                  ? {
                      ...current,
                      profile: {
                        ...current.profile,
                        preferred_language: value,
                      },
                    }
                  : current,
              );
              setAcknowledgement(null);
            }}
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            className="rounded-xl border border-[#075e54] bg-white px-5 py-3 text-sm font-semibold text-[#075e54]"
            href="/patient/conversation"
          >
            {t.conversation}
          </Link>
          <button
            className={button}
            onClick={editReading}
            disabled={!home || Boolean(pending) || busy || languageBusy}
            type="button"
          >
            {t.record}
          </button>
        </div>
        {error ? (
          <p
            role="alert"
            className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-800"
          >
            {t[error]}
            <button
              className="ml-3 min-h-12 font-semibold underline"
              onClick={() => void loadHome()}
              type="button"
            >
              {t.reload}
            </button>
          </p>
        ) : null}
        {language === "en" &&
          home?.profile.synthetic_identifier === "CS-PAT-001" &&
          showForm &&
          !pending && (
            <p className="mt-4 rounded-xl bg-teal-50 p-4 text-sm text-teal-950">
              For the walkthrough, enter 186 for systolic, 122 for diastolic and
              the current time.
            </p>
          )}
        {acknowledgement ? (
          <p
            role="status"
            className="mt-5 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900"
          >
            {acknowledgement}
          </p>
        ) : null}
        {showForm ? (
          <form
            className="mt-5 grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2"
            onSubmit={submitReading}
          >
            <h2 className="m-0 text-xl font-semibold sm:col-span-2">
              {t.formTitle}
            </h2>
            <label className="grid gap-1 text-sm font-medium">
              {t.systolic}
              <input
                className={field}
                max="300"
                min="40"
                name="systolic"
                defaultValue={candidate?.systolic}
                required
                inputMode="numeric"
                type="number"
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              {t.diastolic}
              <input
                className={field}
                max="200"
                min="20"
                name="diastolic"
                defaultValue={candidate?.diastolic}
                required
                inputMode="numeric"
                type="number"
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              {t.measured}
              <input
                className={field}
                name="measured_at"
                defaultValue={measurementDefault}
                required
                type="datetime-local"
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              {t.medication}
              <select
                className={field}
                name="medication_taken"
                value={medication}
                onChange={(event) => setMedication(event.target.value)}
              >
                <option value="yes">{t.yes}</option>
                <option value="no">{t.no}</option>
                <option value="prefer_not_to_say">{t.prefer_not_to_say}</option>
              </select>
            </label>
            {medication === "no" ? (
              <label className="grid gap-1 text-sm font-medium sm:col-span-2">
                {t.reason}
                <select
                  className={field}
                  name="missed_medication_reason_code"
                  defaultValue={candidate?.missed_medication_reason_code ?? ""}
                >
                  <option value="">{t.none}</option>
                  {reasonCodes.map((code) => (
                    <option key={code} value={code}>
                      {valueLabel(code, language)}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <fieldset className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:col-span-2">
              <legend className="px-1 text-sm font-semibold">
                {t.context}
              </legend>
              {contextCodes.map((code) => (
                <label
                  key={code}
                  className="flex min-h-12 items-center gap-3 text-sm"
                >
                  <input
                    name="context_codes"
                    value={code}
                    defaultChecked={candidate?.context_codes.includes(code)}
                    type="checkbox"
                    className="size-5 accent-emerald-800"
                  />
                  {valueLabel(code, language)}
                </label>
              ))}
            </fieldset>
            <label className="grid gap-1 text-sm font-medium sm:col-span-2">
              {t.note}
              <textarea
                name="note"
                defaultValue={candidate?.note ?? ""}
                maxLength={500}
                className="min-h-24 rounded-lg border border-slate-300 p-3 text-base"
              />
            </label>
            <div className="flex flex-wrap gap-3 sm:col-span-2">
              <button
                className={button}
                disabled={busy || languageBusy}
                type="submit"
              >
                {t.review}
              </button>
              <button
                className="min-h-12 px-4 text-sm font-semibold"
                onClick={() => setShowForm(false)}
                type="button"
              >
                {t.cancel}
              </button>
            </div>
          </form>
        ) : null}
        {pending && !showForm ? (
          <section
            aria-labelledby="confirm-heading"
            className="mt-5 rounded-2xl border border-amber-200 bg-white p-5 shadow-sm"
          >
            <p className="m-0 text-xs font-semibold uppercase text-amber-800">
              {t.pending}
            </p>
            <h2
              className="mb-0 mt-2 text-xl font-semibold"
              id="confirm-heading"
            >
              {t.confirmTitle}
            </h2>
            <ReadingDetails
              candidate={pending.candidate_payload}
              language={language}
            />
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                className={button}
                disabled={busy || languageBusy}
                onClick={() => void finish("confirm")}
                type="button"
              >
                {t.confirm}
              </button>
              <button
                className="min-h-12 rounded-lg border border-slate-300 px-5 py-3 text-sm font-semibold"
                disabled={busy || languageBusy}
                onClick={() => void finish("reject")}
                type="button"
              >
                {t.reject}
              </button>
              <button
                className="min-h-12 rounded-lg border border-slate-300 px-5 py-3 text-sm font-semibold"
                disabled={busy || languageBusy}
                onClick={editReading}
                type="button"
              >
                {t.correct}
              </button>
            </div>
          </section>
        ) : null}
        {language === "en" &&
          acknowledgement &&
          acknowledgement !== t.cancelled &&
          !pending &&
          !showForm && (
            <div className="mt-4 text-sm leading-6">
              <Link
                className="font-semibold underline underline-offset-4"
                href="/#demo-heading"
              >
                Switch to the clinician demo →
              </Link>{" "}
              Choose a clinician and look for{" "}
              {home?.profile.synthetic_identifier} in the queue.
            </div>
          )}
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <section
            aria-labelledby="follow-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5"
          >
            <h2 className="m-0 text-lg font-semibold" id="follow-heading">
              {t.follow}
            </h2>
            <p className="mb-0 mt-3 text-sm leading-6">
              {home
                ? (t[home.follow_up.status as keyof typeof t] ??
                  home.follow_up.message)
                : t.loading}
            </p>
            {home?.follow_up.latest_care_message ? (
              <div className="mt-4 rounded-xl bg-emerald-50 p-4">
                <p className="m-0 text-xs font-semibold">{t.careTeam}</p>
                <p className="mb-0 mt-2 text-sm leading-6">
                  {home.follow_up.latest_care_message.content}
                </p>
              </div>
            ) : null}
          </section>
          <section
            aria-labelledby="latest-heading"
            className="rounded-2xl border border-slate-200 bg-white p-5"
          >
            <h2 className="m-0 text-lg font-semibold" id="latest-heading">
              {t.latest}
            </h2>
            {latest ? (
              <>
                <p className="mb-0 mt-3 text-3xl font-semibold">
                  {latest.systolic} / {latest.diastolic}
                </p>
                <p className="mb-0 mt-2 text-xs text-slate-500">
                  {new Date(latest.measured_at).toLocaleString()}
                </p>
              </>
            ) : (
              <p className="text-sm">{home ? t.empty : t.loading}</p>
            )}
          </section>
        </div>
        <section
          aria-labelledby="recent-heading"
          className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <h2 className="m-0 text-lg font-semibold" id="recent-heading">
            {t.recent}
          </h2>
          <ul className="mt-4 grid list-none gap-3 p-0">
            {home?.readings.slice(0, 10).map((reading) => (
              <li
                key={reading.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-sm"
              >
                <strong>
                  {reading.systolic} / {reading.diastolic}
                </strong>
                <span>{new Date(reading.measured_at).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        </section>
        <p className="mt-6 text-center text-xs leading-5 text-slate-600">
          {patientText(language).safety}
        </p>
        <p className="text-center text-xs text-slate-500">
          {t.translationNote}
        </p>
      </main>
    </div>
  );
}
