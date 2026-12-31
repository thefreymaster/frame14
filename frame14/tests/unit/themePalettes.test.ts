import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_PALETTE,
  FORMER_PALETTE,
  PALETTE_STEPS,
  PALETTES,
  LIGHT_CARD,
  THEME_PALETTES,
  GLASS_PALETTES,
  SKIN_PALETTES,
  isThemePalette,
  onGlass,
  paletteOf,
  wallpaperImage,
  type PaletteColors,
} from "../../src/lib/themePalettes";
import { NAV_SURFACE_TINT } from "../../src/lib/floatingSurface";
import { drawsPart, skin, SKINS } from "../../src/lib/skins";

const channels = (hex: string) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });

// WCAG's relative luminance of a #rrggbb colour.
function luminance(hex: string) {
  const [r, g, b] = channels(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// WCAG's contrast ratio of two colours.
function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// A colour's OKLCH chroma (how far from gray) and hue in degrees.
function tint(hex: string) {
  const [r, g, b] = channels(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { chroma: Math.hypot(A, B), hue: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}

// Every colour a palette has, by name.
function colours(p: PaletteColors): Record<string, string> {
  return { ...p.scale, paper: p.paper, ink: p.ink, card: p.card };
}

// The steps that keep gray's lightness in every quiet palette.
const LIGHT_HALF = ["50", "100", "200", "300", "400", "600"] as const;
// Dark surfaces from the page up: the page, the wells in a card, the muted
// wells, the card, its borders, the raised steps.
const DARK_ORDER = ["ink", "950", "900", "card", "800", "700"] as const;

// The most colour a neutral may carry, and a light page under white cards.
const TINT_CHROMA_MAX = 0.03;
const PAPER_CHROMA_MAX = 0.008;

// The palettes whose cards stand on their page with a colour of their own.
// Outlines' are the page's (0.166.0), Embossed's are pressed into it
// (0.168.0) and Apple Home's are glass over a wallpaper (0.188.0), so the
// rules about a card on its page aren't theirs.
const FILLED = THEME_PALETTES.filter(
  (name) =>
    !PALETTES[name].outlined &&
    !PALETTES[name].embossed &&
    !PALETTES[name].glass &&
    !PALETTES[name].skin,
);

// The quiet neutrals: every palette but the skins, whose colours are a look
// of their own (a grey chassis, one red).
const NEUTRALS = THEME_PALETTES.filter((name) => !PALETTES[name].skin);

// A translucent colour (#rrggbbaa) laid over an opaque one, as the browser
// paints it: the hex of what shows.
function over(top: string, under: string) {
  const alpha = top.length === 9 ? parseInt(top.slice(7, 9), 16) / 255 : 1;
  return (
    "#" +
    [1, 3, 5]
      .map((i) => {
        const t = parseInt(top.slice(i, i + 2), 16);
        const u = parseInt(under.slice(i, i + 2), 16);
        return Math.round(t * alpha + u * (1 - alpha)).toString(16).padStart(2, "0");
      })
      .join("")
  );
}

describe("the palettes", () => {
  it("are gray, outlines, embossed, apple, jurassic and skynet, each a whole scale of colours", () => {
    expect(THEME_PALETTES).toEqual(["gray", "outlines", "embossed", "apple", "jurassic", "skynet"]);
    expect(FILLED).toEqual(["gray"]);
    for (const name of THEME_PALETTES) {
      expect(Object.keys(PALETTES[name].scale)).toEqual([...PALETTE_STEPS]);
      for (const value of Object.values(colours(PALETTES[name]))) {
        expect(value, name).toMatch(/^#[0-9a-f]{6}$/i);
      }
      expect(isThemePalette(name)).toBe(true);
    }
    expect(isThemePalette("neon")).toBe(false);
    // Sand was one until 0.169.0 ("Get rid of the sand theme"), Slate later.
    expect(isThemePalette("sand")).toBe(false);
    expect(isThemePalette("slate")).toBe(false);
    expect(paletteOf("slate")).toBe("gray");
    expect(Object.keys(PALETTES)).toEqual([...THEME_PALETTES]);
  });

  it("keep Chakra gray's lightness through the light half, so its contrast holds", () => {
    const gray = colours(PALETTES.gray);
    for (const name of NEUTRALS) {
      const own = colours(PALETTES[name]);
      for (const step of LIGHT_HALF) {
        // As a contrast ratio against gray's own step: within 6%.
        const ratio = contrast(own[step], gray[step]);
        expect(ratio, `${name} ${step}`).toBeLessThan(1.06);
      }
    }
  });

  it("are quiet neutrals: no step carries more colour than a gray does (0.164.0)", () => {
    for (const name of NEUTRALS) {
      const { paper, ...steps } = colours(PALETTES[name]);
      for (const [step, value] of Object.entries(steps)) {
        expect(tint(value).chroma, `${name} ${step}`).toBeLessThan(TINT_CHROMA_MAX);
      }
      expect(tint(paper).chroma, `${name} paper`).toBeLessThan(PAPER_CHROMA_MAX);
    }
  });

  it("keep the dark surfaces in gray's order and the text on them readable", () => {
    for (const name of FILLED) {
      const own = colours(PALETTES[name]);
      const levels = DARK_ORDER.map((step) => luminance(own[step]));
      expect([...levels].sort((a, b) => a - b), name).toEqual(levels);
      // The card off the page, its wells and its border off the card.
      expect(contrast(own.card, own.ink), `${name} card on the page`).toBeGreaterThan(1.15);
      expect(contrast(own.card, own["950"]), `${name} well in a card`).toBeGreaterThan(1.1);
      expect(contrast(own["700"], own.card), `${name} card border`).toBeGreaterThan(1.5);
      // fg, fg.muted and fg.subtle on a card, and fg.muted in a well.
      expect(contrast(own["50"], own.card), `${name} text`).toBeGreaterThan(12);
      expect(contrast(own["400"], own.card), `${name} muted text`).toBeGreaterThan(5.5);
      expect(contrast(own["500"], own.card), `${name} subtle text`).toBeGreaterThan(3.4);
      expect(contrast(own["400"], own["950"]), `${name} muted text in a well`).toBeGreaterThan(6.5);
    }
  });

  it("are Chakra's own values in gray, but the light page", () => {
    expect(PALETTES.gray.ink).toBe("#09090B");
    expect(PALETTES.gray.card).toBe("#1C1C1E");
    expect(PALETTES.gray.scale["50"]).toBe("#fafafa");
    expect(PALETTES.gray.scale["800"]).toBe("#27272a");
    expect(PALETTES.gray.scale["950"]).toBe("#111111");
  });

  it("draw Outlines' cards as the page: gray's scale, the card the page's colour in both modes (0.166.0)", () => {
    const { scale, paper, ink, card, outlined } = PALETTES.outlines;
    expect(outlined).toBe(true);
    expect(scale).toEqual(PALETTES.gray.scale);
    // Dark: `bg.surface` is the card, the page the ink. Light: the cards are
    // Chakra's panel white, so the page is too.
    expect(card).toBe(ink);
    expect(ink).toBe(PALETTES.gray.ink);
    expect(paper).toBe(LIGHT_CARD);
    expect(paper).toBe("#ffffff");
    // The outline is all there is: `border.surface` (200 by day, 700 by
    // night) off the page, and the tiles' wells off the card.
    expect(contrast(scale["200"], paper), "outline by day").toBeGreaterThan(1.2);
    expect(contrast(scale["700"], ink), "outline by night").toBeGreaterThan(1.8);
    expect(contrast(scale["900"], card), "well in a card").toBeGreaterThan(1.1);
    // And the text on it.
    expect(contrast(ink, paper), "text by day").toBeGreaterThan(15);
    expect(contrast(scale["600"], paper), "muted text by day").toBeGreaterThan(7);
    expect(contrast(scale["50"], card), "text by night").toBeGreaterThan(15);
    expect(contrast(scale["400"], card), "muted text by night").toBeGreaterThan(7);
    expect(contrast(scale["500"], card), "subtle text by night").toBeGreaterThan(3.4);
    // No other palette is outlined.
    expect(THEME_PALETTES.filter((name) => PALETTES[name].outlined)).toEqual(["outlines"]);
  });

  it("press Embossed's cards into the page: gray's scale, a page with body to it, the cards its floor by night (0.168.0)", () => {
    const { scale, paper, ink, card, embossed, outlined } = PALETTES.embossed;
    expect(embossed).toBe(true);
    expect(outlined).toBeUndefined();
    expect(scale).toEqual(PALETTES.gray.scale);
    // By day the cards keep their white (`bg.surface` is the panel's), so
    // what Chakra draws on a white card still shows; the page is deeper than
    // gray's, for the recess to have an edge, and still lighter than the
    // borders drawn on it.
    expect(contrast(paper, LIGHT_CARD), "page under the cards by day").toBeGreaterThan(1.15);
    expect(luminance(paper), "deeper than gray's page").toBeLessThan(luminance(PALETTES.gray.paper));
    expect(luminance(paper), "lighter than a border").toBeGreaterThan(luminance(scale["200"]));
    // By night the one palette whose cards are darker than its page, with
    // the tiles' wells (900) standing back up from them.
    expect(luminance(card), "card under the page").toBeLessThan(luminance(ink));
    expect(contrast(ink, card), "card in the page by night").toBeGreaterThan(1.12);
    expect(luminance(scale["900"]), "tile on the card").toBeGreaterThan(luminance(card));
    expect(contrast(scale["700"], card), "card border").toBeGreaterThan(1.8);
    // The text: on the white cards and the page by day, on the cards and the
    // page by night (fg, fg.muted, and the cards' faintest).
    expect(contrast(ink, LIGHT_CARD), "text by day").toBeGreaterThan(15);
    expect(contrast(ink, paper), "text on the page by day").toBeGreaterThan(13);
    expect(contrast(scale["600"], paper), "muted text on the page by day").toBeGreaterThan(6);
    expect(contrast(scale["50"], card), "text by night").toBeGreaterThan(15);
    expect(contrast(scale["400"], card), "muted text by night").toBeGreaterThan(7);
    expect(contrast(scale["500"], card), "subtle text by night").toBeGreaterThan(3.4);
    expect(contrast(scale["50"], ink), "text on the page by night").toBeGreaterThan(13);
    expect(contrast(scale["400"], ink), "muted text on the page by night").toBeGreaterThan(5.5);
    // No other palette is embossed.
    expect(THEME_PALETTES.filter((name) => PALETTES[name].embossed)).toEqual(["embossed"]);
  });

  // 0.188.0, the user: "create a new theme that looks like the Apple home app".
  describe("Apple Home", () => {
    const apple = PALETTES.apple;
    const glass = apple.glass!;
    // Every point of a wallpaper a card can lie over: each stop of its wash,
    // and each glow at its strongest over each stop.
    const points = (mode: "light" | "dark") => {
      const { wash, glows } = glass.wallpaper[mode];
      return wash.flatMap((stop) => [stop, ...glows.map((g) => over(g.colour, stop))]);
    };
    const onCard = (mode: "light" | "dark") => points(mode).map((p) => over(glass.card[mode], p));
    const least = (text: string, grounds: string[]) => Math.min(...grounds.map((g) => contrast(text, g)));

    it("is gray's scale under glass on a wallpaper: neither outlined nor pressed in, with corners of its own", () => {
      expect(apple.label).toBe("Apple Home");
      expect(apple.scale).toEqual(PALETTES.gray.scale);
      expect(apple.outlined).toBeUndefined();
      expect(apple.embossed).toBeUndefined();
      expect(THEME_PALETTES.filter((name) => PALETTES[name].glass)).toEqual(["apple"]);
      expect(THEME_PALETTES.filter((name) => PALETTES[name].corners)).toEqual(["apple", "jurassic", "skynet"]);
    });

    it("draws with glass: every material translucent, by day and by night, the wallpaper's wash opaque under its glows", () => {
      for (const material of ["card", "edge", "tile", "fill", "float", "well"] as const) {
        for (const mode of ["light", "dark"] as const) {
          const colour = glass[material][mode];
          expect(colour, `${material} ${mode}`).toMatch(/^#[0-9a-f]{8}$/i);
          const alpha = parseInt(colour.slice(7), 16) / 255;
          expect(alpha, `${material} ${mode}`).toBeGreaterThan(0);
          expect(alpha, `${material} ${mode}`).toBeLessThan(1);
        }
      }
      for (const mode of ["light", "dark"] as const) {
        const { wash, glows } = glass.wallpaper[mode];
        for (const stop of wash) expect(stop, mode).toMatch(/^#[0-9a-f]{6}$/i);
        for (const glow of glows) expect(glow.colour, mode).toMatch(/^#[0-9a-f]{8}$/i);
        // As CSS: a radial gradient a glow, fading to clear, over the wash.
        const image = wallpaperImage(glass.wallpaper[mode]);
        expect(image.match(/radial-gradient\(/g)).toHaveLength(glows.length);
        expect(image).toMatch(/, linear-gradient\(180deg, [^)]*\)$/);
        for (const glow of glows) expect(image).toContain(`${glow.colour}, transparent 70%`);
      }
      // What floats over the page — a menu, a modal — is a thicker glass than
      // a card's (0.189.1), frosted where it lies: translucent still, but
      // more of itself than a card's glass is (it was nearly opaque and
      // unfrosted, the page's words faint through it).
      const alpha = (hex: string) => parseInt(hex.slice(7), 16) / 255;
      for (const mode of ["light", "dark"] as const) {
        expect(alpha(glass.float[mode]), mode).toBeGreaterThan(alpha(glass.card[mode]));
        expect(alpha(glass.float[mode]), mode).toBeGreaterThanOrEqual(0.85);
      }
    });

    // 0.189.1, the user: "Apple home theme should influence the thermostat
    // and menu components".
    it("reads the words on what floats over the page wherever it lies — the wallpaper, a card, a lit tile under it", () => {
      const floating = (mode: "light" | "dark", under: string[]) => under.map((g) => over(glass.float[mode], g));
      // By night: fg (50) and fg.muted (400), over the wallpaper, a card,
      // and a white tile that is on — the lightest thing under a menu.
      const night = floating("dark", [...points("dark"), ...onCard("dark"), "#ffffff"]);
      expect(least(apple.scale["50"], night), "fg by night").toBeGreaterThan(9);
      expect(least(apple.scale["400"], night), "fg.muted by night").toBeGreaterThan(3.5);
      // By day: the ink and fg.muted (600) over the wallpaper and a card.
      const day = floating("light", [...points("light"), ...onCard("light")]);
      expect(least(apple.ink, day), "fg by day").toBeGreaterThan(13);
      expect(least(apple.scale["600"], day), "fg.muted by day").toBeGreaterThan(6);
    });

    // 0.189.2, the user, of the menus, with a screenshot of the Home app's
    // own: "Menus need to be Apple home ified … Only in the Apple home theme".
    it("draws a menu as the Home app's: by night a grey glass lighter than a sheet's, its words and its own muted ones reading wherever it lies, its rules showing", () => {
      const alpha = (hex: string) => parseInt(hex.slice(7), 16) / 255;
      for (const mode of ["light", "dark"] as const) {
        expect(glass.menu[mode], mode).toMatch(/^#[0-9a-f]{8}$/i);
        expect(glass.menuRule[mode], mode).toMatch(/^#[0-9a-f]{8}$/i);
        expect(glass.menuMuted[mode], mode).toMatch(/^#[0-9a-f]{6}$/i);
        // Thick enough to hide what is under it, as a sheet's.
        expect(alpha(glass.menu[mode]), mode).toBeGreaterThanOrEqual(0.85);
        expect(alpha(glass.menu[mode]), mode).toBeLessThan(1);
      }
      // By night a mid grey, lighter than a sheet's glass — the Home app's —
      // and no warmer or cooler than a grey.
      expect(luminance(glass.menu.dark.slice(0, 7))).toBeGreaterThan(luminance(glass.float.dark.slice(0, 7)));
      expect(tint(glass.menu.dark.slice(0, 7)).chroma).toBeLessThan(0.01);
      const menu = (mode: "light" | "dark", under: string[]) => under.map((g) => over(glass.menu[mode], g));
      // By night: fg (50) and the menu's muted words over the wallpaper, a
      // card, and a white tile that is on — the lightest thing under a menu.
      const night = menu("dark", [...points("dark"), ...onCard("dark"), "#ffffff"]);
      expect(least(apple.scale["50"], night), "fg by night").toBeGreaterThan(6.5);
      expect(least(glass.menuMuted.dark, night), "muted by night").toBeGreaterThan(4.5);
      // …and the muted words still a step under fg.
      expect(contrast(apple.scale["50"], glass.menuMuted.dark), "muted under fg").toBeGreaterThan(1.3);
      // By day: the ink and the muted words over the wallpaper and a card.
      const day = menu("light", [...points("light"), ...onCard("light")]);
      expect(least(apple.ink, day), "fg by day").toBeGreaterThan(13);
      expect(least(glass.menuMuted.light, day), "muted by day").toBeGreaterThan(6);
      // A rule is a visible step off the glass it lies on, by day and by night.
      for (const [mode, grounds] of [["dark", night], ["light", day]] as const) {
        const step = Math.min(...grounds.map((g) => contrast(over(glass.menuRule[mode], g), g)));
        expect(step, mode).toBeGreaterThan(1.15);
      }
    });

    it("chooses a segment as iOS does: white by day, by night a grey a step up from the track's fill, the words reading on both", () => {
      expect(glass.knob.light).toBe("#ffffff");
      expect(glass.knob.dark).toMatch(/^#[0-9a-f]{6}$/i);
      // The track is the fill, on a card or the sheet's glass.
      const tracks = onCard("dark").map((c) => over(glass.fill.dark, c));
      expect(Math.min(...tracks.map((t) => contrast(t, glass.knob.dark)))).toBeGreaterThan(1.5);
      expect(contrast(apple.scale["50"], glass.knob.dark), "fg by night").toBeGreaterThan(4.5);
      expect(contrast(apple.ink, glass.knob.light), "fg by day").toBeGreaterThan(15);
    });

    // 0.188.2, the user: "Replace the gradient with a blue to teal gradient"
    // (a warm wash of amber, rose and blue until then).
    it("has a wallpaper that runs blue at the top to teal at the foot, its glows blue and teal, by day and by night", () => {
      const BLUE = [235, 275];
      const TEAL = [180, 205];
      const within = (hex: string, [from, to]: number[]) => {
        const { hue } = tint(hex.slice(0, 7));
        return hue >= from && hue <= to;
      };
      for (const mode of ["light", "dark"] as const) {
        const { wash, glows } = glass.wallpaper[mode];
        expect(within(wash[0], BLUE), `${mode} top ${wash[0]}`).toBe(true);
        expect(within(wash[wash.length - 1], TEAL), `${mode} foot ${wash[wash.length - 1]}`).toBe(true);
        // Every stop between, and every glow, blue, teal or in between: no warm colour.
        for (const colour of [...wash, ...glows.map((g) => g.colour)]) {
          expect(within(colour, [TEAL[0], BLUE[1]]), `${mode} ${colour}`).toBe(true);
        }
        // A colour, not a gray: each stop's chroma past a gray's.
        for (const stop of wash) expect(tint(stop).chroma, `${mode} ${stop}`).toBeGreaterThan(0.02);
      }
    });

    it("keeps a card's words readable on the glass wherever it lies on the wallpaper, by night and by day", () => {
      const { scale, ink } = apple;
      // By night: fg (50), fg.muted (400) and the cards' faintest (500).
      expect(least(scale["50"], onCard("dark")), "text by night").toBeGreaterThan(13);
      expect(least(scale["400"], onCard("dark")), "muted text by night").toBeGreaterThan(5.5);
      expect(least(scale["500"], onCard("dark")), "subtle text by night").toBeGreaterThan(3);
      // By day: the ink and fg.muted (600).
      expect(least(ink, onCard("light")), "text by day").toBeGreaterThan(13);
      expect(least(scale["600"], onCard("light")), "muted text by day").toBeGreaterThan(5.5);
      // And straight on the wallpaper — a page's own title — still read.
      expect(least(scale["50"], points("dark")), "text on the wallpaper by night").toBeGreaterThan(9);
      expect(least(ink, points("light")), "text on the wallpaper by day").toBeGreaterThan(10);
      expect(least(scale["400"], points("dark")), "muted text on the wallpaper by night").toBeGreaterThan(4);
      expect(least(scale["600"], points("light")), "muted text on the wallpaper by day").toBeGreaterThan(4.5);
    });

    it("has the Home app's orange for the selected tab: opaque, and readable on its pill over the nav's glass", () => {
      // The nav is the cards' glass at NAV_SURFACE_TINT, the pill iOS's fill on it.
      const pills = (mode: "light" | "dark") => {
        const card = glass.card[mode];
        const alpha = Math.round(parseInt(card.slice(7), 16) * (NAV_SURFACE_TINT / 100));
        const nav = card.slice(0, 7) + alpha.toString(16).padStart(2, "0");
        return points(mode).map((p) => over(glass.fill[mode], over(nav, p)));
      };
      for (const mode of ["light", "dark"] as const) expect(glass.accent[mode]).toMatch(/^#[0-9a-f]{6}$/i);
      // An orange: red over green over blue.
      for (const mode of ["light", "dark"] as const) {
        const [r, g, b] = [1, 3, 5].map((i) => parseInt(glass.accent[mode].slice(i, i + 2), 16));
        expect(r).toBeGreaterThan(g);
        expect(g).toBeGreaterThan(b);
      }
      expect(least(glass.accent.dark, pills("dark")), "by night").toBeGreaterThan(4.5);
      expect(least(glass.accent.light, pills("light")), "by day").toBeGreaterThan(3);
    });

    it("sets a tile's icon in a well a step off the tile, the bulb's yellow clear in it by night", () => {
      for (const mode of ["light", "dark"] as const) {
        const tiles = onCard(mode).map((c) => over(glass.tile[mode], c));
        const wells = tiles.map((t) => over(glass.well[mode], t));
        expect(Math.min(...tiles.map((t, i) => contrast(t, wells[i]))), mode).toBeGreaterThan(1.1);
      }
      // Chakra's yellow.400, the glyph of a light that is off.
      const wells = onCard("dark").map((c) => over(glass.well.dark, over(glass.tile.dark, c)));
      expect(least("#facc15", wells)).toBeGreaterThan(4.5);
    });

    it("styles a component only where the palette is glass, by its condition: no palette named in the component", () => {
      expect(GLASS_PALETTES).toEqual(["apple"]);
      expect(onGlass({ rounded: "full" })).toEqual({ _apple: { rounded: "full" } });
    });

    it("sets a tile off its card, and a tile that is on — white — off both", () => {
      for (const mode of ["light", "dark"] as const) {
        const cards = onCard(mode);
        const tiles = cards.map((c) => over(glass.tile[mode], c));
        const steps = cards.map((c, i) => contrast(c, tiles[i]));
        expect(Math.min(...steps), `an off tile on its card, ${mode}`).toBeGreaterThan(1.15);
        // A lit tile is white: off the card, and off an off tile.
        expect(least("#ffffff", cards), `a lit tile on its card, ${mode}`).toBeGreaterThan(1.05);
        expect(least("#ffffff", tiles), `a lit tile beside an off one, ${mode}`).toBeGreaterThan(1.1);
        // A well a step off its card too.
        const wells = cards.map((c) => over(glass.fill[mode], c));
        expect(Math.min(...cards.map((c, i) => contrast(c, wells[i]))), `a well, ${mode}`).toBeGreaterThan(1.1);
      }
      // A lit tile's words are dark on its white: fg (900) and fg.muted (600).
      expect(contrast(apple.scale["900"], "#ffffff")).toBeGreaterThan(15);
      expect(contrast(apple.scale["600"], "#ffffff")).toBeGreaterThan(7);
    });

    it("has a page colour that is the wallpaper's own middle, for the splash before it and the header's frost", () => {
      const middle = (mode: "light" | "dark") => {
        const { wash } = glass.wallpaper[mode];
        return wash[Math.floor(wash.length / 2)];
      };
      expect(contrast(apple.ink, middle("dark"))).toBeLessThan(1.1);
      expect(contrast(apple.paper, middle("light"))).toBeLessThan(1.15);
      // `card` is the glass as it shows over the ink.
      expect(apple.card).toBe(over(glass.card.dark, apple.ink));
    });

    it("has rounder corners that are still concentric: a tile's no rounder than its card's less a card's padding", () => {
      const { sm, surface } = apple.corners!;
      const rems = (v: string) => parseFloat(v);
      expect(sm).toMatch(/^[\d.]+rem$/);
      expect(surface).toMatch(/^[\d.]+rem$/);
      // Rounder than the theme's own: 0.25rem and 0.75rem.
      expect(rems(sm)).toBeGreaterThan(0.25);
      expect(rems(surface)).toBeGreaterThan(0.75);
      // A card's padding: 1rem above a phone, 0.75rem on one.
      expect(rems(sm)).toBeLessThanOrEqual(rems(surface) - 1);
      expect(rems(sm)).toBeLessThanOrEqual(rems(surface) - 0.75);
    });
  });

  describe("the skins", () => {
    // A translucent rgba() or #rrggbbaa as #rrggbb over an opaque ground.
    const hexOf = (colour: string) => {
      const rgba = /^rgba\(([\d.]+),\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)\)$/.exec(colour);
      if (!rgba) return colour;
      const h = (n: number) => Math.round(n).toString(16).padStart(2, "0");
      return `#${h(+rgba[1])}${h(+rgba[2])}${h(+rgba[3])}${h(+rgba[4] * 255)}`;
    };
    // Each page's ground, its brightest and darkest places among them.
    const PAGE = {
      jurassic: { light: ["#a9a9a9"], dark: ["#8d8d8d"] },
      skynet: { light: ["#fff7f6", "#fbe6e3", "#f2d2ce"], dark: ["#210404", "#0d0101", "#040000"] },
    };

    it("are Jurassic Park and SKYNET, named so, with square corners and a skin each", () => {
      expect(SKIN_PALETTES).toEqual(["jurassic", "skynet"]);
      expect(PALETTES.jurassic.label).toBe("Jurassic Park");
      expect(PALETTES.skynet.label).toBe("SKYNET");
      for (const name of SKIN_PALETTES) {
        expect(PALETTES[name].corners, name).toEqual({ sm: "0px", surface: "0px" });
        expect(SKINS[name], name).toBeDefined();
      }
      expect(THEME_PALETTES.filter((n) => SKINS[n])).toEqual(SKIN_PALETTES);
    });

    it("reads its words on its page and on a card's face, by day and by night", () => {
      for (const name of ["jurassic", "skynet"] as const) {
        const { tokens } = SKINS[name]!;
        for (const mode of ["light", "dark"] as const) {
          const pages = PAGE[name][mode];
          const faces = pages.map((p) => over(hexOf(tokens["bg.surface"][mode]), p));
          for (const ground of [...pages, ...faces]) {
            for (const text of ["fg", "fg.muted"]) {
              expect(contrast(tokens[text][mode], ground), `${name} ${mode} ${text} on ${ground}`).toBeGreaterThanOrEqual(4.5);
            }
          }
          // And on a tile and a well in a card.
          for (const floor of ["bg.panel", "bg.muted"]) {
            for (const face of faces) {
              const ground = over(hexOf(tokens[floor][mode]), face);
              expect(contrast(tokens.fg[mode], ground), `${name} ${mode} fg on ${floor}`).toBeGreaterThanOrEqual(4.5);
              expect(contrast(tokens["fg.muted"][mode], ground), `${name} ${mode} fg.muted on ${floor}`).toBeGreaterThanOrEqual(4.5);
            }
          }
          // A button's words on its face.
          for (const face of faces) {
            const button = over(tokens["gray.subtle"][mode], face);
            expect(contrast(tokens["gray.fg"][mode], button), `${name} ${mode} button`).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
    });

    it("reads a badge in every status colour", () => {
      for (const name of ["jurassic", "skynet"] as const) {
        const { tokens } = SKINS[name]!;
        for (const mode of ["light", "dark"] as const) {
          const face = over(hexOf(tokens["bg.surface"][mode]), PAGE[name][mode][1] ?? PAGE[name][mode][0]);
          for (const hue of ["red", "orange", "yellow", "green", "teal", "blue", "cyan", "purple", "pink", "brand"]) {
            const badge = over(tokens[`${hue}.subtle`][mode], face);
            expect(contrast(tokens[`${hue}.fg`][mode], badge), `${name} ${mode} ${hue}`).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
    });

    it("gives SKYNET one hue: every status colour the HUD's red", () => {
      const { tokens } = SKINS.skynet!;
      for (const hue of ["red", "orange", "yellow", "green", "teal", "blue", "cyan", "purple", "pink", "brand"]) {
        for (const part of ["solid", "fg", "subtle", "muted", "emphasized", "focusRing", "border"]) {
          const { light, dark } = tokens[`${hue}.${part}`];
          expect(light, `${hue}.${part}`).toMatch(/^#b00d06/);
          expect(dark, `${hue}.${part}`).toMatch(/^#ff3b30/);
        }
      }
    });

    it("styles a part by each skin's conditions, and nothing for a palette without one", () => {
      expect(Object.keys(skin("page"))).toEqual(["_skynetLight", "_skynetDark"]);
      expect(Object.keys(skin("card"))).toEqual(["_jurassic", "_skynet"]);
      expect(Object.keys(skin("overlay"))).toEqual(["_skynetLight", "_skynetDark"]);
      for (const name of THEME_PALETTES.filter((n) => !PALETTES[n].skin)) {
        for (const part of ["page", "card", "overlay", "toaster"] as const) {
          expect(Object.keys(skin(part)).join(), name).not.toContain(name);
          expect(drawsPart(name, part), `${name} ${part}`).toBe(false);
        }
      }
      expect(drawsPart("skynet", "overlay")).toBe(true);
      expect(drawsPart("jurassic", "overlay")).toBe(false);
    });
  });

  it("are what the launch splash paints before the bundle (index.html's copies)", () => {
    const html = readFileSync("index.html", "utf-8");
    const splash = (selector: string) => {
      const at = html.indexOf(`      ${selector} {\n        --splash-bg:`);
      expect(at, selector).toBeGreaterThan(-1);
      return /--splash-bg:\s*(#[0-9a-f]+);/i.exec(html.slice(at))?.[1].toLowerCase();
    };
    expect(splash("html")).toBe(PALETTES.gray.ink.toLowerCase());
    expect(splash('html[data-theme-mode="bright"]')).toBe(PALETTES.gray.paper.toLowerCase());
    for (const name of THEME_PALETTES.filter((p) => p !== "gray")) {
      expect(splash(`html[data-palette="${name}"]`)).toBe(PALETTES[name].ink.toLowerCase());
      expect(splash(`html[data-palette="${name}"][data-theme-mode="bright"]`)).toBe(
        PALETTES[name].paper.toLowerCase(),
      );
      // And its early script wears a stored one from the first paint.
      expect(html, name).toContain(`saved === "${name}"`);
    }
    // And nothing of a palette that is gone (Sand, 0.169.0): a device that
    // stored it launches in Gray.
    expect(html).not.toContain('"sand"');
    expect(html).not.toContain('"slate"');
  });

  // 0.189.0, the user: "Make color theme default to Apple home theme"
  // (Embossed from 0.176.0: "Make embossed theme the default theme going forward").
  it("has Apple Home for a device that has kept nothing, from the first paint, and Gray still for one that kept it", () => {
    expect(DEFAULT_PALETTE).toBe("apple");
    expect(paletteOf(null)).toBe("apple");
    expect(paletteOf(undefined)).toBe("apple");
    for (const name of THEME_PALETTES) expect(paletteOf(name), name).toBe(name);
    // A name that is a palette no more is Gray, as it has been — not the default.
    expect(FORMER_PALETTE).toBe("gray");
    expect(paletteOf("sand")).toBe("gray");
    expect(paletteOf("")).toBe("gray");
    // index.html's early script: the same default, a stored Gray worn, and
    // any other stored name Gray.
    const html = readFileSync("index.html", "utf-8");
    expect(html).toContain(`var palette = "${DEFAULT_PALETTE}";`);
    expect(html).toContain('saved === "gray"');
    expect(html).toMatch(/else if \(saved\) \{[^}]*palette = "gray";/);
  });
});
