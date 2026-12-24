import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import ConversationPage from "./page";
import { workspaceDictionary } from "../../../lib/patient-workspace-text";
import { patientDictionary } from "../../../lib/patient-i18n";

const pending = {
  id: "submission-conversation-1",
  candidate_payload: {
    systolic: 168,
    diastolic: 105,
    measured_at: "2026-07-18T09:30:00Z",
    medication_taken: "yes",
    context_codes: ["rested"],
  },
};

const emptyConversation = {
  channel_label: "WhatsApp-compatible simulator",
  preferred_language: "en" as const,
  real_whatsapp_configured: false,
  messages: [],
  pending_submission: null,
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ConversationPage", () => {
  it("shows extraction as unrecorded and requires explicit confirmation", async () => {
    const extractedConversation = {
      ...emptyConversation,
      pending_source: "ai",
      messages: [
        {
          message_id: "message-1",
          direction: "inbound",
          content: "I-BP yami ngu-168 over 105 ngo-11:30.",
          message_type: "patient",
          delivery_status: "delivered",
          created_at: "2026-07-18T09:30:00Z",
        },
        {
          message_id: "message-2",
          direction: "outbound",
          content: "Please check the extracted details and confirm or correct them.",
          message_type: "system",
          delivery_status: "sent",
          created_at: "2026-07-18T09:30:00Z",
        },
      ],
      pending_submission: pending,
    };
    const confirmedConversation = {
      ...extractedConversation,
      pending_submission: null,
      messages: [
        ...extractedConversation.messages,
        {
          message_id: "message-3",
          direction: "outbound",
          content: "Reading confirmed. Your care team has been notified for review.",
          message_type: "system",
          delivery_status: "sent",
          created_at: "2026-07-18T09:31:00Z",
        },
      ],
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => emptyConversation })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ conversation: extractedConversation }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ conversation: confirmedConversation }),
      });
    vi.stubGlobal("fetch", fetchMock);
    render(<ConversationPage />);

    expect(await screen.findByText("Send a home BP reading")).toBeInTheDocument();
    expect(screen.getByText("Simulator")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "I-BP yami ngu-168 over 105 ngo-11:30." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("AI-extracted draft · not recorded")).toBeInTheDocument();
    expect(screen.getByText("168 / 105")).toBeInTheDocument();
    expect(screen.getByLabelText("Message")).toHaveValue("");
    expect(screen.queryByText(/cannot read properties|unable to send message/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm and save" }));

    expect(
      await screen.findByText("Reading confirmed. Your care team has been notified for review."),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByText("AI-extracted draft · not recorded")).not.toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "/api/patient/conversation/submission-conversation-1/confirm",
      { method: "POST" },
    );
  });
});


it.each(["sn", "nd"] as const)("shows a prepared %s exchange without claiming AI extraction", async language => {
  const ui = workspaceDictionary[language], text = patientDictionary[language];
  const state = { ...emptyConversation, preferred_language: language };
  const example = { ...state, pending_source: "demo_script", pending_submission: pending,
    messages: [{ message_id: "example", direction: "inbound", language, content: "Fictional localized sample", message_type: "patient", delivery_status: "delivered", created_at: "2026-10-31T08:00:00Z" }] };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => state })
    .mockResolvedValueOnce({ ok: true, json: async () => example })
    .mockRejectedValueOnce(new Error("English internal service error"));
  vi.stubGlobal("fetch", fetchMock);
  render(<ConversationPage />);
  const button = await screen.findByRole("button", { name: ui.sampleButton, exact: true });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  expect(await screen.findByText(ui.sampleDraft)).toBeInTheDocument();
  expect(screen.queryByText(text.draft)).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: ui.historyLabel })).toBeInTheDocument();
  expect(screen.getByText("Fictional localized sample").closest("article")).toHaveAttribute("lang", language);
  fireEvent.click(screen.getByRole("button", { name: text.confirm, exact: true }));
  expect(await screen.findByRole("alert")).toHaveTextContent(ui.actionError);
  expect(screen.queryByText("English internal service error")).not.toBeInTheDocument();
  expect(fetchMock.mock.calls[1][0]).toBe("/api/patient/conversation/example");
});


