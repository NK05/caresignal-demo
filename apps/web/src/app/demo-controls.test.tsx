import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
import DemoControls from "./demo-controls";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockReset();
});

describe("demo walkthrough entry", () => {
  it("selects the requested fictional patient before navigating", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ role: "patient" }) });
    vi.stubGlobal("fetch", fetchMock);
    render(<DemoControls />);
    fireEvent.change(screen.getByLabelText("Choose a patient"), {
      target: { value: "10000000-0000-4000-8000-000000000002" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Continue as patient" }),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith("/patient"));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      action: "select",
      user_id: "10000000-0000-4000-8000-000000000002",
    });
  });

  it("does not reset data until the explicit second confirmation", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ status: "reset" }) });
    vi.stubGlobal("fetch", fetchMock);
    render(<DemoControls />);
    const settings = screen.getByText("Demo settings");
    expect(settings.closest("details")).not.toHaveAttribute("open");
    fireEvent.click(settings);
    fireEvent.click(
      screen.getByRole("button", { name: "Reset fictional data" }),
    );
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm reset" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Fictional data restored",
    );
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      action: "reset",
      confirm: true,
    });
  });

  it("retains selection and offers retry after a service failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue({
          ok: false,
          json: async () => ({
            detail: "Cannot reach the demo service. Try again.",
          }),
        }),
    );
    render(<DemoControls />);
    fireEvent.change(screen.getByLabelText("Choose a patient"), {
      target: { value: "10000000-0000-4000-8000-000000000003" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Continue as patient" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again");
    expect(screen.getByLabelText("Choose a patient")).toHaveValue(
      "10000000-0000-4000-8000-000000000003",
    );
    expect(
      screen.getByRole("button", { name: "Continue as patient" }),
    ).toBeEnabled();
    expect(push).not.toHaveBeenCalled();
  });
});
