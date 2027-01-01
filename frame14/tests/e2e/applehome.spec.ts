import { expect, test, type Locator, type Page } from "@playwright/test";
import {
  appUp,
  cornersRounderThanConcentric,
  lightTile,
  PAGES,
  resetStub,
  settled,
  squareInsideRings,
  sweepTimeout,
} from "./helpers";

// Apple Home (0.188.0, the user: "create a new theme that looks like the
// Apple home app"): the page a wallpaper, the cards and the navs glass over
// it with no shade cast, the tiles glass too and a tile that is on white
// with dark words, iOS's translucent fills for the buttons and wells, and
// rounder corners — still concentric. Worn here as a remote's own colours,
// so nothing is sent to the server and every other spec keeps its Gray.

type Mode = "dark" | "bright";

/** This browser as a remote wearing its own colours and mode. */
async function wear(page: Page, palette: "gray" | "apple", mode: Mode = "dark") {
  await page.evaluate(
    ([palette, mode]) => {
      localStorage.setItem("device-mode", "controller");
      localStorage.setItem("local-theme-palette", palette);
      localStorage.setItem("local-theme-mode", mode);
    },
    [palette, mode],
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-palette", palette);
  await expect(page.locator("html")).toHaveAttribute("data-theme-mode", mode);
  // Home loaded again opens on the screen it was left on: what is read is
  // the app's own page.
  await appUp(page);
}

/** A colour as Chromium computes it, as [r, g, b, alpha] (0–255, 0–1). */
function parse(colour: string): number[] {
  const srgb = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/.exec(colour);
  if (srgb) return [...srgb.slice(1, 4).map((c) => Number(c) * 255), srgb[4] == null ? 1 : Number(srgb[4])];
  const rgb = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(colour);
  if (!rgb) throw new Error(`not a colour: ${colour}`);
  return [...rgb.slice(1, 4).map(Number), rgb[4] == null ? 1 : Number(rgb[4])];
}

/** Within a hundredth of the alpha, and a step of each channel. */
const near = (colour: string, want: number[]) => {
  const got = parse(colour);
  return got.every((v, i) => Math.abs(v - want[i]) <= (i === 3 ? 0.01 : 1));
};

const drawn = (el: Locator) =>
  el.evaluate((node) => {
    const cs = getComputedStyle(node);
    return {
      face: cs.backgroundColor,
      ink: cs.color,
      shadow: cs.boxShadow,
      edge: cs.borderTopWidth,
      edgeColour: cs.borderTopColor,
      corner: parseFloat(cs.borderTopLeftRadius),
    };
  });

const rem = (page: Page) => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));

/** The theme's `sm` corner, in px. */
const smOf = (page: Page) =>
  page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    return parseFloat(root.getPropertyValue("--chakra-radii-sm")) * parseFloat(root.fontSize);
  });

/**
 * How wide a tile's ring is as drawn: its border, and the widest inset
 * shadow with no offset or blur in a colour that shows.
 */
function ringWidth(look: { shadow: string; edge: string }): number {
  let widest = 0;
  for (const layer of look.shadow.split(/,(?![^(]*\))/)) {
    if (!layer.includes("inset")) continue;
    const colour = /^(rgba?\([^)]*\)|color\([^)]*\))/.exec(layer.trim())?.[1] ?? "";
    if (colour && parse(colour)[3] === 0) continue;
    const [x, y, blur, spread] = (layer.match(/-?[\d.]+px/g) ?? []).map(parseFloat);
    if (!x && !y && !blur) widest = Math.max(widest, spread ?? 0);
  }
  return parseFloat(look.edge) + widest;
}

/** A tile's corner, and the one concentric with the card it lies in: the card's less the gap at its nearer side, never under `sm`. */
const cornerInCard = (tile: Locator, sm: number) =>
  tile.evaluate((node, sm) => {
    // The tile is a Card too: its card is the next one out.
    const card = node.parentElement!.closest(".chakra-card__root")!;
    const t = node.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    const gap = Math.min(t.left - c.left, c.right - t.right);
    const outer = parseFloat(getComputedStyle(card).borderTopLeftRadius);
    return {
      corner: parseFloat(getComputedStyle(node).borderTopLeftRadius),
      concentric: Math.max(sm, outer - gap),
    };
  }, sm);

/** What a box blurs behind it (its backdrop-filter): "none" where nothing. */
const frost = (el: Locator) => el.evaluate((node) => getComputedStyle(node).backdropFilter);

/** A box-shadow's layers, each as its colour, whether it is inset, and its lengths in px. */
const shadowLayers = (shadow: string) =>
  shadow === "none"
    ? []
    : shadow.split(/,(?![^(]*\))/).map((layer) => ({
        colour: parse(/(rgba?\([^)]*\)|color\([^)]*\))/.exec(layer)?.[1] ?? "rgba(0, 0, 0, 0)"),
        inset: layer.includes("inset"),
        lengths: (layer.replace(/(rgba?|color)\([^)]*\)/, "").match(/-?[\d.]+px/g) ?? []).map(parseFloat),
      }));

/**
 * How a menu opens: armed before the tap that opens it (an animation over
 * can't be read back), it pauses the menu's animations on the first frame
 * they run and reads what they change — every property of every keyframe,
 * and the first keyframe's values — and where they grow from, as the box's
 * own size and its transform-origin (read once the positioner has placed
 * it).
 */
