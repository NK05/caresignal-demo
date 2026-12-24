import { expect } from "@playwright/test";

import { resetDemo, test } from "./helpers";
import { workspaceDictionary } from "../../apps/web/src/lib/patient-workspace-text";

test.beforeEach(async ({ request, baseURL }) => resetDemo(request, baseURL));

test("fictional patient sees a response only after separate clinician approval and send", async ({
  page,
}, testInfo) => {
  const capture = async (name: string) => {
    if (process.env.CARESIGNAL_CAPTURE_DEMO === "1") {
      const options = {
        path: testInfo.outputPath(name + ".png"),
        animations: "disabled" as const,
      };
      if (name === "review" || name === "evidence") {
        const heading =
          name === "review" ? "audit-heading" : "evidence-heading";
        await page
          .locator('section[aria-labelledby="' + heading + '"]')
          .screenshot(options);
      } else {
        await page.screenshot({ ...options, fullPage: true });
      }
    }
  };
  await page.goto("/");
  await capture("landing");
  await page.getByRole("link", { name: /Start the walkthrough/ }).click();
  await expect(page).toHaveURL(/#demo-heading$/);
  await page
    .getByLabel("Choose a patient")
    .selectOption("10000000-0000-4000-8000-000000000001");
  await page.getByRole("button", { name: "Continue as patient" }).click();
  await expect(
    page.getByRole("heading", { name: "Hello, Tariro Moyo" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Record blood pressure" }).click();
  await page.getByLabel("Systolic").fill("186");
  await page.getByLabel("Diastolic").fill("122");
  const now = new Date();
  const localTime = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  await page.getByLabel("Measurement time").fill(localTime);
  await page.getByRole("button", { name: "Review reading" }).click();
  await expect(page.getByText("Not yet recorded")).toBeVisible();
  const before = await (await page.request.get("/api/patient/home")).json();
  expect(before.readings).toHaveLength(1);
  await capture("pending");
  await page.getByRole("button", { name: "Confirm and save" }).click();
  await expect(
    page.getByText(
      "Reading confirmed. Your care team has been notified for review.",
    ),
  ).toBeVisible();

  await page
    .getByRole("link", { name: /Switch to the clinician demo/ })
    .click();
  await page.getByRole("button", { name: "Continue as clinician" }).click();
  await expect(
    page.getByRole("link", { name: /CS-PAT-001/ }).first(),
  ).toBeVisible();
  await capture("queue");
  await page
    .getByRole("link", { name: /CS-PAT-001/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Assign task", exact: true }).click();
  await page
    .getByRole("button", { name: "Acknowledge task", exact: true })
    .click();
  await page.getByRole("button", { name: "Start review", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Rule evidence" }),
  ).toBeVisible();
  await capture("evidence");
  const response =
    "Hello Tariro, thanks for sending your reading. Our team has reviewed it and marked this follow-up as complete.";
  await page.getByLabel(/Clinician-authored message/).fill(response);
  await page
    .getByRole("button", { name: "Save message draft", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Approve message", exact: true }),
  ).toBeVisible();
  expect(
    (await (await page.request.get("/api/patient/home")).json()).follow_up
      .latest_care_message,
  ).toBeNull();
  await expect(
    page.getByRole("button", { name: "Send in simulator", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Approve message", exact: true })
    .click();
  expect(
    (await (await page.request.get("/api/patient/home")).json()).follow_up
      .latest_care_message,
  ).toBeNull();
  await page
    .getByRole("button", { name: "Send in simulator", exact: true })
    .click();
  await expect(
    page.getByText(
      "Sent to the demonstration channel · not verified as delivered",
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Resolve task", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Reopen review", exact: true }),
  ).toBeVisible();
  await capture("review");
  await page.getByRole("link", { name: /Return to the patient view/ }).click();
  await expect(page.getByText(response, { exact: true })).toBeVisible();
  await capture("reply");

  await page.goto("/");
  await page
    .getByLabel("Choose a patient")
    .selectOption("10000000-0000-4000-8000-000000000002");
  await page.getByRole("button", { name: "Continue as patient" }).click();
  await expect(
    page.getByRole("heading", {
      name: workspaceDictionary.nd.hello + " Rudo Ncube",
    }),
  ).toBeVisible();
  await expect(page.getByText(response, { exact: true })).toHaveCount(0);
});
