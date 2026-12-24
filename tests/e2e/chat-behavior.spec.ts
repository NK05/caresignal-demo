import { expect } from "@playwright/test";
import { test } from "./helpers";

for (const width of [320, 390]) {
  test("chat viewport, live updates, draft recovery and retry at " + width + "px", async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    const messages = Array.from({ length: 30 }, (_, i) => ({ message_id: "chat-" + i, direction: i % 2 ? "outbound" : "inbound", language: "en", content: "Synthetic history message " + i, message_type: i % 2 ? "system" : "patient", delivery_status: "delivered", created_at: new Date(Date.UTC(2026, 10, 29, 10, i)).toISOString() }));
    const state = { draft_scope: "synthetic-chat-proof", channel_label: "WhatsApp-compatible simulator", preferred_language: "en", real_whatsapp_configured: false, messages, pending_submission: null, correction_requested: false };
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const keys: string[] = [];
    await page.route("**/api/patient/conversation", async route => {
      if (route.request().method() === "GET") return route.fulfill({ json: state });
      const body = route.request().postDataJSON(); keys.push(body.client_message_id);
      if (keys.length === 1) {
        await held;
        return route.fulfill({ status: 200, contentType: "application/json", body: "deliberately lost response" });
      }
      state.messages.push({ message_id: "sent-once", client_message_id: body.client_message_id, direction: "inbound", language: "en", content: body.message, message_type: "patient", delivery_status: "delivered", created_at: new Date().toISOString() } as typeof messages[number]);
      return route.fulfill({ json: { conversation: state } });
    });
    await page.goto("/patient/conversation");
    const history = page.getByRole("region", { name: "Conversation history", exact: true });
    const input = page.getByRole("textbox", { name: "Message", exact: true });
    await expect(input).toBeEnabled();
    await expect(page.getByText("Synthetic history message 29", { exact: true })).toBeVisible();
    async function reachable() {
      const box = await input.boundingBox();
      expect(box).not.toBeNull(); expect(box!.y).toBeGreaterThanOrEqual(0); expect(box!.y + box!.height).toBeLessThanOrEqual(844);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await reachable();
    await page.setViewportSize({ width, height: 480 });
    const compact = await input.boundingBox();
    expect(compact!.y + compact!.height).toBeLessThanOrEqual(480);
    await page.setViewportSize({ width, height: 844 });
    await history.evaluate(node => { node.scrollTop = 0; node.dispatchEvent(new Event("scroll")); });
    await expect(page.getByRole("button", { name: "Go to latest messages", exact: true })).toBeVisible();
    state.messages.push({ message_id: "new-reply", direction: "outbound", language: "en", content: "Synthetic approved incoming reply", message_type: "care_team", delivery_status: "delivered", created_at: new Date().toISOString() });
    await expect(page.getByText("Synthetic approved incoming reply", { exact: true })).toBeAttached({ timeout: 10000 });
    expect(await history.evaluate(node => node.scrollTop)).toBeLessThan(5);
    await page.getByRole("button", { name: "Go to latest messages", exact: true }).click();
    await expect(page.getByText("Synthetic approved incoming reply", { exact: true })).toBeVisible();
    await input.fill("Synthetic preserved draft");
    await page.reload();
    await expect(input).toHaveValue("Synthetic preserved draft");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByText(/Sending…/)).toBeVisible();
    await reachable(); release();
    await page.getByRole("button", { name: "Retry message", exact: true }).click();
    await expect(input).toHaveValue("");
    expect(keys).toHaveLength(2); expect(keys[1]).toBe(keys[0]);
    await expect(history.getByText("Synthetic preserved draft", { exact: true })).toHaveCount(1);
    await expect(history.locator("time").first()).toBeAttached();
    await expect(history.getByText("Received by CareSignal", { exact: true }).first()).toBeAttached();
    await reachable();
    await page.screenshot({ path: testInfo.outputPath("chat-" + width + ".png") });
    await input.fill("Synthetic patient A only");
    state.draft_scope = "synthetic-chat-patient-b";
    await page.reload(); await expect(input).toBeEnabled(); await expect(input).toHaveValue("");
  });
}
