import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.CARESIGNAL_E2E_BASE_URL ?? "http://127.0.0.1:3000",
    channel: process.env.CARESIGNAL_E2E_CHANNEL,
    trace: "retain-on-failure",
    screenshot: "on",
    ...devices["Desktop Chrome"],
  },
});
