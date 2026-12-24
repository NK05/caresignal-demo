import { apiBase, patientSession } from "../../../../lib/demo-session";
import { NextResponse } from "next/server";


export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const patientId = await patientSession();
    const headers = { Accept: "application/json", "X-Demo-Session": patientId };
    const responses = await Promise.all([
      fetch(`${apiBase}/patient/profile`, { cache: "no-store", headers }),
      fetch(`${apiBase}/patient/readings`, { cache: "no-store", headers }),
      fetch(`${apiBase}/patient/follow-up`, { cache: "no-store", headers }),
      fetch(`${apiBase}/patient/submissions/pending`, { cache: "no-store", headers }),
    ]);
    if (responses.some((response) => !response.ok)) throw new Error("Patient API unavailable");
    const [profile, readings, follow_up, pending_submissions] = await Promise.all(responses.map((response) => response.json()));
    return NextResponse.json({ profile, readings, follow_up, pending_submissions });
  } catch {
    return NextResponse.json({ detail: "Cannot load the synthetic patient workspace." }, { status: 503 });
  }
}
