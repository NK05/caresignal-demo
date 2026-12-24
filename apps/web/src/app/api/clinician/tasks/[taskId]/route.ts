import { apiBase, clinicianSession } from "../../../../../lib/demo-session";
import { NextResponse } from "next/server";


export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ taskId: string }> },
) {
  const { taskId } = await context.params;
  const clinicianUserId = await clinicianSession();

  try {
    const response = await fetch(
      `${apiBase}/clinician/tasks/${encodeURIComponent(taskId)}`,
      {
        cache: "no-store",
        headers: {
          Accept: "application/json",
          "X-Demo-Session": clinicianUserId,
        },
      },
    );
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      return NextResponse.json(
        { detail: body.detail ?? "The synthetic clinician task is unavailable." },
        { status: response.status },
      );
    }
    return NextResponse.json(body);
  } catch {
    return NextResponse.json(
      { detail: "Cannot reach the CareSignal API. Check the local API service and try again." },
      { status: 503 },
    );
  }
}
