import { afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("../../../../lib/demo-session", () => ({ apiBase: "http://synthetic-api/api/v1", patientSession: async () => "fictional-patient-b" }));
import { GET, POST } from "./route";
afterEach(() => vi.unstubAllGlobals());
it("adds the server-selected draft scope to a successful read", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ messages: [] }) }));
  expect(await (await GET()).json()).toEqual({ messages: [], draft_scope: "fictional-patient-b" });
});
it("refuses a stale patient draft before forwarding its text", async () => {
  const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
  const response = await POST(new NextRequest("http://localhost/api/patient/conversation", { method: "POST", body: JSON.stringify({ message: "Synthetic patient A text", draft_scope: "fictional-patient-a" }) }));
  expect(response.status).toBe(409); expect(fetchMock).not.toHaveBeenCalled();
});
it("forwards the operation key but strips the browser-only draft scope", async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ conversation: {} }) }); vi.stubGlobal("fetch", fetchMock);
  const payload = { message: "Synthetic text", client_message_id: "80de4cd1-5433-45e9-bc3c-b5f82384f3b2", draft_scope: "fictional-patient-b" };
  expect((await POST(new NextRequest("http://localhost/api/patient/conversation", { method: "POST", body: JSON.stringify(payload) }))).status).toBe(200);
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ message: payload.message, client_message_id: payload.client_message_id });
});
