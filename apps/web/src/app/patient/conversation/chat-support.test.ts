import { afterEach, expect, it, vi } from "vitest";
import { loadChatDraft, saveChatDraft } from "./chat-support";
afterEach(() => { sessionStorage.clear(); vi.restoreAllMocks(); });
it("expires tab drafts and rejects malformed records", () => {
  saveChatDraft("a", "Synthetic draft", null);
  expect(loadChatDraft("a").draft).toBe("Synthetic draft");
  expect(loadChatDraft("b").draft).toBe("");
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 25 * 60 * 60 * 1000);
  expect(loadChatDraft("a").draft).toBe("");
  sessionStorage.setItem("caresignal-chat-v1:a", "{bad json");
  expect(loadChatDraft("a")).toEqual({ draft: "", outbox: null });
});
it("recovers interrupted sends as retryable with the same id, never automatically sends", () => {
  const box = { id: "80de4cd1-5433-45e9-bc3c-b5f82384f3b2", content: "Synthetic", createdAt: new Date().toISOString(), status: "sending" as const };
  saveChatDraft("a", "Synthetic", box);
  expect(loadChatDraft("a").outbox).toEqual({ ...box, status: "failed" });
  saveChatDraft("a", "", null);
  expect(loadChatDraft("a").outbox).toBeNull();
});
it("works without browser storage access", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  expect(() => saveChatDraft("a", "Synthetic", null)).not.toThrow();
});
