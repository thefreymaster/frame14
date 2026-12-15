import { screen as dom } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithProviders } from "./helpers/render";
import { PageTransition } from "../../src/components/PageTransition";

const page = () => dom.getByText("the page").parentElement!;
const animation = () => getComputedStyle(page()).animationName;

describe("the route's entrance", () => {
  afterEach(() => {
    delete document.documentElement.dataset.splash;
  });

  it("plays for a page mounted once the launch is over", () => {
    renderWithProviders(<PageTransition><p>the page</p></PageTransition>);
    expect(page()).toHaveAttribute("data-page-transition", "enter");
    expect(animation()).toMatch(/fade-in/);
  });

  it("plays under the logo, where it is over before the hand-over", () => {
    document.documentElement.dataset.splash = "up";
    renderWithProviders(<PageTransition><p>the page</p></PageTransition>);
    expect(page()).toHaveAttribute("data-page-transition", "enter");
  });

  it("doesn't play for the page a launch reveals whole, and doesn't start once it is shown", () => {
    // A kept screen up, or a quick launch with no logo: pageReady shows the
    // page in the same task as its first render.
    document.documentElement.dataset.splash = "pending";
    const { rerender } = renderWithProviders(<PageTransition><p>the page</p></PageTransition>);
    expect(page()).toHaveAttribute("data-page-transition", "still");
    expect(animation()).not.toMatch(/fade-in/);
    delete document.documentElement.dataset.splash;
    rerender(<PageTransition><p>the page</p></PageTransition>);
    expect(page()).toHaveAttribute("data-page-transition", "still");
    expect(animation()).not.toMatch(/fade-in/);
  });
});
