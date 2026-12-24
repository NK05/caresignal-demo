import { NextRequest, NextResponse } from "next/server";
import { isClinician, isPatient } from "../../../lib/demo-personas";
import { apiBase, clinicianCookie, patientCookie } from "../../../lib/demo-session";

export async function POST(request: NextRequest) {
  // Keep browser-triggered mutations on this origin. Reset credentials stay server-side.
  // Next's internal URL can use localhost even when the browser uses 127.0.0.1.
  // Compare with the incoming Host, never an arbitrary forwarded host header.
  let sameOrigin = false;
  try {
    const origin = new URL(request.headers.get("origin") ?? "");
    sameOrigin = origin.host === (request.headers.get("host") ?? request.nextUrl.host)
      && origin.protocol === request.nextUrl.protocol;
  } catch { /* Missing or malformed origins cannot mutate demo state. */ }
  if (!sameOrigin) {
    return NextResponse.json({ detail: "Use the demo controls on this site." }, { status: 403 });
  }
  let payload;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ detail: "Invalid demo request." }, { status: 400 });
  }
  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ detail: "Invalid demo request." }, { status: 400 });
  }
  if (payload.action === "reset" || payload.action === "escalate") {
    const token = process.env.CARESIGNAL_DEMO_RESET_TOKEN;
    if (!token) return NextResponse.json({ detail: "Demo reset is not configured on this server." }, { status: 503 });
    if (payload.action === "reset" && payload.confirm !== true) return NextResponse.json({ detail: "Confirm resetting fictional data." }, { status: 400 });
    try {
      const response = await fetch(`${apiBase}/${payload.action === "reset" ? "demo/reset" : "system/escalations/run"}`, {
        method: "POST", cache: "no-store", signal: AbortSignal.timeout(15_000),
        headers: { [payload.action === "reset" ? "X-Demo-Reset-Token" : "X-Demo-System-Token"]: token },
      });
      if (!response.ok) return NextResponse.json({ detail: "The demo could not be reset." }, { status: response.status });
      return NextResponse.json({ status: payload.action === "reset" ? "reset" : "escalations_checked", synthetic_data: true });
    } catch {
      return NextResponse.json({ detail: "Cannot reach the demo service. Try again." }, { status: 503 });
    }
  }
  const id = payload.user_id;
  if (payload.action !== "select" || typeof id !== "string" || (!isPatient(id) && !isClinician(id))) {
    return NextResponse.json({ detail: "Choose one of the fictional demo personas." }, { status: 400 });
  }
  try {
    const response = await fetch(`${apiBase}/demo/session`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(15_000),
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ user_id: id }),
    });
    if (!response.ok) return NextResponse.json({ detail: "That demo persona is unavailable." }, { status: response.status });
    const session = await response.json();
    if (session.user_id !== id || session.role !== (isPatient(id) ? "patient" : "clinician")) {
      return NextResponse.json({ detail: "Unexpected demo persona response." }, { status: 502 });
    }
    const result = NextResponse.json({ display_name: session.display_name, role: session.role });
    result.cookies.set(isPatient(id) ? patientCookie : clinicianCookie, id, {
      httpOnly: true, sameSite: "strict", secure: request.nextUrl.protocol === "https:", path: "/", maxAge: 3600,
    });
    return result;
  } catch {
    return NextResponse.json({ detail: "Cannot reach the demo service. Try again." }, { status: 503 });
  }
}
