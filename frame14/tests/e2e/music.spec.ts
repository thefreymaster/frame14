import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { appUp, resetStub, settled, stub } from "./helpers";

// The song playing (0.195.0): a chip centred above Home's cards with the song
// and artist while Apple Music plays on the configured HomePod, and nothing
// otherwise. The stub's player is paused until a test says otherwise. A state's
// attributes are merged by the stub, so each one here names all that decides.

const APPLE = { app_id: "com.apple.Music", source: "AirMusic" };
const HOLD_ON = { ...APPLE, media_title: "Hold On", media_artist: "The California Honeydrops" };
const play = (request: APIRequestContext, attributes: Record<string, unknown>, state = "playing") =>
  stub(request, "/_stub/state", { entity_id: "media_player.dining_room_2", state, attributes });

const chip = (page: Page) => page.locator("[data-now-playing]");
const title = (page: Page) => page.locator("[data-now-playing-title]");
const artist = (page: Page) => page.locator("[data-now-playing-artist]");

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
    // The grid's top too: the cards are placed inside it, below the chip.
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

test("shows the song and artist above the cards, changes with them, and goes a while after a pause", async ({ page, request }) => {
  test.setTimeout(60_000);
  await play(request, HOLD_ON);
  await home(page);
  await expect(title(page)).toHaveText("Hold On");
  await expect(title(page)).toBeVisible();
  await expect(artist(page)).toHaveText("The California Honeydrops");
  await expect(page.locator('[data-card="music"]')).toHaveCount(0);
  await expect
    .poll(async () => {
      const [at, grid, board] = await Promise.all(
        [chip(page), page.locator(".home-grid"), page.locator(".home-board")].map((el) => el.boundingBox()),
      );
      if (!at || !grid || !board) return null;
      return {
        above: at.y + at.height <= grid.y,
        centred: Math.abs(at.x + at.width / 2 - (board.x + board.width / 2)) <= 2,
      };
    })
    .toEqual({ above: true, centred: true });

  await play(request, { ...APPLE, media_title: "Brown Eyed Girl", media_artist: "Van Morrison" });
  await expect(title(page)).toHaveText("Brown Eyed Girl");
  await expect(artist(page)).toHaveText("Van Morrison");

  await play(request, {}, "paused");
  await page.waitForTimeout(1000);
  await expect(title(page)).toBeVisible();
  await expect(chip(page)).toHaveCount(0, { timeout: 15_000 });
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

test("leaves a desktop's board fitted under it, no card past its foot", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "a phone's Home scrolls");
  // The stub's usual busy house: every bit of the board's room is spoken for.
  await home(page);
  await play(request, HOLD_ON);
  await expect(chip(page)).toBeVisible();
  await expect.poll(() => fitted(page)).toEqual({ fits: true, scrolls: false, over: [] });
});
