import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HomePage from "./page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe("HomePage", () => {
  it("states the product boundary and supported languages", () => {
    render(<HomePage />);

    expect(screen.getByRole("heading", { name: /after a patient shares/i })).toBeInTheDocument();
    expect(screen.getByText(/English · chiShona · isiNdebele/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Choose a patient")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /explore caresignal/i })).toHaveAttribute("id", "demo-heading");
    expect(screen.getByText(/does not diagnose conditions/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /start the walkthrough/i })).toHaveAttribute(
      "href",
      "#demo-heading",
    );
  });
});
