// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const origin = "http://localhost:3000";
function request(payload: unknown, source = origin) {
  return new NextRequest(`${origin}/api/demo`, {
    method: "POST", headers: { Origin: source, "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("fictional demo controls", () => {
  it("uses the incoming host when Next normalizes its internal URL", async () => {
    vi.stubEnv("CARESIGNAL_DEMO_RESET_TOKEN", "synthetic-test-only");
    const local = new NextRequest(`${origin}/api/demo`, {
      method: "POST", headers: { Host: "127.0.0.1:3000", Origin: "http://127.0.0.1:3000", "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reset", confirm: false }),
    });
    expect((await POST(local)).status).toBe(400);
    local.headers.set("origin", "http://elsewhere.example");
    expect((await POST(local)).status).toBe(403);
  });

  it("rejects cross-origin changes before contacting the backend", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    expect((await POST(request({ action: "reset", confirm: true }, "https://elsewhere.example"))).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects arbitrary users and the reset administrator as selectable personas", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    for (const user_id of ["someone-else", "30000000-0000-4000-8000-000000000001"]) {
      expect((await POST(request({ action: "select", user_id }))).status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sets a scoped, HTTP-only patient persona after backend confirmation", async () => {
    const user_id = "10000000-0000-4000-8000-000000000002";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ user_id, role: "patient", display_name: "Rudo Ncube" })));
    const response = await POST(request({ action: "select", user_id }));
    expect(response.status).toBe(200);
    expect(response.cookies.get("caresignal-demo-patient")?.value).toBe(user_id);
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
    expect(response.headers.get("set-cookie")).toContain("SameSite=strict");
    expect(response.cookies.get("caresignal-demo-clinician")).toBeUndefined();
  });

  it("does not accept a backend role mismatch", async () => {
    const user_id = "10000000-0000-4000-8000-000000000002";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ user_id, role: "clinician" })));
    const response = await POST(request({ action: "select", user_id }));
    expect(response.status).toBe(502);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("requires configured reset credentials and explicit confirmation", async () => {
    vi.stubEnv("CARESIGNAL_DEMO_RESET_TOKEN", "");
    expect((await POST(request({ action: "reset", confirm: true }))).status).toBe(503);
    vi.stubEnv("CARESIGNAL_DEMO_RESET_TOKEN", "synthetic-test-only");
    expect((await POST(request({ action: "reset" }))).status).toBe(400);
  });

  it("keeps the reset credential server-side and returns no backend internals", async () => {
    vi.stubEnv("CARESIGNAL_DEMO_RESET_TOKEN", "synthetic-test-only");
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ counts: { users: 7 }, status: "reset" }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(request({ action: "reset", confirm: true }));
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/demo/reset"), expect.objectContaining({ headers: { "X-Demo-Reset-Token": "synthetic-test-only" } }));
    expect(await response.json()).toEqual({ status: "reset", synthetic_data: true });
  });

  it("runs overdue checks with the protected system header", async () => {
    vi.stubEnv("CARESIGNAL_DEMO_RESET_TOKEN", "synthetic-test-only");
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ status: "complete" }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(request({ action: "escalate" }));
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("/system/escalations/run"), expect.objectContaining({ headers: { "X-Demo-System-Token": "synthetic-test-only" } }));
    expect(await response.json()).toEqual({ status: "escalations_checked", synthetic_data: true });
  });

  it("reports backend failure without setting a persona cookie", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const response = await POST(request({ action: "select", user_id: "10000000-0000-4000-8000-000000000001" }));
    expect(response.status).toBe(503);
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});
