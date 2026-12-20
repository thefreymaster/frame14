import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "./helpers/render";
import { AdvancedBoard } from "../../src/components/AdvancedBoard";

// 0.189.1, the user: "Move the advanced switch to its own card and have it
// be the last card" — Settings' Advanced switch (0.189.0, lib/deviceMode)
// was first in the page's header. The card is the switch: its header holds
// it, and it doesn't fold.
const advanced = () => screen.getByRole("checkbox", { name: "Advanced" });
// The switch's own control: zag's hidden input can lag it under act.
const control = () => advanced().closest("label")!.querySelector('[data-part="control"]')!;

describe("the Advanced card", () => {
  it("is a card titled Advanced whose header holds the switch, folding to nothing", () => {
    renderWithProviders(<AdvancedBoard />);
    const heading = screen.getByRole("heading", { name: "Advanced" });
    const card = heading.closest(".chakra-card__root")!;
    expect(card).toContainElement(advanced());
    expect(card.querySelector(".chakra-card__header")).toContainElement(advanced());
    expect(card.querySelector("button[data-stretched]")).toBeNull();
    expect(screen.getByText(/Frame mode, the frames' views and display, voice/)).toBeInTheDocument();
  });

  it("is off on a new device, and turns Advanced on and off for this device", async () => {
    renderWithProviders(<AdvancedBoard />);
    expect(control()).toHaveAttribute("data-state", "unchecked");
    fireEvent.click(advanced().closest("label")!);
    await waitFor(() => expect(control()).toHaveAttribute("data-state", "checked"));
    expect(localStorage.getItem("advanced-settings")).toBe("on");
    fireEvent.click(advanced().closest("label")!);
    await waitFor(() => expect(control()).toHaveAttribute("data-state", "unchecked"));
    expect(localStorage.getItem("advanced-settings")).toBe("off");
  });

  it("is on where Advanced was turned on before", () => {
    localStorage.setItem("advanced-settings", "on");
    renderWithProviders(<AdvancedBoard />);
    expect(control()).toHaveAttribute("data-state", "checked");
  });
});
