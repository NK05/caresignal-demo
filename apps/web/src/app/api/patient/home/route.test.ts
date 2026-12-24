// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
vi.mock("../../../../lib/demo-session", () => ({ apiBase: "http://api.test/api/v1", patientSession: async () => "10000000-0000-4000-8000-000000000002" }));
import { GET } from "./route";

afterEach(() => vi.unstubAllGlobals());
it("uses the same selected patient for profile, readings, follow-up and pending candidates", async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(Response.json({ display_name: "Rudo Ncube" }))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json({ status: "no_follow_up" }))
    .mockResolvedValueOnce(Response.json([{ id: "pending-rudo" }]));
  vi.stubGlobal("fetch", fetchMock);
  const response = await GET();
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.profile.display_name).toBe("Rudo Ncube");
  expect(body.pending_submissions).toEqual([{ id: "pending-rudo" }]);
  expect(fetchMock).toHaveBeenCalledTimes(4);
  for (const [, options] of fetchMock.mock.calls) {
    expect(options.headers["X-Demo-Session"]).toBe("10000000-0000-4000-8000-000000000002");
  }
});
