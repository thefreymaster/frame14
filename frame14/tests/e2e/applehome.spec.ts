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

const WHITE = [255, 255, 255, 1];
// gray.900 and gray.50: the words on a lit tile here, and the page's own by night.
const DARK_INK = [24, 24, 27, 1];
const LIGHT_INK = [250, 250, 250, 1];

test.describe("the Apple Home theme", () => {
  test.beforeEach(async ({ request }) => {
    await resetStub(request);
  });

  test("lays the page on a wallpaper, the cards and the nav glass over it with no shade, rounder — and none of it in Gray", async ({ page, isMobile }) => {
    await page.goto("/home");
    const card = page.locator(".home-card .chakra-card__root").first();
    const nav = page.locator(`[data-nav="${isMobile ? "bar" : "rail"}"]`);
    const wallpaper = page.locator("[data-wallpaper]");
    const headerButton = page.locator("[data-header-buttons] button").last();

    // Gray: a card of its own colour casting a shade, and no wallpaper.
    await wear(page, "gray");
    await expect(card).toBeVisible();
    await expect(wallpaper).toHaveCount(0);
    expect(near((await drawn(card)).face, [28, 28, 30, 1])).toBe(true);
    expect((await drawn(card)).shadow).not.toBe("none");
    expect((await drawn(card)).corner).toBeCloseTo(0.75 * (await rem(page)), 1);

    await wear(page, "apple");
    // The wallpaper: fixed under everything, the whole screen, its glows
    // over its wash.
    await expect(wallpaper).toHaveCount(1);
    const wall = await wallpaper.evaluate((el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { position: cs.position, z: cs.zIndex, image: cs.backgroundImage, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight };
    });
    expect(wall).toMatchObject({ position: "fixed", z: "-1" });
    expect(wall.w).toBe(wall.vw);
    expect(wall.h).toBe(wall.vh);
    expect(wall.image.match(/radial-gradient\(/g)).toHaveLength(3);
    expect(wall.image).toContain("linear-gradient(");

    // A card: glass — the wallpaper through it —, no shade, a hairline of
    // light for an edge, and a corner well rounder than Gray's.
    const glass = await drawn(card);
    expect(near(glass.face, [28, 28, 30, 0.65]), glass.face).toBe(true);
    expect(glass.shadow).toBe("none");
    expect(near(glass.edgeColour, [255, 255, 255, 0.1]), glass.edgeColour).toBe(true);
    expect(glass.corner).toBeCloseTo(1.75 * (await rem(page)), 1);
    // The nav the same glass, frosted, and no shade.
    const bar = await drawn(nav);
    expect(bar.shadow).toBe("none");
    expect(parse(bar.face)[3]).toBeLessThan(0.65);
    // The header's buttons are iOS's translucent fill.
    expect(near((await drawn(headerButton)).face, [118, 118, 128, 0.24]), (await drawn(headerButton)).face).toBe(true);

    // A menu over the page hides it: nearly opaque.
    await page.locator("[data-header-status] button").last().click();
    const menu = page.locator('[data-scope="popover"][data-part="content"]');
    await expect(menu).toBeVisible();
    expect(near((await drawn(menu)).face, [44, 44, 46, 0.96]), (await drawn(menu)).face).toBe(true);
    await page.keyboard.press("Escape");

    // By day: the day's wallpaper, and white glass.
    const night = wall.image;
    await wear(page, "apple", "bright");
    await expect(wallpaper).toHaveCount(1);
    expect(await wallpaper.evaluate((el) => getComputedStyle(el).backgroundImage)).not.toBe(night);
    expect(near((await drawn(card)).face, [255, 255, 255, 0.45]), (await drawn(card)).face).toBe(true);
    expect((await drawn(card)).shadow).toBe("none");
  });

  test("draws a light that is on as a white tile with dark words, and one that is off as glass with no outline", async ({ page }) => {
    await page.goto("/lights");
    const on = page.locator('[data-light-entry][aria-pressed="true"]').first();
    const off = lightTile(page, "Floor Lamp");
    const name = (tile: Locator) => tile.locator("p").first();

    // Gray: the lit tile's words are the page's own.
    await wear(page, "gray");
    await expect(on).toBeVisible();
    expect(near((await drawn(name(on))).ink, LIGHT_INK)).toBe(true);
    expect((await drawn(off)).edge).toBe("1px");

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
    expect(glass.corner).toBeCloseTo(0.75 * (await rem(page)), 1);
  });

  test("draws a thermostat that is on as a white tile inside its ring, its words dark", async ({ page }) => {
    await page.goto("/climate");
    const heating = page.getByRole("button", { name: /^1st Floor: / });
    const off = page.getByRole("button", { name: /^2nd Floor: 68°, Off/ });

    await wear(page, "gray");
    await expect(heating).toBeVisible();
    expect(near((await drawn(heating)).ink, LIGHT_INK)).toBe(true);

    await wear(page, "apple");
    await expect(heating).toBeVisible();
    // The ring fades in with the face: wait for the white.
    await expect.poll(async () => near((await drawn(heating)).face, WHITE)).toBe(true);
    await expect.poll(async () => near((await drawn(heating)).ink, DARK_INK)).toBe(true);
    expect((await drawn(heating)).shadow).toContain("inset");
    const glass = await drawn(off);
    expect(near(glass.face, [255, 255, 255, 0.08]), glass.face).toBe(true);
    expect(glass.edge).toBe("0px");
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
    expect(near((await drawn(foot)).face, [28, 28, 30, 1])).toBe(true);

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
