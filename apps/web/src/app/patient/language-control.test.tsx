import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import LanguageControl from "./language-control";
import { workspaceDictionary } from "../../lib/patient-workspace-text";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("updates displayed language only after the server persists the preference", async () => {
  const changed = vi.fn();
  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ preferred_language: "nd" }) });
  vi.stubGlobal("fetch", fetchMock);
  render(<LanguageControl language="en" onChanged={changed} />);
  fireEvent.change(screen.getByLabelText("Language / Mutauro / Ulimi"), { target: { value: "nd" } });
  await waitFor(() => expect(changed).toHaveBeenCalledWith("nd"));
  expect(fetchMock).toHaveBeenCalledWith("/api/patient/preferences", expect.objectContaining({ method: "PATCH", body: JSON.stringify({ preferred_language: "nd" }) }));
});
it("keeps the previous language when saving fails", async () => {
  const changed = vi.fn();
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  render(<LanguageControl language="en" onChanged={changed} />);
  fireEvent.change(screen.getByLabelText("Language / Mutauro / Ulimi"), { target: { value: "sn" } });
  expect(await screen.findByRole("alert")).toHaveTextContent(workspaceDictionary.en.languageError);
  expect(changed).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Language / Mutauro / Ulimi")).toHaveValue("en");
});

it.each(["sn", "nd"] as const)("keeps %s selected and localizes a failed preference save", async language => {
  const changed = vi.fn();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ detail: "English backend failure" }) }));
  render(<LanguageControl language={language} onChanged={changed} />);
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "en" } });
  expect(await screen.findByRole("alert")).toHaveTextContent(workspaceDictionary[language].languageError);
  expect(screen.getByRole("combobox")).toHaveValue(language);
  expect(changed).not.toHaveBeenCalled();
});
