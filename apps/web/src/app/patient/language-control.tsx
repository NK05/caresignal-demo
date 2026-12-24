"use client";
import { useState } from "react";
import type { PatientLanguage } from "../../lib/patient-i18n";
import { workspaceText } from "../../lib/patient-workspace-text";

export default function LanguageControl({ language, disabled = false, onChanged, onBusyChange }: { language: PatientLanguage; disabled?: boolean; onChanged: (value: PatientLanguage) => void; onBusyChange?: (busy: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function change(value: string) {
    setBusy(true); onBusyChange?.(true); setError(false);
    try {
      const response = await fetch("/api/patient/preferences", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ preferred_language: value }) });
      const body = await response.json();
      if (!response.ok) throw new Error(typeof body.detail === "string" ? body.detail : "Cannot save language. Try again.");
      if (!["en", "sn", "nd"].includes(body.preferred_language)) throw new Error("Invalid language response");
      onChanged(body.preferred_language);
    } catch { setError(true); }
    finally { setBusy(false); onBusyChange?.(false); }
  }
  return <div><label className="grid gap-1 text-sm font-medium">Language / Mutauro / Ulimi<select className="min-h-12 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-950" value={language} disabled={disabled || busy} onChange={(event) => void change(event.target.value)}><option lang="en" value="en">English</option><option lang="sn" value="sn">chiShona</option><option lang="nd" value="nd">isiNdebele</option></select></label>{error ? <p role="alert" className="text-sm text-red-800">{workspaceText(language).languageError}</p> : null}</div>;
}