it("waits for a saved language before allowing a sample to start", async () => {
  let finishSave!: (value: unknown) => void;
  const saving = new Promise(resolve => { finishSave = resolve; });
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => emptyConversation })
    .mockReturnValueOnce(saving));
  render(<ConversationPage />);
  const englishSample = await screen.findByRole("button", { name: workspaceDictionary.en.sampleButton });
  await waitFor(() => expect(englishSample).toBeEnabled());
  fireEvent.change(screen.getByLabelText("Language / Mutauro / Ulimi"), { target: { value: "nd" } });
  expect(englishSample).toBeDisabled();
  finishSave({ ok: true, json: async () => ({ preferred_language: "nd" }) });
  await waitFor(() => expect(screen.getByRole("button", { name: workspaceDictionary.nd.sampleButton })).toBeEnabled());
});


it("blocks message submission until initial conversation loading finishes", async () => {
  let complete!: (value: unknown) => void;
  vi.stubGlobal("fetch", vi.fn().mockReturnValueOnce(new Promise(resolve => { complete = resolve; })));
  render(<ConversationPage />);
  expect(screen.getByLabelText("Message")).toBeDisabled();
  expect(screen.getByRole("button", { name: "Send", exact: true })).toBeDisabled();
  complete({ ok: true, json: async () => emptyConversation });
  await waitFor(() => expect(screen.getByLabelText("Message")).toBeEnabled());
});

it("opens correction without cancelling and preserves the candidate on editor cancel", async () => {
  const state = { ...emptyConversation, pending_source: "demo_script", pending_submission: pending };
  const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => state });
  vi.stubGlobal("fetch", fetchMock);
  render(<ConversationPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Correct details", exact: true }));
  expect(await screen.findByLabelText("Systolic")).toHaveValue(168);
  expect(screen.getByLabelText("Diastolic")).toHaveValue(105);
  fireEvent.change(screen.getByLabelText("Systolic"), { target: { value: "140" } });
  fireEvent.click(screen.getByRole("button", { name: "Cancel", exact: true }));
  expect(await screen.findByText("168 / 105")).toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("corrects locally, preserves time/context, and requires fresh confirmation", async () => {
  const original = { ...pending, candidate_payload: { ...pending.candidate_payload, medication_taken: "no", missed_medication_reason_code: "refill_unavailable", note: "Synthetic note" } };
  const revised = { ...original, id: "revised-conversation", candidate_payload: { ...original.candidate_payload, systolic: 140 } };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ...emptyConversation, pending_source: "demo_script", pending_submission: original }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ revised_submission: revised }) });
  vi.stubGlobal("fetch", fetchMock);
  render(<ConversationPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Correct details", exact: true }));
  fireEvent.change(await screen.findByLabelText("Systolic"), { target: { value: "140" } });
  expect(screen.getByLabelText("Note (optional)")).toHaveValue("Synthetic note");
  fireEvent.click(screen.getByRole("button", { name: "Review reading", exact: true }));
  expect(await screen.findByText("140 / 105")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Confirm and save", exact: true })).toBeEnabled();
  const request = fetchMock.mock.calls[1];
  expect(request[0]).toBe("/api/patient/submissions/submission-conversation-1/correct");
  expect(JSON.parse(request[1].body)).toEqual({ ...original.candidate_payload, systolic: 140 });
  expect(fetchMock).toHaveBeenCalledTimes(2);
});


it("blocks competing actions while retry reload is pending", async () => {
  let complete!: (value: unknown) => void;
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => emptyConversation })
    .mockRejectedValueOnce(new Error("Synthetic send failure"))
    .mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
  vi.stubGlobal("fetch", fetchMock);
  render(<ConversationPage />);
  await waitFor(() => expect(screen.getByLabelText("Message")).toBeEnabled());
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Unsent synthetic message" } });
  fireEvent.click(screen.getByRole("button", { name: "Send", exact: true }));
  fireEvent.click(await screen.findByRole("button", { name: "Try again", exact: true }));
  expect(screen.getByLabelText("Message")).toBeDisabled();
  expect(screen.getByRole("button", { name: workspaceDictionary.en.sampleButton })).toBeDisabled();
  complete({ ok: true, json: async () => ({ ...emptyConversation, pending_submission: pending }) });
  expect(await screen.findByText("168 / 105")).toBeInTheDocument();
  expect(screen.getByLabelText("Message")).toHaveValue("Unsent synthetic message");
});