const watchOpening = (page: Page, selector: string) =>
  page.evaluate(
    (selector) =>
      new Promise<{ properties: string[]; from: Record<string, string>; origin: string; size: string }>((resolve) => {
        const look = () => {
          const menu = document.querySelector<HTMLElement>(selector);
          const running = menu?.getAnimations() ?? [];
          if (!menu || !running.length) return requestAnimationFrame(look);
          for (const a of running) a.pause();
          const frames = running.flatMap((a) => (a.effect as KeyframeEffect).getKeyframes());
          const properties = [
            ...new Set(frames.flatMap((f) => Object.keys(f).filter((k) => !["offset", "computedOffset", "easing", "composite"].includes(k)))),
          ].sort();
          const from = Object.assign({}, ...running.map((a) => (a.effect as KeyframeEffect).getKeyframes()[0]));
          setTimeout(() => {
            resolve({
              properties,
              from,
              origin: getComputedStyle(menu).transformOrigin,
              // Its own size, untransformed: what "right bottom" names.
              size: `${menu.offsetWidth}px ${menu.offsetHeight}px`,
            });
            for (const a of running) a.play();
          }, 300);
        };
        look();
      }),
    selector,
  );

/** A colour token as the page resolves it, as [r, g, b, alpha]. */
const tokenColour = (page: Page, token: string) =>
  page.evaluate((token) => {
    const probe = document.createElement("i");
    probe.style.color = `var(--chakra-colors-${token})`;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, token).then(parse);

// What floats over the page by night (`bg.float`): a thicker glass than a
// card's (0.189.1).
const FLOAT_NIGHT = [37, 37, 40, 0.85];
// A menu by night (`bg.menu`, 0.189.2): the Home app's grey glass, lighter
// than a sheet's.
const MENU_NIGHT = [58, 58, 60, 0.85];
// iOS's translucent fill by night (`bg.muted`, a pill under the nav's
// chosen entry).
const FILL_NIGHT = [118, 118, 128, 0.24];
const WHITE = [255, 255, 255, 1];
// gray.900 and gray.50: the words on a lit tile here, and the page's own by night.
const DARK_INK = [24, 24, 27, 1];
const LIGHT_INK = [250, 250, 250, 1];
// Gray's own gray.50, the words on its page by night (the Claude app's).
const GRAY_INK = [248, 248, 246, 1];

test.describe("the Apple Home theme", () => {
  test.beforeEach(async ({ request }) => {
    await resetStub(request);
  });

  test("lays the page on a wallpaper, the cards and the nav glass over it with no shade, rounder — and none of it in Gray", async ({ page, isMobile }) => {
    await page.goto("/home");
    const card = page.locator(".home-card .chakra-card__root").first();
    const nav = page.locator(`[data-nav="${isMobile ? "bar" : "rail"}"]`);
    const wallpaper = page.locator("[data-wallpaper]");
    const headerButtons = page.locator("[data-header-buttons]");
    const headerButton = headerButtons.locator("button").last();

    // Gray: a card of its own colour casting a shade, and no wallpaper; the
    // header's buttons each a face of its own, in no capsule.
    await wear(page, "gray");
    await expect(card).toBeVisible();
    await expect(wallpaper).toHaveCount(0);
    expect((await drawn(headerButtons)).face).toBe("rgba(0, 0, 0, 0)");
    expect(near((await drawn(headerButton)).face, [55, 55, 52, 1]), (await drawn(headerButton)).face).toBe(true);
    expect(near((await drawn(card)).face, [44, 44, 42, 1])).toBe(true);
    expect((await drawn(card)).shadow).not.toBe("none");
    expect((await drawn(card)).corner).toBeCloseTo(0.75 * (await rem(page)), 1);
    // A menu: the cards' own colour, opaque, and unfrosted.
    const menu = page.locator('[data-scope="popover"][data-part="content"]');
    await page.locator("[data-header-status] button").last().click();
    await expect(menu).toBeVisible();
    expect(near((await drawn(menu)).face, [44, 44, 42, 1]), (await drawn(menu)).face).toBe(true);
    expect(await frost(menu)).toBe("none");
    await page.keyboard.press("Escape");

    await wear(page, "apple");
    // The wallpaper: fixed under everything, the whole screen, its glows
    // over its wash — blue at the top to teal at the foot.
    await expect(wallpaper).toHaveCount(1);
    const wall = await wallpaper.evaluate((el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { position: cs.position, z: cs.zIndex, image: cs.backgroundImage, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight };
    });
    expect(wall).toMatchObject({ position: "fixed", z: "-1" });
    expect(wall.w).toBe(wall.vw);
    expect(wall.h).toBe(wall.vh);
    // Two glows, blue and teal (0.188.2; three warm ones before).
    expect(wall.image.match(/radial-gradient\(/g)).toHaveLength(2);
    expect(wall.image).toContain("linear-gradient(");

    // A card: glass — the wallpaper through it —, no shade, a hairline of
    // light for an edge, and a corner well rounder than Gray's.
    const glass = await drawn(card);
    expect(near(glass.face, [28, 28, 30, 0.65]), glass.face).toBe(true);
    expect(glass.shadow).toBe("none");
    expect(near(glass.edgeColour, [255, 255, 255, 0.1]), glass.edgeColour).toBe(true);
    expect(glass.corner).toBeCloseTo(2 * (await rem(page)), 1);
    // The nav the same glass, frosted, and no shade.
    const bar = await drawn(nav);
    expect(bar.shadow).toBe("none");
    expect(parse(bar.face)[3]).toBeLessThan(0.65);
    // The header's buttons are one glass capsule, as the Home app's cluster
    // at its top right, each button clear inside it.
    const cluster = await drawn(headerButtons);
    expect(near(cluster.face, [28, 28, 30, 0.65]), cluster.face).toBe(true);
    expect(cluster.corner).toBeGreaterThanOrEqual((await headerButtons.evaluate((el) => el.getBoundingClientRect().height)) / 2 - 0.5);
    expect((await drawn(headerButton)).face).toBe("rgba(0, 0, 0, 0)");

    // A menu over the page hides it by being a thicker glass than a card's,
    // frosted (0.189.1, the user: "Apple home theme should influence the
    // thermostat and menu components"): what is under it a blur of colour,
    // not words — it was nearly opaque and unfrosted, the page's words
    // faint through it.
    await page.locator("[data-header-status] button").last().click();
    await expect(menu).toBeVisible();
    expect(near((await drawn(menu)).face, MENU_NIGHT), (await drawn(menu)).face).toBe(true);
    expect(await frost(menu)).toContain("blur(24px)");
    await page.keyboard.press("Escape");

    // By day: the day's wallpaper, and white glass.
    const night = wall.image;
    await wear(page, "apple", "bright");
    await expect(wallpaper).toHaveCount(1);
    expect(await wallpaper.evaluate((el) => getComputedStyle(el).backgroundImage)).not.toBe(night);
    expect(near((await drawn(card)).face, [255, 255, 255, 0.45]), (await drawn(card)).face).toBe(true);
    expect((await drawn(card)).shadow).toBe("none");
  });

  test("draws a light that is on as a white tile with dark words, and one that is off as glass with no outline, each icon in a round well", async ({ page }) => {
    await page.goto("/lights");
    const on = page.locator('[data-light-entry][aria-pressed="true"]').first();
    const off = lightTile(page, "Floor Lamp");
    const name = (tile: Locator) => tile.locator("p").first();
    const icon = (tile: Locator) => tile.locator("[data-tile-icon]");
    const size = (el: Locator) => el.evaluate((node) => node.getBoundingClientRect().width);

    // Gray: the lit tile's words are the page's own, and its bulb stands
    // alone, in no well (0.139: "it makes it feel like it itself is a button").
    await wear(page, "gray");
    await expect(on).toBeVisible();
    expect(near((await drawn(name(on))).ink, GRAY_INK)).toBe(true);
    expect((await drawn(off)).edge).toBe("1px");
    expect((await drawn(icon(off))).face).toBe("rgba(0, 0, 0, 0)");
    expect((await drawn(icon(on))).face).toBe("rgba(0, 0, 0, 0)");
    expect(await size(icon(off))).toBeCloseTo(1.75 * (await rem(page)), 0);

    await wear(page, "apple");
    await expect(on).toBeVisible();
    // White, the light's colour a twelfth of it at most.
    const lit = parse((await drawn(on)).face);
    for (const channel of lit.slice(0, 3)) expect(channel, (await drawn(on)).face).toBeGreaterThan(215);
    expect(lit[3]).toBe(1);
    // Its words dark: the name and its brightness.
    expect(near((await drawn(name(on))).ink, DARK_INK), (await drawn(name(on))).ink).toBe(true);
    expect(near((await drawn(on.locator("p").last())).ink, DARK_INK)).toBe(true);
    // Off: a lighter glass on the card's, no outline, the page's own words.
    const glass = await drawn(off);
    expect(near(glass.face, [255, 255, 255, 0.08]), glass.face).toBe(true);
    expect(glass.edge).toBe("0px");
    expect(near((await drawn(name(off))).ink, LIGHT_INK)).toBe(true);
    // Concentric with its card: Apple Home's `sm`.
    expect(glass.corner).toBeCloseTo(1 * (await rem(page)), 1);
    // Its names bolder, as the Home app's.
    expect(await name(off).evaluate((el) => getComputedStyle(el).fontWeight)).toBe("600");
    // Each icon in a round well, as the Home app's: off, the bulb yellow in
    // a well darker than the tile; on, the bulb white in a well of the
    // light's own colour.
    const wellOff = await drawn(icon(off));
    expect(await size(icon(off))).toBeCloseTo(2.5 * (await rem(page)), 0);
    expect(wellOff.corner).toBeGreaterThanOrEqual((await size(icon(off))) / 2);
    expect(near(wellOff.face, [0, 0, 0, 0.28]), wellOff.face).toBe(true);
    expect(near(wellOff.ink, [250, 204, 21, 1]), wellOff.ink).toBe(true);
    await expect.poll(async () => near((await drawn(icon(on))).ink, WHITE)).toBe(true);
    const wellOn = parse((await drawn(icon(on))).face);
    expect(wellOn[3]).toBe(1);
    // The light's colour, not white: a hue of its own.
    expect(Math.max(...wellOn.slice(0, 3)) - Math.min(...wellOn.slice(0, 3))).toBeGreaterThan(40);
  });

  test("draws a scene's tile as a capsule, its glyph white", async ({ page }) => {
    await page.goto("/lights");
    const scene = page.locator("[data-scene-entry]").first();
    const shape = () =>
      scene.evaluate((el) => ({ corner: parseFloat(getComputedStyle(el).borderTopLeftRadius), height: el.getBoundingClientRect().height }));

    await wear(page, "gray");
    await expect(scene).toBeVisible();
    expect((await shape()).corner).toBeCloseTo(0.5 * (await rem(page)), 1);

    await wear(page, "apple");
    await expect(scene).toBeVisible();
    const { corner, height } = await shape();
    expect(corner).toBeGreaterThanOrEqual(height / 2);
    // Its glyph the words' own white, where Gray's is grey.
    const glyph = scene.locator(":scope > div > div").first();
    expect(near((await drawn(glyph)).ink, LIGHT_INK), (await drawn(glyph)).ink).toBe(true);
  });

  test("marks the page on screen in the navigation with the Home app's orange on a pill, the others white", async ({ page, isMobile }) => {
    await page.goto("/lights");
    const nav = page.locator(`[data-nav="${isMobile ? "bar" : "rail"}"]`);
    const selected = nav.locator('[role="tab"][aria-selected="true"]');
    const other = nav.locator('[role="tab"][aria-selected="false"]').first();

    // Gray: no fill, the page's words against the others' muted grey.
    await wear(page, "gray");
    await expect(selected).toHaveCount(1);
    expect((await drawn(selected)).face).toBe("rgba(0, 0, 0, 0)");
    expect(near((await drawn(selected)).ink, GRAY_INK)).toBe(true);
    expect(near((await drawn(other)).ink, [166, 165, 155, 1]), (await drawn(other)).ink).toBe(true);

    await wear(page, "apple");
    await expect(selected).toHaveCount(1);
    expect(near((await drawn(selected)).ink, [255, 159, 10, 1]), (await drawn(selected)).ink).toBe(true);
    expect(near((await drawn(selected)).face, [118, 118, 128, 0.24]), (await drawn(selected)).face).toBe(true);
    expect(near((await drawn(other)).ink, LIGHT_INK), (await drawn(other)).ink).toBe(true);
    // By day the orange deepens, to read on its pill.
    await wear(page, "apple", "bright");
    expect(near((await drawn(selected)).ink, [173, 92, 0, 1]), (await drawn(selected)).ink).toBe(true);
  });

  // 0.189.1, the user, of the bar's More menu in Apple Home: "Apple home
  // theme should influence the thermostat and menu components" — it was a
  // grey slab, its rows grey, the bar's own entries white and orange.
  test("draws the More menu as frosted glass, its rows as the bar's entries — the page on screen orange on a pill, the others white", async ({ page, isMobile }) => {
    test.skip(!isMobile, "More is a phone's bar's; a desktop has the rail");
    await page.goto("/control");
    // A nav longer than the bar holds, so Settings is under More.
    await page.evaluate(() =>
      localStorage.setItem(
        "nav-layout:controller",
        JSON.stringify(["/home", "/lights", "/printer", "/cameras", "/climate", "/vacuum", "/weather", "/control"].map((path) => ({ path, shown: true }))),
      ),
    );
    const more = page.locator('[data-nav="bar"]').getByRole("button", { name: "More" });
    const menu = page.locator('[data-scope="menu"][data-part="content"]');
    const chosen = menu.locator('[data-part="item"][data-selected]');
    const other = menu.locator('[data-part="item"]:not([data-selected])').first();

    // Gray: the cards' colour, opaque and unfrosted; the page on screen in
    // the page's words with no fill, the others muted.
    await wear(page, "gray");
    await more.click();
    await expect(chosen).toHaveText("Settings");
    expect(near((await drawn(menu)).face, [44, 44, 42, 1]), (await drawn(menu)).face).toBe(true);
    expect(await frost(menu)).toBe("none");
    expect((await drawn(chosen)).face).toBe("rgba(0, 0, 0, 0)");
    expect(near((await drawn(chosen)).ink, GRAY_INK)).toBe(true);
    expect(near((await drawn(other)).ink, [166, 165, 155, 1]), (await drawn(other)).ink).toBe(true);
    expect(await other.evaluate((node) => getComputedStyle(node).fontWeight)).toBe("500");
    // No rule before Settings: the Home app's sections are Apple Home's.
    await expect(menu.locator("[data-menu-rule]")).toBeHidden();
    await page.keyboard.press("Escape");

    await wear(page, "apple");
    await more.click();
    await expect(chosen).toHaveText("Settings");
    expect(near((await drawn(menu)).face, MENU_NIGHT), (await drawn(menu)).face).toBe(true);
    expect(await frost(menu)).toContain("blur(24px)");
    expect(near((await drawn(chosen)).ink, [255, 159, 10, 1]), (await drawn(chosen)).ink).toBe(true);
    expect(near((await drawn(chosen)).face, FILL_NIGHT), (await drawn(chosen)).face).toBe(true);
    expect(near((await drawn(other)).ink, LIGHT_INK), (await drawn(other)).ink).toBe(true);
    // iOS 26's rows (0.189.2): its words at the regular weight.
    expect(await other.evaluate((node) => getComputedStyle(node).fontWeight)).toBe("400");
  });

  // 0.189.2, the user, of the More menu in Apple Home: "Menus need to be
  // Apple home ified", then a screenshot of the Home app's own menu: "Only in
  // the Apple home theme". A menu is the Home app's: a grey glass lighter
  // than a sheet's by night, a line of light inside its top edge and a soft
  // shade cast wide (Chakra's `lg` was a dark halo close round it), grown out
  // of its button on a spring — scale and opacity alone —, its words
  // 1.8125rem in from its edge (the Home app's 29pt) and the lines between its
  // sections 1.5rem in (24pt), a row 2.25rem (36pt) and the More menu 15.5rem
  // wide at least (250pt). The header menus' title, facts and Reload are
  // sections, the facts an iOS list — the label in the page's words, the
  // value in the menu's muted ones at the row's far end — and Reload a row of
  // the menu. None of it in Gray.
  test("draws a menu as the Home app's — its grey glass, a rim of light, grown out of its button, its sections, rows and margins — and none of it in Gray", async ({ page, isMobile }) => {
    await page.goto("/home");
    const MENU = '[data-scope="popover"][data-part="content"]';
    const menu = page.locator(MENU);
    const rows = menu.locator(".chakra-data-list__item");
    const reload = menu.locator("[data-menu-action]");
    const connection = page.locator("[data-header-status] button").last();
    const opening = (selector: string) => watchOpening(page, selector);
    const em = await rem(page);
    const rowLook = (i: number) =>
      rows.nth(i).evaluate((row) => {
        const label = row.querySelector<HTMLElement>(".chakra-data-list__itemLabel")!;
        const value = row.querySelector<HTMLElement>(".chakra-data-list__itemValue")!;
        const words = document.createRange();
        words.selectNodeContents(value);
        const r = row.getBoundingClientRect();
        return {
          size: parseFloat(getComputedStyle(row).fontSize),
          label: getComputedStyle(label).color,
          value: getComputedStyle(value).color,
          // How far the value's words end from the row's far end.
          gap: r.right - words.getBoundingClientRect().right,
        };
      });
    // A menu's sections: each rule it shows — how far in from the menu's
    // edge, its colour and thickness, and the words after it — and how far in
    // the first of `words` begins.
    const sections = (selector: string, words: string) =>
      page.evaluate(
        ([selector, words]) => {
          const menu = document.querySelector(selector)!;
          const edge = menu.getBoundingClientRect().left;
          const rules = [...menu.querySelectorAll<HTMLElement>("[data-menu-rule]")]
            .filter((rule) => getComputedStyle(rule).display !== "none")
            .map((rule) => ({
              inset: rule.getBoundingClientRect().left - edge,
              colour: getComputedStyle(rule).backgroundColor,
              height: rule.getBoundingClientRect().height,
              before: rule.nextElementSibling?.textContent ?? "",
            }));
          const range = document.createRange();
          range.selectNodeContents(menu.querySelector(words)!);
          return { rules, words: range.getBoundingClientRect().left - edge, width: menu.getBoundingClientRect().width };
        },
        [selector, words] as const,
      );
    const within = (got: number, want: number) => Math.abs(got - want) < 1;

    // Gray: Chakra's own — `lg` with no rim, no rules, its rows small and
    // side by side, Reload a button.
    await wear(page, "gray");
    let opened = opening(MENU);
    await connection.click();
    await expect(menu).toBeVisible();
    await opened;
    expect(shadowLayers((await drawn(menu)).shadow).some((l) => l.inset && l.lengths[1] > 0)).toBe(false);
    expect((await sections(MENU, ".chakra-data-list__itemLabel")).rules).toEqual([]);
    expect((await rowLook(0)).size).toBeCloseTo(0.75 * em, 1);
    expect((await rowLook(0)).gap).toBeGreaterThan(8);
    expect(await reload.evaluate((node) => getComputedStyle(node).justifyContent)).toBe("center");
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);

    await wear(page, "apple");
    opened = opening(MENU);
    await connection.click();
    await expect(menu).toBeVisible();
    // Grown out of its icon: scale and opacity alone, from 60% and clear.
    const grew = await opened;
    expect(grew.properties).toEqual(["opacity", "scale"]);
    expect(grew.from).toMatchObject({ opacity: "0", scale: "0.6" });
    await expect.poll(() => menu.evaluate((node) => node.getAnimations().length)).toBe(0);
    // Its rim, a line of light inside its top edge, and a shade cast wide.
    const layers = shadowLayers((await drawn(menu)).shadow);
    const rim = layers.find((l) => l.inset);
    const cast = layers.find((l) => !l.inset);
    expect(rim, (await drawn(menu)).shadow).toBeDefined();
    expect(rim!.lengths.slice(0, 2)).toEqual([0, expect.closeTo(0.0625 * em, 1)]);
    expect(rim!.colour.slice(0, 3)).toEqual([255, 255, 255]);
    expect(cast!.lengths[2]).toBeCloseTo(2.5 * em, 0);
    // The Home app's grey glass, lighter than a sheet's, frosted.
    expect(near((await drawn(menu)).face, MENU_NIGHT), (await drawn(menu)).face).toBe(true);
    expect(await frost(menu)).toContain("blur(24px)");
    // Its sections: the title, the facts, Reload — a faint white rule
    // between, a little less far in than the words.
    const parts = await sections(MENU, ".chakra-data-list__itemLabel");
    expect(parts.rules).toHaveLength(2);
    for (const rule of parts.rules) {
      expect(within(rule.inset, 1.5 * em), `${rule.inset}`).toBe(true);
      expect(near(rule.colour, [255, 255, 255, 0.12]), rule.colour).toBe(true);
      expect(rule.height).toBe(1);
    }
    expect(parts.rules[1].before).toContain("Reload");
    expect(within(parts.words, 1.8125 * em), `${parts.words}`).toBe(true);
    // The facts an iOS list, its values in the menu's muted words.
    const first = await rowLook(0);
    const second = await rowLook(1);
    expect(first.size).toBeCloseTo(0.875 * em, 1);
    expect(near(first.label, LIGHT_INK), first.label).toBe(true);
    expect(near(first.value, [212, 212, 216, 1]), first.value).toBe(true);
    expect(second.gap).toBeLessThan(1);
    // Reload a row: no face, its icon where the words begin, a row's height.
    const action = await reload.evaluate((node) => {
      const cs = getComputedStyle(node);
      const range = document.createRange();
      range.selectNodeContents(node);
      return {
        justify: cs.justifyContent,
        weight: cs.fontWeight,
        height: node.getBoundingClientRect().height,
        words: range.getBoundingClientRect().left - node.closest("[data-part=content]")!.getBoundingClientRect().left,
      };
    });
    // Laid from its start: `flex-start`, which Chromium 161 (Playwright
    // 1.66) computes as the Box Alignment spec's `flow-start`.
    expect(["flex-start", "flow-start"]).toContain(action.justify);
    expect(action.weight).toBe("400");
    expect((await drawn(reload)).face).toBe("rgba(0, 0, 0, 0)");
    expect(within(action.height, 2.25 * em), `${action.height}`).toBe(true);
    expect(within(action.words, 1.8125 * em), `${action.words}`).toBe(true);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);

    // The More menu: grown out of More, at the bar's trailing end — not out of
    // the bar's middle, which is what it hangs from —, the Home app's width,
    // rows and margins, and Settings, which ends it, a section of its own.
    if (isMobile) {
      await page.evaluate(() =>
        localStorage.setItem(
          "nav-layout:controller",
          JSON.stringify(["/home", "/lights", "/printer", "/cameras", "/climate", "/vacuum", "/weather", "/control"].map((path) => ({ path, shown: true }))),
        ),
      );
      await page.reload();
      await appUp(page);
      const MORE = '[data-scope="menu"][data-part="content"]';
      opened = opening(MORE);
      await page.locator('[data-nav="bar"]').getByRole("button", { name: "More" }).click();
      const more = await opened;
      expect(more.properties).toEqual(["opacity", "scale"]);
      const [ox, oy] = more.origin.split(" ").map(parseFloat);
      const [w, h] = more.size.split(" ").map(parseFloat);
      expect(Math.abs(ox - w), `${more.origin} of ${more.size}`).toBeLessThan(1.5);
      expect(Math.abs(oy - h), `${more.origin} of ${more.size}`).toBeLessThan(1.5);
      await expect.poll(() => page.locator(MORE).evaluate((node) => node.getAnimations().length)).toBe(0);
      const list = await sections(MORE, '[data-part="item"]');
      expect(list.width).toBeGreaterThanOrEqual(15.5 * em - 0.5);
      expect(list.rules).toHaveLength(1);
      expect(list.rules[0].before).toBe("Settings");
      expect(within(list.rules[0].inset, 1.5 * em), `${list.rules[0].inset}`).toBe(true);
      expect(within(list.words, 1.8125 * em), `${list.words}`).toBe(true);
      const row = await page.locator(MORE).locator('[data-part="item"]').first().boundingBox();
      expect(within(row!.height, 2.25 * em), `${row!.height}`).toBe(true);
      await page.keyboard.press("Escape");
    }

    // Under reduced motion it fades, and nothing grows.
    await page.emulateMedia({ reducedMotion: "reduce" });
    opened = opening(MENU);
    await connection.click();
    expect((await opened).properties).toEqual(["opacity"]);
  });

  // 0.189.0, the user, of the rail's selected entry in Apple Home: "the
  // border radius of the active route is wrong, fix it to match the others".
  // It was a capsule — on an entry nearly square, rounder than the rail's own
  // corner round it, and the corners sweep passes over a pill.
  test("rounds the rail's selected entry concentric with the rail, as Gray does", async ({ page, isMobile }) => {
    test.skip(isMobile, "the rail is a desktop's; the phone's bar is a capsule, its entries too");
    await page.goto("/lights");
    const rail = page.locator('[data-nav="rail"]');
    const selected = rail.locator('[role="tab"][aria-selected="true"]');
    // The corner it is drawn with (a radius past half the box is drawn as
    // half), and the one concentric with the rail's: the rail's less the
    // inset between their edges.
    const corners = () =>
      page.evaluate(() => {
        const railEl = document.querySelector('[data-nav="rail"]')!;
        const entry = railEl.querySelector('[role="tab"][aria-selected="true"]')!;
        const radius = (el: Element) => {
          const r = el.getBoundingClientRect();
          return Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius), r.width / 2, r.height / 2);
        };
        const inset = entry.getBoundingClientRect().left - railEl.getBoundingClientRect().left;
        return { entry: radius(entry), concentric: radius(railEl) - inset };
      });
    for (const palette of ["gray", "apple"] as const) {
      await wear(page, palette);
      await expect(selected).toHaveCount(1);
      const { entry, concentric } = await corners();
      expect(Math.abs(entry - concentric), `${palette}: ${entry} for ${concentric}`).toBeLessThanOrEqual(1);
    }
  });

  test("floats the bar as a capsule above an iPhone's home indicator, where it docks flush in Gray", async ({ page, context, isMobile }) => {
    test.skip(!isMobile, "the bar is portrait's; a desktop has the rail");
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 47, bottom: 34, left: 0, right: 0 } });
    await page.goto("/home");
    const bar = page.locator('[data-nav="bar"]');
    const shape = () =>
      bar.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return {
          left: Math.round(r.left),
          right: Math.round(innerWidth - r.right),
          bottom: Math.round(innerHeight - r.bottom),
          corner: parseFloat(getComputedStyle(el).borderBottomLeftRadius),
          height: r.height,
        };
      });

    await wear(page, "gray");
    await expect.poll(async () => (await shape()).left).toBe(0);
    expect(await shape()).toMatchObject({ right: 0, bottom: 0, corner: 0 });

    await wear(page, "apple");
    // A gap in from the sides and the foot, and fully round.
    await expect.poll(async () => (await shape()).left).toBe(16);
    const floating = await shape();
    expect(floating).toMatchObject({ right: 16, bottom: 16 });
    expect(floating.corner).toBeGreaterThanOrEqual(floating.height / 2);
    // The page leaves it its room: the scroll's foot above the bar's top.
    const room = await page.locator("[data-page-room]").evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
    expect(room).toBeCloseTo(floating.bottom + floating.height, 0);
  });

  test("draws a thermostat or fan that is on as a white tile with no ring, its words dark, its corner concentric with its card", async ({ page, isMobile }) => {
    await page.goto("/climate");
    const heating = page.getByRole("button", { name: /^1st Floor: / });
    const off = page.getByRole("button", { name: /^2nd Floor: 68°, Off/ });
    const fan = page.locator('[data-card="fan"] button[aria-label^="Living Room Ceiling Fan: "]');

    await wear(page, "gray");
    await expect(heating).toBeVisible();
    expect(near((await drawn(heating)).ink, GRAY_INK)).toBe(true);
    // Every other palette keeps the ring (0.188.5 took it from Apple Home's
    // alone), on a corner at `sm` and the ring's width rounder.
    await expect.poll(async () => ringWidth(await drawn(heating))).toBeGreaterThan(3);
    const graySm = await smOf(page);
    expect((await drawn(heating)).corner).toBeCloseTo(graySm + 0.25 * (await rem(page)), 0);

    await wear(page, "apple");
    await expect(heating).toBeVisible();
    // The face turns white with a transition: wait for it.
    await expect.poll(async () => near((await drawn(heating)).face, WHITE)).toBe(true);
    await expect.poll(async () => near((await drawn(heating)).ink, DARK_INK)).toBe(true);
    // No ring (0.188.5, the user: "remove the borders for the thermostat and
    // fan cards when in Apple home theme"): the white says it's on.
    await expect.poll(async () => ringWidth(await drawn(heating))).toBe(0);
    const glass = await drawn(off);
    expect(near(glass.face, [255, 255, 255, 0.08]), glass.face).toBe(true);
    expect(glass.edge).toBe("0px");
    // Concentric with the card, as an offset shell is ("like a 3d print"):
    // the card's corner less the gap, never under `sm` — rounder than `sm`
    // on a phone, whose card has less padding; on and off alike.
    const sm = await smOf(page);
    for (const tile of [heating, off]) {
      const { corner, concentric } = await cornerInCard(tile, sm);
      expect(corner, await tile.getAttribute("aria-label") ?? "").toBeCloseTo(concentric, 0);
      if (isMobile) expect(corner).toBeGreaterThan(sm + 2);
    }

    // A fan that's on, the same (Home's Fans card: no fans page).
    await page.goto("/home");
    await appUp(page);
    await expect(fan).toHaveCount(1);
    await expect.poll(async () => near((await drawn(fan)).face, WHITE)).toBe(true);
    await expect.poll(async () => ringWidth(await drawn(fan))).toBe(0);
    const { corner, concentric } = await cornerInCard(fan, sm);
    expect(corner).toBeCloseTo(concentric, 0);
  });

  // 0.189.1, the user, of a thermostat's sheet in Apple Home: "Apple home
  // theme should influence the thermostat" — it was Chakra's black panel,
  // the dial a dark disc, its mode control and fan slider Chakra's own.
  test("draws a thermostat's sheet as glass: its dial a platter with round −/+, its mode on a capsule in the mode's colour, the fan's thumb white — none of it in Gray", async ({ page }) => {
    await page.goto("/climate");
    const tile = page.getByRole("button", { name: /^1st Floor: / });
    const dialog = page.getByRole("dialog");
    const face = dialog.locator("[data-dial-face]");
    const raise = dialog.getByRole("button", { name: "Raise the target temperature" });
    const modes = dialog.getByRole("radiogroup", { name: "Mode" });
    const chosen = modes.locator('[data-part="indicator"]');
    const thumb = dialog.locator('[data-scope="slider"][data-part="thumb"]');
    const shape = (el: Locator) =>
      el.evaluate((node) => ({ corner: parseFloat(getComputedStyle(node).borderTopLeftRadius), height: node.getBoundingClientRect().height }));
    const open = async () => {
      await tile.click();
      await expect(dialog).toBeVisible();
      await settled(page);
    };

    // Gray: Chakra's panel, opaque and unfrosted; the dial's face the
    // page's colour, its buttons at `sm`; the chosen mode a grey, the
    // fan's thumb ringed.
    await wear(page, "gray");
    await open();
    expect(parse((await drawn(dialog)).face)[3]).toBe(1);
    expect(await frost(dialog)).toBe("none");
    expect(near((await drawn(face)).face, [31, 31, 30, 1]), (await drawn(face)).face).toBe(true);
    expect((await shape(raise)).corner).toBeCloseTo(await smOf(page), 0);
    const grey = parse((await drawn(chosen)).face);
    expect(Math.max(...grey.slice(0, 3)) - Math.min(...grey.slice(0, 3))).toBeLessThan(8);
    expect(parseFloat((await drawn(thumb)).edge)).toBeGreaterThan(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    await wear(page, "apple");
    await open();
    if ((await page.locator("html").getAttribute("data-backdrop-blur")) != null) {
      // Where the page behind a modal is blurred (a desktop, an iPhone): the
      // menus' thicker glass, frosted.
      expect(near((await drawn(dialog)).face, FLOAT_NIGHT), (await drawn(dialog)).face).toBe(true);
      expect(await frost(dialog)).toContain("blur(24px)");
    } else {
      // Android's has no blur (the frame's sheets lagged under one): the
      // same glass laid over the page's own colour, opaque.
      expect(near((await drawn(dialog)).face, [18, 27, 34, 1]), (await drawn(dialog)).face).toBe(true);
      expect(await dialog.evaluate((node) => getComputedStyle(node).backgroundImage)).toContain("linear-gradient");
      expect(await frost(dialog)).toBe("none");
    }
    // The dial a platter of iOS's fill, its −/+ round.
    expect(near((await drawn(face)).face, FILL_NIGHT), (await drawn(face)).face).toBe(true);
    const button = await shape(raise);
    expect(button.corner).toBeGreaterThanOrEqual(button.height / 2);
    // The mode on iOS's capsule, Heat chosen in the flame's own orange.
    const track = await shape(modes);
    expect(track.corner).toBeGreaterThanOrEqual(track.height / 2);
    const orange = await tokenColour(page, "orange-solid");
    await expect.poll(async () => near((await drawn(chosen)).face, orange), String(orange)).toBe(true);
    // The fan's thumb a white disc with no ring.
    expect(near((await drawn(thumb)).face, WHITE), (await drawn(thumb)).face).toBe(true);
    expect((await drawn(thumb)).edge).toBe("0px");
    // Off chosen: the control's own chosen segment, iOS's grey by night.
    await modes.getByText("Off", { exact: true }).click();
    await expect.poll(async () => near((await drawn(chosen)).face, [99, 99, 102, 1]), "the knob").toBe(true);
  });

  // The glass a modal wears here (0.189.1) isn't for one that brings its
  // own colour: the voice overlay is surfaceless (0.163.0), its words on the
  // backdrop's wash.
  test("leaves the voice overlay clear, with no glass of its own", async ({ page }) => {
    await page.goto("/home");
    await wear(page, "apple");
    // No microphone here: a tap on the mic opens the overlay on its error.
    await page.getByRole("button", { name: "Talk to Jetson" }).click();
    const overlay = page.locator("[data-voice-overlay]");
    await expect(overlay.getByText("Tap anywhere to close")).toBeVisible();
    expect((await drawn(overlay)).face).toBe("rgba(0, 0, 0, 0)");
    expect(await frost(overlay)).toBe("none");
    expect(await overlay.evaluate((node) => getComputedStyle(node).backgroundImage)).toBe("none");
  });

  test("ends a card the board cuts short in its foot, with nothing under it showing through the glass", async ({ page, isMobile }) => {
    // The board is fitted to the screen above a phone (0.171.0); the stub's
    // busy day cuts some of it.
    test.skip(isMobile, "a phone's board scrolls: nothing is cut");
    await page.goto("/home");
    const cut = page.locator('.home-card[data-fit-cut=""]').first();
    const foot = cut.locator(".home-card-foot");
    const hidden = cut.locator("[data-fit-row][inert]");

    await wear(page, "gray");
    await expect(foot).toBeVisible();
    // Gray: the foot closes the card in its colour, over what is hidden.
    expect(near((await drawn(foot)).face, [44, 44, 42, 1])).toBe(true);

    await wear(page, "apple");
    await expect(foot).toBeVisible();
    // Clear here — a second pane of glass would show — and what is under
    // the cut hidden instead.
    expect((await drawn(foot)).face).toBe("rgba(0, 0, 0, 0)");
    expect(await hidden.count()).toBeGreaterThan(0);
    for (const row of await hidden.all()) {
      expect(await row.evaluate((el) => getComputedStyle(el).visibility)).toBe("hidden");
    }
  });

  test("keeps every corner concentric on every page, its rounder ones too", async ({ page }) => {
    test.setTimeout(sweepTimeout(PAGES));
    await page.goto("/home");
    await wear(page, "apple");
    for (const path of PAGES) {
      await page.goto(path);
      await settled(page);
      expect(await cornersRounderThanConcentric(page), path).toEqual([]);
      expect(await squareInsideRings(page), path).toEqual([]);
    }
  });
});
