import { apiBase, patientSession } from "../../../../lib/demo-session";
import { NextResponse } from "next/server";


export async function POST(request: Request) {
  try {
    const patientId = await patientSession();
    const response = await fetch(`${apiBase}/patient/submissions/structured`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Demo-Session": patientId },
      body: await request.text(),
    });
    const body = await response.json();
    return NextResponse.json(body, { status: response.status });
  } catch {
    return NextResponse.json({ detail: "Cannot reach the CareSignal API." }, { status: 503 });
  }
}
