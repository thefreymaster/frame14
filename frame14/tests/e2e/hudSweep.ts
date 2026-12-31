import type { Page } from "@playwright/test";

/** What on a page in SKYNET isn't the HUD's, a line an element. */
export interface Strays {
  /** A colour that is neither the red, a neutral nor the day's pink. */
  hue: string[];
  /** A painted corner that isn't square. */
  round: string[];
  /** Words not drawn in capitals. */
  caps: string[];
}

/**
 * Everything on the page read as the browser computed it. Left out: pictures,
 * and what says it is data (`data-hue="data"`: team colours, a light's
 * swatches, the other themes' swatches). The corners left round are the
 * reticle a dial's face is and the fan's wind.
 */
export function strays(page: Page): Promise<Strays> {
  return page.evaluate(() => {
    const DATA =
      "img, video, canvas, iframe, [data-hue=data], [data-skin-overlay], [data-wallpaper], #kept-screen, #splash";
    const ROUND = "[data-dial-face], [data-fan-gust]";
    type Rgba = [number, number, number, number];
    const parse = (value: string): (Rgba | null)[] => {
      const found: (Rgba | null)[] = [];
      for (const m of value.matchAll(/rgba?\(([^)]+)\)|color\(srgb ([^)]+)\)/g)) {
        const n = (m[1] ?? m[2]).split(/[\s,/]+/).filter(Boolean).map(Number);
        const scale = m[1] ? 1 : 255;
        found.push([n[0] * scale, n[1] * scale, n[2] * scale, n.length > 3 ? n[3] : 1]);
      }
      // A colour this can't read is a stray, to be looked at.
      if (/oklab|oklch|hsl\(|lab\(/.test(value)) found.push(null);
      return found;
    };
    const otherHue = (c: Rgba | null) => {
      if (c === null) return true;
      const [r, g, b, a] = c;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const d = max - min;
      // Clear, or a grey (black and white with it).
      if (a < 0.02 || d <= 8) return false;
      const l = (max + min) / 510;
      const s = d / 255 / (1 - Math.abs(2 * l - 1) || 1);
      const sixth = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      const h = (sixth * 60 + 360) % 360;
      return s > 0.15 && h > 20 && h < 340;
    };
    const name = (el: Element) => {
      const attrs = [...el.attributes]
        .filter((a) => a.name.startsWith("data-") || a.name === "role" || a.name === "aria-label")
        .slice(0, 4)
        .map((a) => `${a.name}=${a.value.slice(0, 20)}`)
        .join(" ");
      return `${el.tagName.toLowerCase()} [${attrs}] "${(el.textContent ?? "").trim().slice(0, 30)}"`;
    };
    const hue = new Set<string>();
    const round = new Set<string>();
    const caps = new Set<string>();
    for (const el of document.querySelectorAll("body *")) {
      if (el.closest(DATA) || el.closest("script, style, defs, mask")) continue;
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const box = el.getBoundingClientRect();
      if (box.width <= 1.5 && box.height <= 1.5) continue;
      const text = [...el.childNodes]
        .filter((n) => n.nodeType === Node.TEXT_NODE)
        .map((n) => n.textContent)
        .join("")
        .trim();
      for (const pseudo of [null, "::before", "::after"]) {
        const cs = getComputedStyle(el, pseudo);
        if (pseudo && (cs.content === "none" || cs.content === "normal" || cs.display === "none")) continue;
        const values: [string, string][] = [
          ["bg", cs.backgroundColor],
          ["image", cs.backgroundImage],
          ["shadow", cs.boxShadow],
        ];
        if ((!pseudo && text) || el.tagName === "svg") values.push(["color", cs.color]);
        const bordered = (["Top", "Right", "Bottom", "Left"] as const).filter(
          (side) => parseFloat(cs[`border${side}Width`]) > 0 && cs[`border${side}Style`] !== "none",
        );
        for (const side of bordered) values.push(["border", cs[`border${side}Color`]]);
        const outlined = cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0;
        if (outlined) values.push(["outline", cs.outlineColor]);
        if (!pseudo && el instanceof SVGElement && !(el instanceof SVGSVGElement)) {
          if (el.tagName === "stop") values.push(["stop", cs.getPropertyValue("stop-color")]);
          else if (el.tagName !== "g") {
            if (cs.fill !== "none") values.push(["fill", cs.fill]);
            if (cs.stroke !== "none" && parseFloat(cs.strokeWidth) > 0) values.push(["stroke", cs.stroke]);
          }
        }
        for (const [prop, value] of values)
          if (parse(value).some(otherHue)) hue.add(`${prop}${pseudo ?? ""} ${value.slice(0, 90)} :: ${name(el)}`);
        // Corners, where something is painted to show them.
        const painted =
          parse(cs.backgroundColor).some((c) => c !== null && c[3] > 0.02) ||
          cs.backgroundImage !== "none" ||
          cs.boxShadow !== "none" ||
          bordered.length > 0 ||
          outlined;
        const radius = [
          cs.borderTopLeftRadius,
          cs.borderTopRightRadius,
          cs.borderBottomLeftRadius,
          cs.borderBottomRightRadius,
        ].find((r) => parseFloat(r) > 0);
        if (painted && radius && !el.matches(ROUND)) round.add(`${radius}${pseudo ?? ""} :: ${name(el)}`);
      }
      // The app's own words; what is typed into a field is shown as typed,
      // and a unit that must keep its case says so (`data-verbatim`).
      const worded = el instanceof HTMLSelectElement ? el.selectedOptions[0]?.text ?? "" : text;
      if (/\p{L}/u.test(worded) && !el.closest("[data-verbatim], textarea, input, option, title, desc")) {
        if (getComputedStyle(el).textTransform !== "uppercase" && worded !== worded.toUpperCase())
          caps.add(`"${worded.slice(0, 30)}" :: ${name(el)}`);
      }
    }
    return { hue: [...hue], round: [...round], caps: [...caps] };
  });
}
