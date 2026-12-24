// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("../../../../lib/demo-session", () => ({ apiBase: "http://api.test/api/v1", clinicianSession: vi.fn(async () => "selected-nurse") }));
import { GET } from "./route";
afterEach(() => vi.unstubAllGlobals());
it("retrieves resolved cases under the same clinician identity and preserves summary data", async () => {
  const nurse = { display_name: "Nurse Thandi Ncube" };
  const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ current_clinician: nurse, summary: { resolved_today: 1 }, tasks: [] })).mockResolvedValueOnce(Response.json({ tasks: [{ task_id: "closed-case", status: "resolved" }] }));
  vi.stubGlobal("fetch", fetchMock);
  const result = await GET(new NextRequest("http://localhost:3000/api/clinician/dashboard?status=resolved"));
  expect(await result.json()).toEqual({ current_clinician: nurse, summary: { resolved_today: 1 }, tasks: [{ task_id: "closed-case", status: "resolved" }] });
  expect(fetchMock).toHaveBeenLastCalledWith("http://api.test/api/v1/clinician/tasks?status=resolved", expect.objectContaining({ headers: expect.objectContaining({ "X-Demo-Session": "selected-nurse" }) }));
});
it("reports a failed resolved-list request instead of an empty success", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json({ tasks: [] })).mockResolvedValueOnce(Response.json({ detail: "unavailable" }, { status: 503 })));
  expect((await GET(new NextRequest("http://localhost:3000/api/clinician/dashboard?status=resolved"))).status).toBe(503);
});
