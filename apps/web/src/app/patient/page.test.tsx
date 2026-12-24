import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import PatientPage from "./page";
import { workspaceDictionary } from "../../lib/patient-workspace-text";

const home = {
  profile: { display_name: "Tariro Moyo", synthetic_identifier: "CS-PAT-001", preferred_language: "en" },
  readings: [{ id: "reading-1", systolic: 128, diastolic: 82, measured_at: "2026-07-17T10:00:00Z" }],
  follow_up: { status: "no_follow_up", message: "No care-team follow-up is currently open.", latest_care_message: null },
};

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("PatientPage", () => {
  it("requires confirmation before showing a structured reading as saved", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => home })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: "submission-1", candidate_payload: { systolic: 132, diastolic: 84, measured_at: "2026-07-18T10:00:00Z", medication_taken: "yes", context_codes: ["rested"] } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ acknowledgement: "Reading confirmed." }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ...home, readings: [{ id: "reading-2", systolic: 132, diastolic: 84, measured_at: "2026-07-18T10:00:00Z" }, ...home.readings] }) });
    vi.stubGlobal("fetch", fetchMock);
    render(<PatientPage />);
    expect(await screen.findByText("Tariro Moyo", { exact: false })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Record blood pressure" }));
    fireEvent.change(screen.getByLabelText("Systolic"), { target: { value: "132" } });
    fireEvent.change(screen.getByLabelText("Diastolic"), { target: { value: "84" } });
    fireEvent.change(screen.getByLabelText("Measurement time"), { target: { value: "2026-07-18T10:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Review reading" }));
    expect(await screen.findByRole("heading", { name: "Confirm this reading" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm and save" }));
    expect(await screen.findByText("Reading confirmed.")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
  it("replaces a pending candidate before confirming the corrected reading", async () => {
    const candidate = { id: "original", candidate_payload: { systolic: 132, diastolic: 84, measured_at: "2026-07-18T10:00:00Z", medication_taken: "yes", context_codes: [] } };
    const revised = { ...candidate, id: "revised", candidate_payload: { ...candidate.candidate_payload, systolic: 142, medication_taken: "no", missed_medication_reason_code: "refill_unavailable", context_codes: ["feeling_unwell"], note: "Synthetic revised note." } };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => home })
      .mockResolvedValueOnce({ ok: true, json: async () => candidate })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ revised_submission: revised }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ acknowledgement: "Reading confirmed." }) })
      .mockResolvedValueOnce({ ok: true, json: async () => home });
    vi.stubGlobal("fetch", fetchMock);
    render(<PatientPage />);
    await screen.findByText("Tariro Moyo", { exact: false });
    fireEvent.click(screen.getByRole("button", { name: "Record blood pressure" }));
    fireEvent.change(screen.getByLabelText("Systolic"), { target: { value: "132" } });
    fireEvent.change(screen.getByLabelText("Diastolic"), { target: { value: "84" } });
    fireEvent.change(screen.getByLabelText("Measurement time"), { target: { value: "2026-07-18T10:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Review reading" }));
    fireEvent.click(await screen.findByRole("button", { name: "Correct reading" }));
    expect(screen.getByLabelText("Systolic")).toHaveValue(132);
    fireEvent.change(screen.getByLabelText("Systolic"), { target: { value: "142" } });
    fireEvent.change(screen.getByLabelText("Did you take your medication?"), { target: { value: "no" } });
    fireEvent.change(screen.getByLabelText("Reason for missed medication (optional)"), { target: { value: "refill_unavailable" } });
    fireEvent.click(screen.getByLabelText("Feeling unwell"));
    fireEvent.change(screen.getByLabelText("Note (optional)"), { target: { value: "Synthetic revised note." } });
    fireEvent.click(screen.getByRole("button", { name: "Review reading" }));
    expect(await screen.findByText("142 / 84")).toBeInTheDocument();
    expect(screen.getByText("Refill unavailable")).toBeInTheDocument();
    expect(screen.getByText("Feeling unwell")).toBeInTheDocument();
    expect(screen.getByText("Synthetic revised note.")).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual(expect.objectContaining({ medication_taken: "no", missed_medication_reason_code: "refill_unavailable", context_codes: ["feeling_unwell"], note: "Synthetic revised note." }));
    expect(fetchMock.mock.calls[2][0]).toBe("/api/patient/submissions/original/correct");
    fireEvent.click(screen.getByRole("button", { name: "Confirm and save" }));
    await screen.findByText("Reading confirmed.");
    expect(fetchMock.mock.calls[3][0]).toBe("/api/patient/submissions/revised/confirm");
  });

});


