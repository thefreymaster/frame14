import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { appUp, cornersRounderThanConcentric, resetStub, settled, stub } from "./helpers";

// The song playing (0.195.0): a tag with the song and artist while Apple Music
// plays on the configured HomePod, and nothing otherwise — in Home's weather
// card, at the right end of the moon's line or under it (0.196.1). The stub's player is paused until a test says otherwise. A state's
// attributes are merged by the stub, so each one here names all that decides.

const APPLE = { app_id: "com.apple.Music", source: "AirMusic" };
const HOLD_ON = { ...APPLE, media_title: "Hold On", media_artist: "The California Honeydrops" };
const play = (request: APIRequestContext, attributes: Record<string, unknown>, state = "playing") =>
  stub(request, "/_stub/state", { entity_id: "media_player.dining_room_2", state, attributes });

const chip = (page: Page) => page.locator("[data-now-playing]");
const title = (page: Page) => page.locator("[data-now-playing-title]");
const artist = (page: Page) => page.locator("[data-now-playing-artist]");
const card = (page: Page) => page.locator('[data-card="header"]');

/**
 * How the tag lies in the weather card: by the moon's line, by the content's
 * right edge (the top line's words end there), from one edge of the content to
 * the other, inside the card, and painted
 * down to its bottom edge (a cut card's foot lies over what is under its row).
 * Null until all are on the page.
 */
const lie = (page: Page) =>
  page.evaluate(() => {
    const card = document.querySelector('[data-card="header"]');
    const tag = card?.querySelector("[data-now-playing]");
    const moon = card?.querySelector("[data-moon-line]");
    const top = card?.querySelector('[data-tb="top"]');
    if (!card || !tag || !moon || !top) return null;
    const [c, t, m, w] = [card, tag, moon, top].map((el) => el.getBoundingClientRect());
    const middle = (r: DOMRect) => r.top + r.height / 2;
    const foot = document.elementFromPoint(t.left + t.width / 2, t.bottom - 1.5);
    return {
      whole: tag.contains(foot),
      beside: Math.abs(middle(t) - middle(m)) <= 2 && t.left >= m.right,
      under: t.top >= m.bottom,
      atTheRight: Math.abs(t.right - w.right) <= 2,
      across: Math.abs(t.left - m.left) <= 2 && Math.abs(t.right - w.right) <= 2,
      inside: t.left >= c.left && t.right <= c.right && t.top >= c.top && t.bottom <= c.bottom,
    };
  });

const height = (page: Page) => card(page).evaluate((el) => (el as HTMLElement).offsetHeight);

/** The tag beside the moon, the card the height it was without it. */
async function besideTheMoon(page: Page, request: APIRequestContext) {
  await expect(card(page).locator("[data-moon-line]")).toBeVisible();
  await page.waitForTimeout(500);
  const before = await height(page);
  await play(request, HOLD_ON);
  await expect(title(page)).toHaveText("Hold On");
  await expect.poll(() => lie(page)).toEqual({ beside: true, under: false, atTheRight: true, across: false, inside: true, whole: true });
  expect(await height(page)).toBe(before);
}

/** As fit.spec's board: whether anything scrolls, and which cards run past its foot. */
const fitted = (page: Page) =>
  page.evaluate(() => {
    const grid = document.querySelector(".home-board") as HTMLElement;
    const pad = parseFloat(getComputedStyle(grid).paddingBottom);
    const floor = grid.offsetTop + grid.offsetHeight - pad;
    const around: Element[] = [document.scrollingElement as Element];
    for (let el = grid.parentElement; el; el = el.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(el).overflowY)) around.push(el);
    }
    const cards = [...document.querySelectorAll<HTMLElement>(".home-card")].filter((c) => c.offsetHeight > 0);
    const top = (document.querySelector(".home-grid") as HTMLElement).offsetTop;
    return {
      fits: grid.hasAttribute("data-fits"),
      scrolls: around.some((el) => el.scrollHeight > el.clientHeight + 1),
      over: cards
        .filter((c) => Math.round(grid.offsetTop + top + c.offsetTop + c.offsetHeight - floor) > 0)
        .map((c) => c.dataset.card),
    };
  });

async function home(page: Page) {
  await page.goto("/home");
  await appUp(page);
  await settled(page);
  await expect(page.locator('[data-card="calendar"]')).toBeVisible();
}

test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

