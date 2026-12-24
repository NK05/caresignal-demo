import { apiBase, patientSession } from "../../../../lib/demo-session";
import { NextRequest, NextResponse } from "next/server";



export async function GET() {
  try {
    const patientId = await patientSession();
    const response = await fetch(`${apiBase}/patient/conversation`, {
      cache: "no-store",
      headers: { Accept: "application/json", "Content-Type": "application/json", "X-Demo-Session": patientId },
    });
    const body = await response.json();
    return NextResponse.json(response.ok ? { ...body, draft_scope: patientId } : body, { status: response.status });
  } catch {
    return NextResponse.json(
      { detail: "Cannot load the synthetic conversation." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const patientId = await patientSession();
    const payload = await request.json();
    const { draft_scope: draftScope, ...messagePayload } = payload;
    if (draftScope && draftScope !== patientId) return NextResponse.json({ detail: "Patient selection changed. Reload the conversation before sending." }, { status: 409 });
    const response = await fetch(`${apiBase}/patient/conversation/messages`, {
      method: "POST",
      cache: "no-store",
      headers: { Accept: "application/json", "Content-Type": "application/json", "X-Demo-Session": patientId },
      body: JSON.stringify(messagePayload),
    });
    const body = await response.json();
    return NextResponse.json(body, { status: response.status });
  } catch {
    return NextResponse.json(
      { detail: "Cannot send the synthetic conversation message." },
      { status: 503 },
    );
  }
}
