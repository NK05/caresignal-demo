import { apiBase, patientSession } from "../../../../../../lib/demo-session";
import { NextResponse } from "next/server";


export async function POST(request: Request, context: { params: Promise<{ submissionId: string; action: string }> }) {
  const { submissionId, action } = await context.params;
  if (!new Set(["confirm", "reject", "correct"]).has(action)) return NextResponse.json({ detail: "Unsupported action" }, { status: 404 });
  try {
    const patientId = await patientSession();
    const response = await fetch(`${apiBase}/patient/submissions/${encodeURIComponent(submissionId)}/${action}`, {
      method: "POST",
      headers: { "X-Demo-Session": patientId, ...(action === "correct" ? { "Content-Type": "application/json" } : {}) },
      ...(action === "correct" ? { body: await request.text() } : {}),
    });
    const body = await response.json();
    return NextResponse.json(body, { status: response.status });
  } catch {
    return NextResponse.json({ detail: "Cannot reach the CareSignal API." }, { status: 503 });
  }
}
