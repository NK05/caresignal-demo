import { expect } from "@playwright/test";
import { resetDemo, test } from "./helpers";
import { workspaceDictionary } from "../../apps/web/src/lib/patient-workspace-text";
import { patientDictionary } from "../../apps/web/src/lib/patient-i18n";
test.beforeEach(async ({ request, baseURL }) => resetDemo(request, baseURL));
test("saved patient language carries between home and simulator", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/patient");
  for (const language of ["sn", "nd", "en"] as const) {
    // Home and conversation both expose the same selector. Wait for the
    // patient screen and persisted preference before interacting with it.
    const preference = page.getByLabel("Language / Mutauro / Ulimi");
    await expect(page).toHaveURL(/\/patient$/);
    await expect(preference).toBeEnabled();
    await preference.selectOption(language);
    await expect(preference).toHaveValue(language);
    await expect(preference).toBeEnabled();
    const text = workspaceDictionary[language];
    await expect(page.getByRole("button", { name: text.record, exact: true })).toBeVisible();
    await page.getByRole("button", { name: text.record, exact: true }).click();
    await expect(page.getByRole("heading", { name: text.formTitle, exact: true })).toBeVisible();
    const size = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
    expect(size.scroll).toBeLessThanOrEqual(size.width);
    if (language === "nd") await page.screenshot({ path: testInfo.outputPath("nd-form-320.png"), fullPage: true });
    await page.getByRole("button", { name: text.cancel, exact: true }).click();
    await page.getByRole("link", { name: text.conversation, exact: true }).click();
    await expect(page.getByRole("heading", { name: patientDictionary[language].title, exact: true })).toBeVisible();
    await expect(page.getByLabel("Language / Mutauro / Ulimi")).toHaveValue(language);
    await page.getByRole("link", { name: "← " + patientDictionary[language].back, exact: true }).click();
    await expect(page).toHaveURL(/\/patient$/);
    await expect(page.getByRole("button", { name: text.record, exact: true })).toBeEnabled();
    await expect(preference).toHaveValue(language);
  }
});


for (const language of ["sn", "nd"] as const) {
  test("prepared " + language + " conversation completes locally with honest provenance", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/patient");
    await page.getByLabel("Language / Mutauro / Ulimi").selectOption(language);
    const ui = workspaceDictionary[language], text = patientDictionary[language];
    await expect(page.getByRole("link", { name: ui.conversation, exact: true })).toBeVisible();
    await page.getByRole("link", { name: ui.conversation, exact: true }).click();
    await page.getByRole("button", { name: ui.sampleButton, exact: true }).click();
    await expect(page.getByText(ui.sampleDraft, { exact: true })).toBeVisible();
    const history = page.getByRole("region", { name: ui.historyLabel, exact: true });
    await expect(history.getByText(language === "sn" ? /BP yangu iri/ : /I-BP yami ngu/)).toBeVisible();
    await expect(history.getByText(language === "sn" ? /Ndapota tarisai/ : /Sicela uhlole/)).toBeVisible();
    expect((await (await page.request.get("/api/patient/home")).json()).readings).toHaveLength(1);
    await page.reload();
    await expect(page.getByText(ui.sampleDraft, { exact: true })).toBeVisible();
    await page.getByRole("button", { name: text.confirm, exact: true }).click();
    await expect(page.getByText(ui.sampleDraft, { exact: true })).toHaveCount(0);
    await expect(history.getByText(language === "sn" ? /Kuverengwa kwasimbiswa/ : /Ukubalwa sekuqinisekisiwe/)).toBeVisible();
    expect((await (await page.request.get("/api/patient/home")).json()).readings).toHaveLength(2);
    await expect(page.getByLabel("Language / Mutauro / Ulimi")).toHaveValue(language);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    await page.screenshot({ path: testInfo.outputPath(language + "-conversation.png"), fullPage: true });
  });
}
