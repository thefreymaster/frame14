import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NowPlayingChip } from "../../src/components/NowPlayingChip";
import { renderWithProviders } from "./helpers/render";

const chip = (artist: string | null) =>
  renderWithProviders(<NowPlayingChip song={{ title: "Hold On", artist }} />).container.querySelector<HTMLElement>(
    "[data-now-playing]",
  )!;

describe("NowPlayingChip", () => {
  it("says the song and the artist, with nothing to press", () => {
    const el = chip("The California Honeydrops");
    expect(el.querySelector("[data-now-playing-title]")).toHaveTextContent(/^Hold On$/);
    expect(el.querySelector("[data-now-playing-artist]")).toHaveTextContent(/^The California Honeydrops$/);
    expect(el).toHaveTextContent("Hold On · The California Honeydrops");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("says the song alone without an artist", () => {
    const el = chip(null);
    expect(el).toHaveTextContent(/^Hold On$/);
    expect(el.textContent).not.toContain("·");
    expect(el.querySelector("[data-now-playing-artist]")).toBeNull();
  });
});
