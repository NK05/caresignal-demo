import { apiBase, clinicianSession } from "../../../../lib/demo-session";
import { NextRequest, NextResponse } from "next/server";


export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const clinicianUserId = await clinicianSession();

  try {
    const response = await fetch(`${apiBase}/clinician/dashboard`, {
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "X-Demo-Session": clinicianUserId,
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        { detail: "The synthetic clinician workspace is temporarily unavailable." },
        { status: response.status },
      );
    }

    const dashboard = await response.json();
    if (request.nextUrl.searchParams.get("status") === "resolved") {
      const tasks = await fetch(`${apiBase}/clinician/tasks?status=resolved`, {
        cache: "no-store", headers: { Accept: "application/json", "X-Demo-Session": clinicianUserId },
      });
      if (!tasks.ok) return NextResponse.json({ detail: "Cannot load resolved cases." }, { status: tasks.status });
      dashboard.tasks = (await tasks.json()).tasks;
    }
    return NextResponse.json(dashboard);
  } catch {
    return NextResponse.json(
      { detail: "Cannot reach the CareSignal API. Check the local API service and try again." },
      { status: 503 },
    );
  }
}