it("recovers pending candidates oldest first and advances after rejecting one", async () => {
  const candidate = (id: string, systolic: number) => ({ id, candidate_payload: { systolic, diastolic: 84, measured_at: "2026-10-31T08:00:00Z", medication_taken: "yes", context_codes: [], note: "Synthetic recovered candidate" } });
  const first = candidate("oldest", 132), second = candidate("newer", 134);
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ...home, pending_submissions: [first, second] }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ status: "rejected" }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ...home, pending_submissions: [second] }) });
  vi.stubGlobal("fetch", fetchMock);
  render(<PatientPage />);
  expect(await screen.findByRole("heading", { name: "Confirm this reading" })).toBeInTheDocument();
  expect(screen.getByText("132 / 84")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Record blood pressure" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Reject reading" }));
  expect(await screen.findByText("134 / 84")).toBeInTheDocument();
  expect(fetchMock.mock.calls[1][0]).toBe("/api/patient/submissions/oldest/reject");
});

it("recovers a server-created candidate when its create response is lost", async () => {
  const recovered = { id: "created-but-response-lost", candidate_payload: { systolic: 132, diastolic: 84, measured_at: "2026-10-31T08:00:00Z", medication_taken: "yes", context_codes: [] } };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => home })
    .mockRejectedValueOnce(new Error("Connection interrupted"))
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ...home, pending_submissions: [recovered] }) });
  vi.stubGlobal("fetch", fetchMock);
  render(<PatientPage />);
  await screen.findByText("Tariro Moyo", { exact: false });
  fireEvent.click(screen.getByRole("button", { name: "Record blood pressure" }));
  fireEvent.change(screen.getByLabelText("Systolic"), { target: { value: "132" } });
  fireEvent.change(screen.getByLabelText("Diastolic"), { target: { value: "84" } });
  fireEvent.change(screen.getByLabelText("Measurement time"), { target: { value: "2026-10-31T08:00" } });
  fireEvent.click(screen.getByRole("button", { name: "Review reading" }));
  expect(await screen.findByRole("heading", { name: "Confirm this reading" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Record blood pressure" })).toBeDisabled();
  expect(fetchMock).toHaveBeenCalledTimes(3);
});


it("preserves unsent correction fields when the old candidate is still pending", async () => {
  const recovered = { id: "original", candidate_payload: { systolic: 132, diastolic: 84, measured_at: "2026-10-31T08:00:00Z", medication_taken: "yes", context_codes: [] } };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ...home, pending_submissions: [recovered] }) })
    .mockRejectedValueOnce(new Error("Connection interrupted"))
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ...home, pending_submissions: [recovered] }) });
  vi.stubGlobal("fetch", fetchMock);
  render(<PatientPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Correct reading" }));
  fireEvent.change(screen.getByLabelText("Systolic"), { target: { value: "139" } });
  fireEvent.change(screen.getByLabelText("Note (optional)"), { target: { value: "Unsent synthetic edit" } });
  fireEvent.click(screen.getByRole("button", { name: "Review reading" }));
  await screen.findByText(workspaceDictionary.en.saveError);
  expect(screen.getByLabelText("Systolic")).toHaveValue(139);
  expect(screen.getByLabelText("Note (optional)")).toHaveValue("Unsent synthetic edit");
});
