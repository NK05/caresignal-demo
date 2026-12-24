import { apiBase, patientSession } from "../../../../../lib/demo-session";
import { NextResponse } from "next/server";

export async function POST() {
  try {
    const patientId = await patientSession();
    const response = await fetch(apiBase + "/patient/conversation/example", {
      method: "POST", cache: "no-store", headers: { "X-Demo-Session": patientId },
    });
    return NextResponse.json(await response.json(), { status: response.status });
  } catch {
    return NextResponse.json({ detail: "Cannot start the prepared example." }, { status: 503 });
  }
}