test("shows the song and artist in the weather card, changes with them, and goes a while after a pause", async ({ page, request, isMobile }) => {
  test.setTimeout(60_000);
  await home(page);
  await expect(card(page).locator("[data-moon-line]")).toBeVisible();
  const before = await height(page);
  await play(request, HOLD_ON);
  await expect(card(page).locator("[data-now-playing-title]")).toHaveText("Hold On");
  await expect(title(page)).toBeVisible();
  await expect(artist(page)).toHaveText("The California Honeydrops");
  await expect(chip(page)).toHaveCount(1);
  await expect(page.locator('[data-card="music"]')).toHaveCount(0);
  // Beside the moon where there is room; on a phone a line under it, all across.
  await expect
    .poll(() => lie(page))
    .toEqual({ beside: !isMobile, under: isMobile, atTheRight: true, across: isMobile, inside: true, whole: true });
  if (!isMobile) expect(await height(page)).toBe(before);
  expect(await cornersRounderThanConcentric(page)).toEqual([]);

  await play(request, { ...APPLE, media_title: "Brown Eyed Girl", media_artist: "Van Morrison" });
  await expect(title(page)).toHaveText("Brown Eyed Girl");
  await expect(artist(page)).toHaveText("Van Morrison");

  await play(request, {}, "paused");
  await page.waitForTimeout(1000);
  await expect(title(page)).toBeVisible();
  await expect(chip(page)).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(() => height(page)).toBe(before);
});

test("cuts a long song short inside the card", async ({ page, request, isMobile }) => {
  await play(request, {
    ...APPLE,
    media_title: "The Rime of the Ancient Mariner, Remastered with Every Verse and a Reprise of the Whole Thing",
    media_artist: "An Orchestra and Choir With a Great Many Names, Conducted by Somebody Thorough",
  });
  await home(page);
  await expect(title(page)).toBeVisible();
  await expect
    .poll(() => lie(page))
    .toEqual({ beside: !isMobile, under: isMobile, atTheRight: true, across: isMobile, inside: true, whole: true });
  // One line, ended with an ellipsis.
  const words = chip(page).locator("p");
  expect(await words.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
});

test("takes its own line in a laptop's narrow card, whole above the More row", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "a phone's card is the one above");
  // Narrow enough for any font: at 1280 it wraps in this machine's DejaVu and
  // not in the narrower Liberation GitHub's runners have.
  await page.setViewportSize({ width: 1100, height: 800 });
  await play(request, HOLD_ON);
  await home(page);
  await expect(title(page)).toBeVisible();
  await expect.poll(() => lie(page)).toEqual({ beside: false, under: true, atTheRight: true, across: false, inside: true, whole: true });
});

test.describe("on the wall's frame", () => {
  test.use({
    userAgent:
      "Mozilla/5.0 (Linux; Android 13; NXTPAPER 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
    viewport: { width: 1600, height: 2400 },
  });

  test("has the song beside the moon, the card no taller for it", async ({ page, request }) => {
    test.skip(test.info().project.name !== "desktop", "one run is enough; the phone project is the phone");
    await page.addInitScript(() => localStorage.setItem("device-mode", "frame"));
    await home(page);
    await besideTheMoon(page, request);
  });
});

test("shows nothing for a TV show's sound", async ({ page, request }) => {
  await play(request, { app_id: "com.apple.tvairplayd", source: "Plex", media_title: "The Whale", media_artist: null });
  await home(page);
  // The state has arrived: the server sends it as the page subscribes.
  await page.waitForTimeout(1000);
  await expect(chip(page)).toHaveCount(0);
  // And the chip comes with Apple Music, on the same page.
  await play(request, { ...APPLE, media_title: "Ripple" });
  await expect(title(page)).toHaveText("Ripple");
});

test("shows nothing on a page loaded while paused, until it plays", async ({ page, request }) => {
  await home(page);
  await page.waitForTimeout(1000);
  await expect(chip(page)).toHaveCount(0);
  await play(request, {});
  await expect(title(page)).toHaveText("Ripple");
});

test("leaves a desktop's board fitted with it, no card past its foot", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "a phone's Home scrolls");
  // The stub's usual busy house: every bit of the board's room is spoken for.
  await home(page);
  await play(request, HOLD_ON);
  await expect(chip(page)).toBeVisible();
  await expect.poll(() => fitted(page)).toEqual({ fits: true, scrolls: false, over: [] });
});