it.each([false, true])("recovers a lost correction response; committed=%s", async committed => {
  const original = { ...emptyConversation, pending_source: "demo_script", pending_submission: pending };
  const revised = { ...original, pending_source: "structured", pending_submission: { ...pending, id: "recovered", candidate_payload: { ...pending.candidate_payload, systolic: 140 } } };
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => original })
    .mockRejectedValueOnce(new Error("Synthetic dropped response"))
    .mockResolvedValueOnce({ ok: true, json: async () => committed ? revised : original }));
  render(<ConversationPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Correct details", exact: true }));
  fireEvent.change(await screen.findByLabelText("Systolic"), { target: { value: "140" } });
  fireEvent.click(screen.getByRole("button", { name: "Review reading", exact: true }));
  if (committed) {
    expect(await screen.findByText("140 / 105")).toBeInTheDocument();
    expect(screen.queryByLabelText("Systolic")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  } else {
    expect(await screen.findByRole("alert")).toHaveTextContent(workspaceDictionary.en.saveError);
    expect(screen.getByLabelText("Systolic")).toHaveValue(140);
  }
});


it("retains the latest unsaved reason across medication visibility changes", async () => {
  const candidate = { ...pending, candidate_payload: { ...pending.candidate_payload, medication_taken: "no", missed_medication_reason_code: "refill_unavailable" } };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ ...emptyConversation, pending_submission: candidate }) }));
  render(<ConversationPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Correct details", exact: true }));
  const medication = screen.getByRole("combobox", { name: "Did you take your medication?", exact: true });
  fireEvent.change(screen.getByRole("combobox", { name: "Reason for missed medication (optional)", exact: true }), { target: { value: "side_effect_concern" } });
  fireEvent.change(medication, { target: { value: "yes" } });
  expect(screen.queryByRole("combobox", { name: "Reason for missed medication (optional)", exact: true })).not.toBeInTheDocument();
  fireEvent.change(medication, { target: { value: "no" } });
  expect(screen.getByRole("combobox", { name: "Reason for missed medication (optional)", exact: true })).toHaveValue("side_effect_concern");
});

it.each(["sn", "nd"] as const)("opens the %s editor after a typed correction and after reload", async language => {
  const ui = workspaceDictionary[language], text = patientDictionary[language];
  const state = { ...emptyConversation, preferred_language: language, pending_submission: pending };
  const requested = { ...state, correction_requested: true };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => state })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ conversation: requested }) })
    .mockResolvedValueOnce({ ok: true, json: async () => requested });
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<ConversationPage />);
  await waitFor(() => expect(screen.getByLabelText(text.message)).toBeEnabled());
  fireEvent.change(screen.getByLabelText(text.message), { target: { value: language === "sn" ? "gadzirisa" : "lungisa" } });
  fireEvent.click(screen.getByRole("button", { name: text.send, exact: true }));
  expect(await screen.findByRole("form", { name: ui.correct, exact: true })).toBeInTheDocument();
  view.unmount();
  render(<ConversationPage />);
  expect(await screen.findByRole("form", { name: ui.correct, exact: true })).toBeInTheDocument();
});


it.each(["yes", "prefer_not_to_say"])("omits the retained reason when submitting medication=%s", async medication => {
  const original = { ...pending, candidate_payload: { ...pending.candidate_payload, medication_taken: "no", missed_medication_reason_code: "refill_unavailable" } };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ...emptyConversation, pending_submission: original }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ revised_submission: { ...original, id: "revised" } }) });
  vi.stubGlobal("fetch", fetchMock);
  render(<ConversationPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Correct details", exact: true }));
  fireEvent.change(screen.getByRole("combobox", { name: "Did you take your medication?", exact: true }), { target: { value: medication } });
  fireEvent.click(screen.getByRole("button", { name: "Review reading", exact: true }));
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  expect(JSON.parse(fetchMock.mock.calls[1][1].body).missed_medication_reason_code).toBeNull();
});

it.each(["sn", "nd"] as const)("recovers the %s correction editor after a lost command response", async language => {
  const ui = workspaceDictionary[language], text = patientDictionary[language];
  const original = { ...emptyConversation, preferred_language: language, pending_submission: pending };
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => original })
    .mockRejectedValueOnce(new Error("Synthetic response loss"))
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ...original, correction_requested: true }) }));
  render(<ConversationPage />);
  await waitFor(() => expect(screen.getByLabelText(text.message)).toBeEnabled());
  fireEvent.change(screen.getByLabelText(text.message), { target: { value: language === "sn" ? "gadzirisa" : "lungisa" } });
  fireEvent.click(screen.getByRole("button", { name: text.send, exact: true }));
  fireEvent.click(await screen.findByRole("button", { name: ui.retry, exact: true }));
  expect(await screen.findByRole("form", { name: ui.correct, exact: true })).toBeInTheDocument();
});


