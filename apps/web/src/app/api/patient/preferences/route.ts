import { NextRequest, NextResponse } from "next/server";
import { apiBase, patientSession } from "../../../../lib/demo-session";

export async function PATCH(request: NextRequest) {
  try {
    const origin = new URL(request.headers.get("origin") ?? "");
    if (origin.host !== (request.headers.get("host") ?? request.nextUrl.host) || origin.protocol !== request.nextUrl.protocol) {
      return NextResponse.json({ detail: "Use the language control on this site." }, { status: 403 });
    }
  } catch { return NextResponse.json({ detail: "Use the language control on this site." }, { status: 403 }); }
  let payload;
  try { payload = await request.json(); } catch { return NextResponse.json({ detail: "Invalid preference request." }, { status: 400 }); }
  try {
    const response = await fetch(apiBase + "/patient/preferences", {
      method: "PATCH", cache: "no-store", signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json", "X-Demo-Session": await patientSession() },
      body: JSON.stringify(payload),
    });
    return NextResponse.json(await response.json(), { status: response.status });
  } catch { return NextResponse.json({ detail: "Cannot save language. Try again." }, { status: 503 }); }
}
