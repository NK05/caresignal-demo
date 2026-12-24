import { expect } from "@playwright/test";

import { resetDemo, submitAndWait, test } from "./helpers";

test.beforeEach(async ({ request, baseURL }) => resetDemo(request, baseURL));

test("English structured reading remains unrecorded until patient confirmation", async ({ page }) => {
  await page.goto("/patient");
  await expect(page.getByRole("heading", { name: /hello, tariro moyo/i })).toBeVisible();

  await page.getByRole("button", { name: "Record blood pressure" }).click();
  await page.getByLabel("Systolic").fill("132");
  await page.getByLabel("Diastolic").fill("84");
  const now = new Date();
  await page.getByLabel("Measurement time").fill(new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0,16));
  await page.getByLabel("I was resting when I measured").check();
  await page.getByRole("button", { name: "Review reading" }).click();

  await expect(page.getByText("Not yet recorded")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Confirm this reading" })).toBeVisible();
  await page.getByRole("button", { name: "Confirm and save" }).click();

  await expect(page.getByText("Reading confirmed.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Latest confirmed reading" }).getByText("132 / 84")).toBeVisible();
});


test("complete confirmation preserves corrected context, missed-medication reason and note", async ({ page }, testInfo) => {
  await page.goto("/patient");
  await page.getByRole("button", { name: "Record blood pressure", exact: true }).click();
  await page.getByLabel("Systolic", { exact: true }).fill("132");
  await page.getByLabel("Diastolic", { exact: true }).fill("84");
  const now = new Date();
  await page.getByLabel("Measurement time", { exact: true }).fill(new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0,16));
  await page.getByRole("combobox", { name: "Did you take your medication?", exact: true }).selectOption("no");
  await page.getByRole("combobox", { name: "Reason for missed medication (optional)", exact: true }).selectOption("refill_unavailable");
  await page.getByLabel("Feeling unwell", { exact: true }).check();
  await page.getByRole("textbox", { name: "Note (optional)", exact: true }).fill("Synthetic context for confirmation.");
  await page.getByRole("button", { name: "Review reading", exact: true }).click();
  const summary = page.getByRole("region", { name: "Confirm this reading", exact: true });
  await expect(summary.getByText("Refill unavailable", { exact: true })).toBeVisible();
  await expect(summary.getByText("Feeling unwell", { exact: true })).toBeVisible();
  await expect(summary.getByText("Synthetic context for confirmation.", { exact: true })).toBeVisible();
  expect((await (await page.request.get("/api/patient/home")).json()).readings).toHaveLength(1);
  await page.getByRole("button", { name: "Correct reading", exact: true }).click();
  await page.getByRole("combobox", { name: "Reason for missed medication (optional)", exact: true }).selectOption("forgot");
  await page.getByLabel("Feeling unwell", { exact: true }).uncheck();
  await page.getByLabel("I was resting when I measured", { exact: true }).check();
  await page.getByRole("textbox", { name: "Note (optional)", exact: true }).fill("Corrected synthetic context.");
  await page.getByRole("button", { name: "Review reading", exact: true }).click();
  await expect(summary.getByText("Forgot", { exact: true })).toBeVisible();
  await expect(summary.getByText("I was resting when I measured", { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("complete-confirmation.png"), fullPage: true });
  await page.getByRole("button", { name: "Confirm and save", exact: true }).click();
  await expect(page.getByRole("region", { name: "Latest confirmed reading", exact: true }).getByText("132 / 84")).toBeVisible();
  const reading = (await (await page.request.get("/api/patient/home")).json()).readings[0];
  expect(reading).toMatchObject({ medication_taken: "no", missed_medication_reason_code: "forgot", context_codes: ["rested"], note: "Corrected synthetic context." });
});


test("pending reading survives refresh, navigation and a truncated create response", async ({ page }, testInfo) => {
  await page.goto("/patient");
  await page.getByRole("button", { name: "Record blood pressure", exact: true }).click();
  await page.getByLabel("Systolic", { exact: true }).fill("133");
  await page.getByLabel("Diastolic", { exact: true }).fill("85");
  const now = new Date();
  await page.getByLabel("Measurement time", { exact: true }).fill(new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0,16));
  await page.getByRole("textbox", { name: "Note (optional)", exact: true }).fill("Synthetic recovery check");
  await submitAndWait(page, /^\/api\/patient\/submissions$/, () => page.getByRole("button", { name: "Review reading", exact: true }).click());
  const summary = page.getByRole("region", { name: "Confirm this reading", exact: true });
  await expect(summary).toBeVisible();
  const original = (await (await page.request.get("/api/patient/home")).json()).pending_submissions[0].id;
  await page.reload();
  await expect(summary.getByText("133 / 85", { exact: true })).toBeVisible();
  await expect(summary.getByText("Synthetic recovery check", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Conversation demo", exact: true }).click();
  await page.getByRole("link", { name: /Patient home/ }).click();
  await expect(summary).toBeVisible();
  expect((await (await page.request.get("/api/patient/home")).json()).pending_submissions[0].id).toBe(original);
  await page.getByRole("button", { name: "Correct reading", exact: true }).click();
  await page.getByLabel("Systolic", { exact: true }).fill("134");
  await submitAndWait(page, /^\/api\/patient\/submissions\/[^\/]+\/correct$/, () => page.getByRole("button", { name: "Review reading", exact: true }).click());
  await expect(summary.getByText("134 / 85", { exact: true })).toBeVisible();
  await page.reload();
  await expect(summary.getByText("134 / 85", { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("recovered-after-refresh.png"), fullPage: true });
  await page.getByRole("button", { name: "Reject reading", exact: true }).click();
  await expect(summary).toHaveCount(0);
  await page.route("**/api/patient/submissions", async route => {
    await route.fetch(); // Commit on server, then lose the JSON response body.
    await route.fulfill({ status: 200, contentType: "application/json", body: "" });
  });
  await page.getByRole("button", { name: "Record blood pressure", exact: true }).click();
  await page.getByLabel("Systolic", { exact: true }).fill("135");
  await page.getByLabel("Diastolic", { exact: true }).fill("85");
  await page.getByLabel("Measurement time", { exact: true }).fill(new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0,16));
  await page.getByRole("button", { name: "Review reading", exact: true }).click();
  await expect(summary.getByText("135 / 85", { exact: true })).toBeVisible();
  const recovered = await (await page.request.get("/api/patient/home")).json();
  expect(recovered.pending_submissions).toHaveLength(1);
  expect(recovered.readings).toHaveLength(1);
  await page.unroute("**/api/patient/submissions");
  await page.getByRole("button", { name: "Reject reading", exact: true }).click();
  await expect(summary).toHaveCount(0);
});
