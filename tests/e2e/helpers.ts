import { expect, test as base, type Page, type APIRequestContext } from "@playwright/test";
export async function resetDemo(request: APIRequestContext, baseURL: string | undefined) {
  const origin = new URL(baseURL ?? "http://127.0.0.1:3000").origin;
  // Reset is idempotent in this isolated database. Retry only ECONNRESET transport
  // failures; Playwright does not retry HTTP error responses with maxRetries.
  const reset = await request.post("/api/demo", { maxRetries: 2, headers: { Origin: origin }, data: { action: "reset", confirm: true } });
  expect(reset.ok()).toBeTruthy();
}

export const test = base.extend<{ runtimeCheck: void }>({
  runtimeCheck: [async ({ page }, use, testInfo) => {
    const runtimeErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", error => runtimeErrors.push(error.message));
    page.on("console", message => {
      if (message.type() === "error" && !message.location().url.endsWith("/favicon.ico")) consoleErrors.push(message.text());
    });
    await use();
    await testInfo.attach("browser-runtime-check", { body: JSON.stringify({ runtimeErrors, consoleErrors }), contentType: "application/json" });
    expect(runtimeErrors, "Unhandled application exceptions").toEqual([]);
    expect(consoleErrors, "Browser console errors").toEqual([]);
  }, { auto: true }],
});

// Wait for the write before checking the resulting screen or reloading.
export async function submitAndWait(page: Page, path: RegExp, click: () => Promise<void>) {
  const [response] = await Promise.all([
    page.waitForResponse(r => r.request().method() === "POST" && path.test(new URL(r.url()).pathname), { timeout: 30_000 }),
    click(),
  ]);
  expect(response.ok()).toBeTruthy();
  await response.finished();
}
