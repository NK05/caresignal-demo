import { afterEach, describe, expect, it, vi } from "vitest";
const { cookieValue } = vi.hoisted(() => ({ cookieValue: { value: "" } }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => cookieValue.value ? { value: cookieValue.value } : undefined }) }));
import { clinicianSession, patientSession } from "./demo-session";

afterEach(() => { cookieValue.value = ""; vi.unstubAllEnvs(); });
describe("demo session role boundaries", () => {
  it("uses the selected patient in all patient channels", async () => {
    cookieValue.value = "10000000-0000-4000-8000-000000000003";
    expect(await patientSession()).toBe(cookieValue.value);
  });
  it("does not forward clinician or arbitrary IDs as patient identities", async () => {
    vi.stubEnv("CARESIGNAL_DEMO_PATIENT_USER_ID", "invalid");
    for (const id of ["20000000-0000-4000-8000-000000000001", "invalid"]) {
      cookieValue.value = id;
      expect(await patientSession()).toBe("10000000-0000-4000-8000-000000000001");
    }
  });
  it("does not forward patient IDs as clinician identities", async () => {
    cookieValue.value = "10000000-0000-4000-8000-000000000001";
    expect(await clinicianSession()).toBe("20000000-0000-4000-8000-000000000001");
  });
});

it("uses the server-only HTTPS origin and appends the API prefix once", async () => {
  vi.stubEnv("CARESIGNAL_API_URL", undefined);
  vi.stubEnv("CARESIGNAL_API_ORIGIN", "https://synthetic-api.example/");
  vi.resetModules();
  expect((await import("./demo-session")).apiBase).toBe("https://synthetic-api.example/api/v1");
});
it("keeps an explicit full API URL authoritative", async () => {
  vi.stubEnv("CARESIGNAL_API_URL", "https://explicit-api.example/api/v1/");
  vi.stubEnv("CARESIGNAL_API_ORIGIN", "https://other.example");
  vi.resetModules();
  expect((await import("./demo-session")).apiBase).toBe("https://explicit-api.example/api/v1");
});
