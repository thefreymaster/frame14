import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HomeHeader } from "../../src/components/HomeHeader";
import { MoonAndSong } from "../../src/components/MoonAndSong";
import { renderWithProviders } from "./helpers/render";

const SONG = { title: "Hold On", artist: "The California Honeydrops" };
const draw = (ui: React.ReactElement) => renderWithProviders(ui).container;

describe("MoonAndSong", () => {
  it("has the moon and the song in one row", () => {
    const el = draw(<MoonAndSong song={SONG} />);
    const row = el.querySelector('[data-tb="moon-row"]')!;
    expect(row.querySelector("[data-moon-line]")).not.toBeNull();
    expect(row.querySelector('[data-tb="song"] [data-now-playing]')).toHaveTextContent(
      "Hold On · The California Honeydrops",
    );
  });

  it("is the moon's line alone with no song", () => {
    const el = draw(<MoonAndSong song={null} />);
    expect(el.querySelector("[data-moon-line]")).not.toBeNull();
    expect(el.querySelector("[data-now-playing]")).toBeNull();
    expect(el.querySelector('[data-tb="moon-row"]')).toBeNull();
  });

  it("is the song alone, or nothing, without the moon", () => {
    const el = draw(<MoonAndSong song={SONG} moon={false} />);
    expect(el.querySelector("[data-moon-line]")).toBeNull();
    expect(el.querySelector("[data-now-playing]")).not.toBeNull();
    expect(draw(<MoonAndSong moon={false} />).querySelector("[data-moon-line], [data-now-playing]")).toBeNull();
  });
});

describe("the frame's first card", () => {
  it("still shows the song with no weather", () => {
    const el = draw(<HomeHeader internet={{ connected: true }} song={SONG} />);
    expect(el.querySelector("[data-now-playing-title]")).toHaveTextContent("Hold On");
    expect(el.querySelector("[data-moon-line]")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
