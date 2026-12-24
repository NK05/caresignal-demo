// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("../../../../lib/demo-session", () => ({ apiBase: "http://api.test/api/v1", patientSession: vi.fn(async () => "synthetic-selected-patient") }));
import { PATCH } from "./route";
afterEach(() => vi.unstubAllGlobals());
function request(origin = "http://localhost:3000") { return new NextRequest("http://localhost:3000/api/patient/preferences", { method: "PATCH", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ preferred_language: "nd" }) }); }
it("rejects cross-origin preference changes before contacting the API", async () => {
  const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
  expect((await PATCH(request("https://unrelated.example"))).status).toBe(403);
  expect(fetchMock).not.toHaveBeenCalled();
});
it("persists the preference under the selected server-side patient session", async () => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ preferred_language: "nd" })); vi.stubGlobal("fetch", fetchMock);
  const response = await PATCH(request());
  expect(response.status).toBe(200);
  expect(fetchMock).toHaveBeenCalledWith("http://api.test/api/v1/patient/preferences", expect.objectContaining({ method: "PATCH", headers: expect.objectContaining({ "X-Demo-Session": "synthetic-selected-patient" }), body: JSON.stringify({ preferred_language: "nd" }) }));
});
it("surfaces a backend failure without claiming a saved language", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  expect((await PATCH(request())).status).toBe(503);
});