it("receives a focus refresh without clearing an unsent draft and shows truthful metadata", async () => {
  const reply = { message_id: "new-care-reply", direction: "outbound", language: "en", content: "Synthetic approved reply", message_type: "care_team", delivery_status: "delivered", created_at: "2026-11-29T10:15:00Z" };
  const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => emptyConversation }).mockResolvedValueOnce({ ok: true, json: async () => ({ ...emptyConversation, messages: [reply] }) });
  vi.stubGlobal("fetch", fetchMock);
  render(<ConversationPage />);
  await waitFor(() => expect(screen.getByLabelText("Message")).toBeEnabled());
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: "My unsent synthetic draft" } });
  fireEvent(window, new Event("focus"));
  expect(await screen.findByText(reply.content)).toBeInTheDocument();
  expect(screen.getByLabelText("Message")).toHaveValue("My unsent synthetic draft");
  expect(screen.getByText(reply.content).closest("article")?.querySelector("time")).toHaveAttribute("datetime", reply.created_at);
  expect(screen.queryByText(/read by|seen by/i)).not.toBeInTheDocument();
});

it("ignores a late background read after a newer send", async () => {
  let release!: (value: unknown) => void;
  const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => emptyConversation }).mockReturnValueOnce(new Promise(resolve => { release = resolve; })).mockResolvedValueOnce({ ok: true, json: async () => ({ conversation: { ...emptyConversation, pending_submission: pending } }) });
  vi.stubGlobal("fetch", fetchMock);
  render(<ConversationPage />);
  await waitFor(() => expect(screen.getByLabelText("Message")).toBeEnabled());
  fireEvent(window, new Event("focus"));
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Synthetic new reading" } });
  fireEvent.click(screen.getByRole("button", { name: "Send", exact: true }));
  expect(await screen.findByText("168 / 105")).toBeInTheDocument();
  release({ ok: true, json: async () => emptyConversation });
  await waitFor(() => expect(screen.getByText("168 / 105")).toBeInTheDocument());
});

it("shows sending/failure and retries the same operation key", async () => {
  let reject!: (reason: Error) => void;
  const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => emptyConversation }).mockReturnValueOnce(new Promise((_resolve, fail) => { reject = fail; })).mockResolvedValueOnce({ ok: true, json: async () => ({ conversation: emptyConversation }) });
  vi.stubGlobal("fetch", fetchMock);
  render(<ConversationPage />);
  await waitFor(() => expect(screen.getByLabelText("Message")).toBeEnabled());
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Synthetic retry text" } });
  fireEvent.click(screen.getByRole("button", { name: "Send", exact: true }));
  expect(await screen.findByText(/Sending…/)).toBeInTheDocument();
  reject(new Error("Deliberately dropped response"));
  fireEvent.click(await screen.findByRole("button", { name: "Retry message", exact: true }));
  await waitFor(() => expect(screen.queryByText(/Sending…/)).not.toBeInTheDocument());
  const first = JSON.parse(fetchMock.mock.calls[1][1].body), retry = JSON.parse(fetchMock.mock.calls[2][1].body);
  expect(first.client_message_id).toMatch(/^[0-9a-f-]{36}$/);
  expect(retry).toEqual(first);
  expect(screen.getByLabelText("Message")).toHaveValue("");
});

it("restores only the current patient tab draft after remount", async () => {
  sessionStorage.clear();
  const first = { ...emptyConversation, draft_scope: "synthetic-patient-a" };
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => first }));
  const view = render(<ConversationPage />);
  await waitFor(() => expect(screen.getByLabelText("Message")).toBeEnabled());
  fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Private synthetic draft A" } });
  view.unmount();
  const restored = render(<ConversationPage />);
  await waitFor(() => expect(screen.getByLabelText("Message")).toHaveValue("Private synthetic draft A"));
  restored.unmount();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...emptyConversation, draft_scope: "synthetic-patient-b" }) }));
  render(<ConversationPage />);
  await waitFor(() => expect(screen.getByLabelText("Message")).toBeEnabled());
  expect(screen.getByLabelText("Message")).toHaveValue("");
  sessionStorage.clear();
});

it("does not refresh away unsaved correction fields", async () => {
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...emptyConversation, pending_submission: pending }) });
  vi.stubGlobal("fetch", fetchMock);
  render(<ConversationPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Correct details", exact: true }));
  fireEvent.change(await screen.findByLabelText("Systolic"), { target: { value: "145" } });
  fireEvent(window, new Event("focus"));
  expect(screen.getByLabelText("Systolic")).toHaveValue(145);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
