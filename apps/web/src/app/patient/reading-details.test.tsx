import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import ReadingDetails from "./reading-details";
import { workspaceDictionary } from "../../lib/patient-workspace-text";
afterEach(cleanup);
const candidate = {
  systolic: 132,
  diastolic: 84,
  measured_at: "2026-10-31T10:00:00Z",
  medication_taken: "no",
  missed_medication_reason_code: "refill_unavailable",
  context_codes: ["feeling_unwell", "rested"],
  note: "Synthetic note to confirm.",
};
it("shows every persisted candidate field including rule-driving context and reason", () => {
  render(<ReadingDetails candidate={candidate} language="en" />);
  expect(screen.getByText("No", { exact: true })).toBeInTheDocument();
  expect(
    screen.getByText("Refill unavailable", { exact: true }),
  ).toBeInTheDocument();
  expect(screen.getByText(/Feeling unwell, I was resting/)).toBeInTheDocument();
  expect(screen.getByText(candidate.note)).toBeInTheDocument();
});
it.each(["sn", "nd"] as const)("renders candidate labels in %s", (language) => {
  render(<ReadingDetails candidate={candidate} language={language} />);
  expect(
    screen.getByText(workspaceDictionary[language].context),
  ).toBeInTheDocument();
  expect(
    screen.getByText(workspaceDictionary[language].refill_unavailable),
  ).toBeInTheDocument();
});

it("keeps the confirmation focused when optional details are empty", () => {
  render(
    <ReadingDetails
      candidate={{
        ...candidate,
        medication_taken: "yes",
        missed_medication_reason_code: null,
        context_codes: [],
        note: null,
      }}
      language="en"
    />,
  );
  expect(screen.getByText("Yes")).toBeInTheDocument();
  for (const key of ["reason", "context", "note"] as const)
    expect(
      screen.queryByText(workspaceDictionary.en[key]),
    ).not.toBeInTheDocument();
});
