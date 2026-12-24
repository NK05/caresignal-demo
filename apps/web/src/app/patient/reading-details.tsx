import { valueLabel, workspaceText } from "../../lib/patient-workspace-text";
export interface ReadingCandidate {
  systolic: number;
  diastolic: number;
  measured_at: string;
  medication_taken: string;
  missed_medication_reason_code?: string | null;
  context_codes: string[];
  note?: string | null;
}
export default function ReadingDetails({
  candidate,
  language,
}: {
  candidate: ReadingCandidate;
  language?: string;
}) {
  const t = workspaceText(language);
  return (
    <div>
      <p className="mb-0 mt-4 text-3xl font-semibold">
        {candidate.systolic} / {candidate.diastolic}
      </p>
      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-semibold">{t.measured}</dt>
          <dd className="m-0">
            {new Date(candidate.measured_at).toLocaleString()}
          </dd>
        </div>
        <div>
          <dt className="font-semibold">{t.medication}</dt>
          <dd className="m-0">
            {valueLabel(candidate.medication_taken, language)}
          </dd>
        </div>
        {(candidate.medication_taken === "no" ||
          candidate.missed_medication_reason_code) && (
          <div>
            <dt className="font-semibold">{t.reason}</dt>
            <dd className="m-0">
              {candidate.missed_medication_reason_code
                ? valueLabel(candidate.missed_medication_reason_code, language)
                : t.none}
            </dd>
          </div>
        )}
        {candidate.context_codes.length > 0 && (
          <div>
            <dt className="font-semibold">{t.context}</dt>
            <dd className="m-0">
              {candidate.context_codes.length
                ? candidate.context_codes
                    .map((c) => valueLabel(c, language))
                    .join(", ")
                : t.none}
            </dd>
          </div>
        )}
        {candidate.note?.trim() && (
          <div className="sm:col-span-2">
            <dt className="font-semibold">{t.note}</dt>
            <dd className="m-0 whitespace-pre-wrap break-words">
              {candidate.note || t.none}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
