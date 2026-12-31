import { describe, expect, it } from "vitest";
import { PaletteSwatch } from "../../src/components/PaletteSwatch";
import { PALETTES, THEME_PALETTES, wallpaperImage } from "../../src/lib/themePalettes";
import { renderWithProviders } from "./helpers/render";

// jsdom gives a hex back as rgb().
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;

// The border width an element's own rules give it. jsdom's computed width is
// 0 for any border, since the test render has no preflight `border-style:
// solid`, so it is read from the stylesheet emotion wrote.
const ruleBorderWidth = (el: Element) => {
  for (const sheet of Array.from(document.styleSheets)) {
    for (const rule of Array.from(sheet.cssRules)) {
      if (rule instanceof CSSStyleRule && rule.style.borderWidth && el.matches(rule.selectorText)) {
        return rule.style.borderWidth;
      }
    }
  }
  return undefined;
};

// A property as the element's own rules give it, read from the stylesheet
// emotion wrote: jsdom keeps no multi-layer gradient in a computed style.
const ruleValue = (el: Element, property: string) => {
  for (const sheet of Array.from(document.styleSheets)) {
    for (const rule of Array.from(sheet.cssRules)) {
      if (rule instanceof CSSStyleRule && rule.style.getPropertyValue(property) && el.matches(rule.selectorText)) {
        return rule.style.getPropertyValue(property);
      }
    }
  }
  return "";
};

describe("PaletteSwatch", () => {
  it("shows each palette's own tint: a light and a dark mid step, a different chip per palette (0.164.0)", () => {
    const { container } = renderWithProviders(
      <>
        {THEME_PALETTES.map((palette) => (
          <PaletteSwatch key={palette} palette={palette} />
        ))}
      </>,
    );
    const chips = THEME_PALETTES.map((palette) => {
      const chip = container.querySelector(`[data-palette-swatch="${palette}"]`);
      expect(chip, palette).not.toBeNull();
      const image = getComputedStyle(chip as Element).backgroundImage;
      if (PALETTES[palette].outlined) return image;
      // A dimple, not a split chip: told apart by its shade (below).
      if (PALETTES[palette].embossed) return getComputedStyle(chip as Element).boxShadow;
      // A skin's own drawing (below).
      if (PALETTES[palette].skin) return ruleValue(chip as Element, "background-image");
      // A wallpaper, not a split chip (below).
      if (PALETTES[palette].glass) return image;
      expect(image, palette).toContain(rgb(PALETTES[palette].scale["300"]));
      expect(image, palette).toContain(rgb(PALETTES[palette].scale["600"]));
      return image;
    });
    expect(new Set(chips).size).toBe(THEME_PALETTES.length);
  });

  it("shows Outlines as what it draws: an empty ring, not gray's chip again (0.166.0)", () => {
    const { container } = renderWithProviders(
      <>
        <PaletteSwatch palette="gray" />
        <PaletteSwatch palette="outlines" />
      </>,
    );
    const ring = container.querySelector('[data-palette-swatch="outlines"]') as Element;
    const gray = container.querySelector('[data-palette-swatch="gray"]') as Element;
    expect(ring).toHaveAttribute("data-outlined");
    expect(gray).not.toHaveAttribute("data-outlined");
    // Nothing filled in, and a heavier edge than a filled chip's hairline.
    expect(getComputedStyle(ring).backgroundImage).not.toContain("gradient");
    expect(getComputedStyle(gray).backgroundImage).toContain("gradient");
    expect(ruleBorderWidth(ring)).toBe("2px");
    expect(ruleBorderWidth(gray)).toBe("1px");
    expect(getComputedStyle(ring).borderColor).toBe(rgb(PALETTES.outlines.scale["400"]));
  });

  it("shows Embossed as what it draws: a dimple, shaded inside its top edge, not gray's chip again (0.168.0)", () => {
    const { container } = renderWithProviders(
      <>
        <PaletteSwatch palette="gray" />
        <PaletteSwatch palette="embossed" />
      </>,
    );
    const dimple = container.querySelector('[data-palette-swatch="embossed"]') as Element;
    const gray = container.querySelector('[data-palette-swatch="gray"]') as Element;
    expect(dimple).toHaveAttribute("data-embossed");
    expect(dimple).not.toHaveAttribute("data-outlined");
    expect(gray).not.toHaveAttribute("data-embossed");
    // One flat step of the palette, pressed in: an inner shadow, no split.
    const drawn = getComputedStyle(dimple);
    expect(drawn.backgroundImage).not.toContain("gradient");
    expect(drawn.backgroundColor).toBe(rgb(PALETTES.embossed.scale["300"]));
    expect(drawn.boxShadow).toContain("inset");
    expect(getComputedStyle(gray).boxShadow).not.toContain("inset");
    // A filled chip's hairline edge, not the ring's.
    expect(ruleBorderWidth(dimple)).toBe("1px");
  });

  it("shows Apple Home as what it draws: its wallpaper, glows over a wash, not gray's chip again (0.188.0)", () => {
    const { container } = renderWithProviders(
      <>
        <PaletteSwatch palette="gray" />
        <PaletteSwatch palette="apple" />
      </>,
    );
    const chip = container.querySelector('[data-palette-swatch="apple"]') as Element;
    const gray = container.querySelector('[data-palette-swatch="gray"]') as Element;
    expect(chip).toHaveAttribute("data-glass");
    expect(chip).not.toHaveAttribute("data-outlined");
    expect(chip).not.toHaveAttribute("data-embossed");
    expect(gray).not.toHaveAttribute("data-glass");
    // The day's wallpaper, whose glows are its colours at their clearest:
    // a radial gradient a glow over the wash's linear one, in its colours
    // (which the sheet gives back as rgb()).
    const day = PALETTES.apple.glass!.wallpaper.light;
    const drawn = ruleValue(chip, "background-image");
    expect(drawn.match(/radial-gradient\(/g)).toHaveLength(day.glows.length);
    expect(drawn).toContain("linear-gradient(180deg");
    for (const stop of day.wash) expect(drawn).toContain(rgb(stop));
    expect(wallpaperImage(day)).toContain(day.wash[0]);
    expect(ruleValue(gray, "background-image")).not.toContain("radial-gradient");
    // A filled chip's hairline edge, not the ring's.
    expect(ruleBorderWidth(chip)).toBe("1px");
  });

  it("shows the skins as small squares of their own: a grey panel with a pane and a lemon bar, red glass with a reticle", () => {
    const { container } = renderWithProviders(
      <>
        <PaletteSwatch palette="jurassic" />
        <PaletteSwatch palette="skynet" />
      </>,
    );
    const park = container.querySelector('[data-palette-swatch="jurassic"]') as Element;
    const hud = container.querySelector('[data-palette-swatch="skynet"]') as Element;
    for (const chip of [park, hud]) expect(chip).toHaveAttribute("data-skin");
    expect(ruleValue(park, "background-image")).toContain(rgb("#f0fc60"));
    expect(ruleValue(park, "background-image")).toContain(rgb("#000000"));
    expect(ruleValue(hud, "background-image")).toContain("data:image/svg+xml");
    expect(ruleValue(hud, "background-image")).toContain("radial-gradient");
  });
});
