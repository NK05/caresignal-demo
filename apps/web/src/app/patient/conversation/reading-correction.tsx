"use client";
import { useState, type FormEvent } from "react";
import { contextCodes, reasonCodes, valueLabel, workspaceText } from "../../../lib/patient-workspace-text";
import type { PatientLanguage } from "../../../lib/patient-i18n";
import type { ReadingCandidate } from "../reading-details";
const field = "min-h-12 min-w-0 rounded-lg border border-slate-300 px-3 text-base";
export default function ReadingCorrection({ candidate, language, busy, onReview, onCancel }: {
  candidate: ReadingCandidate; language: PatientLanguage; busy: boolean;
  onReview: (candidate: ReadingCandidate) => Promise<void>; onCancel: () => void;
}) {
  const t = workspaceText(language);
  const [medication, setMedication] = useState(candidate.medication_taken);
  const [reason, setReason] = useState(candidate.missed_medication_reason_code ?? "");
  const [invalid, setInvalid] = useState(false);
  const date = new Date(candidate.measured_at);
  const localTime = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const measured = String(form.get("measured_at"));
    try {
      const payload: ReadingCandidate = {
        systolic: Number(form.get("systolic")), diastolic: Number(form.get("diastolic")),
        // Preserve original seconds when the minute-level field was not edited.
        measured_at: measured === localTime ? candidate.measured_at : new Date(measured).toISOString(),
        medication_taken: String(form.get("medication_taken")),
        missed_medication_reason_code: medication === "no" ? reason || null : null,
        context_codes: form.getAll("context_codes").map(String),
        note: String(form.get("note") ?? "").trim() || null,
      };
      setInvalid(false); void onReview(payload);
    } catch { setInvalid(true); }
  }
  return <form aria-label={t.correct} className="grid gap-4 rounded-2xl border border-emerald-300 bg-white p-5 sm:grid-cols-2" onSubmit={submit}>
    <h2 className="m-0 text-lg font-semibold sm:col-span-2">{t.correct}</h2>
    <p className="m-0 text-sm sm:col-span-2">{t.pending}</p>
    <fieldset disabled={busy} className="contents">
      <label className="grid gap-1 text-sm font-medium">{t.systolic}<input className={field} name="systolic" type="number" inputMode="numeric" min="40" max="300" required defaultValue={candidate.systolic} /></label>
      <label className="grid gap-1 text-sm font-medium">{t.diastolic}<input className={field} name="diastolic" type="number" inputMode="numeric" min="20" max="200" required defaultValue={candidate.diastolic} /></label>
      <label className="grid gap-1 text-sm font-medium">{t.measured}<input className={field} name="measured_at" type="datetime-local" required defaultValue={localTime} /></label>
      <label className="grid gap-1 text-sm font-medium">{t.medication}<select className={field} name="medication_taken" value={medication} onChange={event => setMedication(event.target.value)}><option value="yes">{t.yes}</option><option value="no">{t.no}</option><option value="prefer_not_to_say">{t.prefer_not_to_say}</option></select></label>
      {medication === "no" ? <label className="grid gap-1 text-sm font-medium sm:col-span-2">{t.reason}<select className={field} name="missed_medication_reason_code" value={reason} onChange={event => setReason(event.target.value)}><option value="">{t.none}</option>{reasonCodes.map(code => <option value={code} key={code}>{valueLabel(code, language)}</option>)}</select></label> : null}
      <fieldset className="grid gap-2 rounded-lg border border-slate-200 p-3 sm:col-span-2"><legend className="px-1 text-sm font-semibold">{t.context}</legend>{contextCodes.map(code => <label key={code} className="flex min-h-12 items-center gap-3 text-sm"><input type="checkbox" className="size-5 accent-emerald-800" name="context_codes" value={code} defaultChecked={candidate.context_codes.includes(code)} />{valueLabel(code, language)}</label>)}</fieldset>
      <label className="grid gap-1 text-sm font-medium sm:col-span-2">{t.note}<textarea name="note" maxLength={500} className="min-h-24 rounded-lg border border-slate-300 p-3 text-base" defaultValue={candidate.note ?? ""} /></label>
      {invalid ? <p role="alert" className="text-sm text-rose-800 sm:col-span-2">{t.validation}</p> : null}
      <div className="flex flex-wrap gap-3 sm:col-span-2"><button className="min-h-12 rounded-lg bg-[#075e54] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50" type="submit">{t.review}</button><button className="min-h-12 px-4 text-sm font-semibold" type="button" onClick={onCancel}>{t.cancel}</button></div>
    </fieldset>
  </form>;
}
