import { cookies } from "next/headers";
import { clinicians, isClinician, isPatient, patients } from "./demo-personas";

export const apiBase = (process.env.CARESIGNAL_API_URL ?? (process.env.CARESIGNAL_API_ORIGIN ? process.env.CARESIGNAL_API_ORIGIN.replace(/\/$/, "") + "/api/v1" : undefined) ?? process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000/api/v1").replace(/\/$/, "");
export const patientCookie = "caresignal-demo-patient";
export const clinicianCookie = "caresignal-demo-clinician";

export async function patientSession() {
  const id = (await cookies()).get(patientCookie)?.value;
  const fallback = process.env.CARESIGNAL_DEMO_PATIENT_USER_ID ?? patients[0].id;
  return id && isPatient(id) ? id : isPatient(fallback) ? fallback : patients[0].id;
}

export async function clinicianSession() {
  const id = (await cookies()).get(clinicianCookie)?.value;
  const fallback = process.env.CARESIGNAL_DEMO_CLINICIAN_USER_ID ?? clinicians[0].id;
  return id && isClinician(id) ? id : isClinician(fallback) ? fallback : clinicians[0].id;
}
