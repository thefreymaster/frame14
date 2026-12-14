import { expect, test, type APIRequestContext, type Page, type Route } from "@playwright/test";
import sharp from "sharp";
import { quietHouse, resetStub, settled, stub } from "./helpers";
import { STUB_URL } from "./ports";

// The screen the app was left on, shown by the next launch before any of the
// app has loaded (0.186.0, lib/keptScreen and index.html). The app's own
// chunk is held back here, so the kept screen can be looked at for as long
// as a test likes — which takes the service worker out of the way: a page it
// controls makes its requests through it, where `page.route` never sees them.
test.use({ serviceWorkers: "block" });

const APP_CHUNK = /\/assets\/mount-[^/]+\.js$/;
const LIVING_ROOM = "light.living_room";
const kept = (page: Page) => page.locator("#kept-screen");
/** The page's path, exactly: "/fresh/lights" ends in "/lights" too. */
const pathOf = (page: Page) => new URL(page.url()).pathname;
const keptTile = (page: Page, name: string) => kept(page).locator(`[data-light-entry][aria-label^="${name}: "]`);
const realTile = (page: Page, name: string) => page.locator(`#root [data-light-entry][aria-label^="${name}: "]`);

type Call = { domain: string; service: string; data: { entity_id?: string } };
const calls = async (request: APIRequestContext) =>
  (await (await request.get(`${STUB_URL}/_stub/calls`)).json()) as Call[];
const lightCalls = async (request: APIRequestContext) =>
  (await calls(request)).filter((c) => c.domain === "light").map((c) => `${c.service} ${c.data.entity_id}`);

/** Home, drawn and still, with the Living Room light a favourite (so its tile stays, on or off). */
async function home(page: Page) {
  await page.addInitScript(
    (id) => localStorage.setItem("light-favorites", JSON.stringify([id])),
    LIVING_ROOM,
  );
  await page.goto("/home");
  await settled(page);
  await expect(realTile(page, "Living Room")).toHaveAttribute("aria-label", "Living Room: 80%");
}

/** Leaves Home as a user does — the screen is kept — and says so. */
async function leave(page: Page) {
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  expect(await page.evaluate(() => localStorage.getItem("kept-screen") !== null)).toBe(true);
}

/** Holds the app's own chunk back from here on; the returned function lets it through. */
async function holdApp(page: Page) {
  const held: Route[] = [];
  let open = false;
  await page.route(APP_CHUNK, async (route) => {
    if (open) await route.continue();
    else held.push(route);
  });
  return async () => {
    open = true;
    await Promise.all(held.splice(0).map((route) => route.continue()));
  };
}

/** A launch with a kept screen and no app yet: Home kept, then opened again from the start URL. */
async function launchOnKept(page: Page) {
  await home(page);
  await leave(page);
  const release = await holdApp(page);
  await page.goto("/", { waitUntil: "commit" });
  await expect(keptTile(page, "Living Room")).toBeVisible();
  return release;
}

test.beforeEach(async ({ request }) => {
  await resetStub(request);
  // A day on which the desktop project's fitted board has room for the
  // Lights card whole: a cut card's tiles are inert, kept or not.
  await quietHouse(request);
});

test("a launch opens on the screen the app was left on, and the app takes its place", async ({ page }) => {
  const release = await launchOnKept(page);
  // The kept screen is up and nothing of the app is: its chunk hasn't come.
  await expect(page.locator("#root > *")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-splash", "pending");
  await expect(page.locator("#splash")).toBeHidden();
  await expect(page.locator("#kept-screen-css")).toHaveCount(1);
  expect(await kept(page).locator(".home-card").count()).toBeGreaterThan(2);
  // On the address the app opens on, as the app itself will have it.
  await expect(kept(page)).toHaveAttribute("aria-hidden", "true");

  await release();
  await expect(kept(page).locator("> *")).toHaveCount(0);
  await expect(page.locator("#kept-screen-css")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-splash");
  await expect(realTile(page, "Living Room")).toBeVisible();
  // Opened at the start URL, and on Home.
  expect(pathOf(page)).toBe("/home");
});

test("the kept screen is the page's own picture", async ({ page }) => {
  await home(page);
  const live = await page.screenshot();
  await leave(page);
  // The app's chunk answered with nothing: it loads, runs nothing, and the
  // kept screen is all there is — with the page at rest for a screenshot.
  await page.route(APP_CHUNK, (route) => route.fulfill({ contentType: "text/javascript", body: "" }));
  await page.goto("/");
  await expect(keptTile(page, "Living Room")).toBeVisible();
  const shown = await page.screenshot();

  const [a, b] = await Promise.all([live, shown].map((png) => sharp(png).raw().ensureAlpha().toBuffer({ resolveWithObject: true })));
  expect([b.info.width, b.info.height]).toEqual([a.info.width, a.info.height]);
  let differing = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const off = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
    if (off > 24) differing++;
  }
  // The glows and wisps it holds still, and the rolling numbers' edges; a
  // style lost on the way (the board's gutters, once) moved two fifths of it.
  const apart = differing / (a.data.length / 4);
  test.info().annotations.push({ type: "pixels apart", description: `${(apart * 100).toFixed(2)}%` });
  expect(apart).toBeLessThan(0.03);
});

test("a light tapped on the kept screen is switched before the app is there, and its tile carries the tap on", async ({ page, request }) => {
  // Home Assistant takes the call and the light says nothing yet: the real
  // tile is still waiting when it mounts, however long the app takes to load.
  await stub(request, "/_stub/service", { silent: [LIVING_ROOM] });
  const release = await launchOnKept(page);
  await keptTile(page, "Living Room").click();
  // Sent — by HTTP, the app and its socket still to come.
  await expect.poll(() => lightCalls(request)).toEqual([`turn_off ${LIVING_ROOM}`]);
  await expect(page.locator("#root > *")).toHaveCount(0);
  await expect(keptTile(page, "Living Room")).toHaveAttribute("aria-busy", "true");
  // A second tap while it waits is not a second call.
  await keptTile(page, "Living Room").click({ force: true });

  await release();
  const tile = realTile(page, "Living Room");
  await expect(tile).toHaveAttribute("aria-busy", "true");
  await expect(tile).toHaveAttribute("aria-label", "Living Room: 80%");
  await expect(kept(page).locator("> *")).toHaveCount(0);
  // A tap on the real tile while it waits is no call either.
  await tile.click();
  // The light reports: the wait is over.
  await stub(request, "/_stub/state", { entity_id: LIVING_ROOM, state: "off" });
  await expect(tile).toHaveAttribute("aria-label", "Living Room: Off");
  await expect(tile).toHaveAttribute("aria-busy", "false");
  expect(await lightCalls(request)).toEqual([`turn_off ${LIVING_ROOM}`]);
  await expect(page.getByText(/Couldn't turn/)).toHaveCount(0);
});

test("a tap Home Assistant refuses says so once the app is there", async ({ page, request }) => {
  await stub(request, "/_stub/service", { fail: { [LIVING_ROOM]: "The bulb isn't answering" } });
  const release = await launchOnKept(page);
  await keptTile(page, "Living Room").click();
  await expect.poll(() => lightCalls(request)).toHaveLength(1);
  await release();
  await expect(page.getByText("Couldn't turn off Living Room")).toBeVisible();
  await expect(page.getByText("The bulb isn't answering")).toBeVisible();
  await expect(realTile(page, "Living Room")).toHaveAttribute("aria-label", "Living Room: 80%");
  await expect(realTile(page, "Living Room")).toHaveAttribute("aria-busy", "false");
});

test("a tap whose request never got out is sent again by the socket", async ({ page, request }) => {
  const release = await launchOnKept(page);
  await page.route("**/api/call", (route) => route.abort());
  await keptTile(page, "Living Room").click();
  await expect(keptTile(page, "Living Room")).toHaveAttribute("aria-busy", "true");
  expect(await lightCalls(request)).toEqual([]);
  await release();
  await expect.poll(() => lightCalls(request)).toEqual([`turn_off ${LIVING_ROOM}`]);
  await expect(realTile(page, "Living Room")).toHaveAttribute("aria-label", "Living Room: Off");
  await expect(page.getByText(/Couldn't turn/)).toHaveCount(0);
});

test("a nav entry tapped on the kept screen is followed once the app is there", async ({ page }) => {
  const release = await launchOnKept(page);
  // The entry after Home, in whichever of the bar and the rail this window has.
  const entries = kept(page).locator('[data-nav] [role="tab"]:visible');
  const home = entries.nth(0);
  const entry = entries.nth(1);
  await expect(home).toHaveAttribute("data-value", "/home");
  const path = await entry.getAttribute("data-value");
  expect(path).toMatch(/^\/[a-z]+$/);
  await entry.click();
  // It reads as taken at once.
  await expect(entry).toHaveAttribute("aria-selected", "true");
  await expect(home).toHaveAttribute("aria-selected", "false");
  await expect(page.locator("#root > *")).toHaveCount(0);

  await release();
  // That page, or the tab it opens on.
  await expect(page).toHaveURL(new RegExp(`${path}(/[a-z]+)?$`));
  await expect(kept(page).locator("> *")).toHaveCount(0);
  await expect(page.locator(`#root [data-nav] [role="tab"][data-value="${path}"]:visible`)).toHaveAttribute("aria-selected", "true");
});

test("no kept screen is put up for another page, or in a window of another width", async ({ page }) => {
  await home(page);
  await leave(page);
  const release = await holdApp(page);
  await page.goto("/lights", { waitUntil: "commit" });
  await expect(page.locator("#root")).toBeAttached();
  await expect(kept(page).locator("> *")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __kept: unknown }).__kept)).toBeNull();

  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.width - 40, height: size.height });
  await page.goto("/home", { waitUntil: "commit" });
  await expect(page.locator("#root")).toBeAttached();
  await expect(kept(page).locator("> *")).toHaveCount(0);
  // The launch goes as it always did.
  await release();
  await expect(realTile(page, "Living Room")).toBeVisible();
});

test("a screen kept by another build of the app is left alone", async ({ page }) => {
  await home(page);
  await leave(page);
  // Its own build's: the page says which it is, and the kept screen with it.
  const build = await page.evaluate(() => (window as unknown as { __build: string }).__build);
  expect(build).toMatch(/^[0-9a-f]{12}$/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("kept-screen")!).build)).toBe(build);
  // Kept before an update, then: markup another index.html's listener would
  // read. Changed as the next page starts — the page being left keeps its
  // screen once more as it goes.
  await page.addInitScript(() => {
    const kept = localStorage.getItem("kept-screen");
    if (!kept || sessionStorage.getItem("another-build")) return;
    sessionStorage.setItem("another-build", "1");
    localStorage.setItem("kept-screen", JSON.stringify({ ...JSON.parse(kept), build: "0123456789ab" }));
  });
  const release = await holdApp(page);
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.locator("#root")).toBeAttached();
  await expect(kept(page).locator("> *")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __kept: unknown }).__kept)).toBeNull();
  // The launch goes as it always did, and keeps a screen of its own.
  await release();
  await settled(page);
  await expect(realTile(page, "Living Room")).toBeVisible();
  await leave(page);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("kept-screen")!).build)).toBe(build);
});

test("a page opened on /blank says which build it is too, so a screen it keeps later is its own", async ({ page }) => {
  // The frame at night: the early script stops short there — nothing is
  // drawn — but not before it has said the build.
  await page.goto("/blank");
  expect(await page.evaluate(() => (window as unknown as { __build?: string }).__build)).toMatch(/^[0-9a-f]{12}$/);
  await expect(page.locator("html")).not.toHaveAttribute("data-splash");
  await expect(kept(page).locator("> *")).toHaveCount(0);
});

test("a screen kept in the dark is drawn bright once the device has gone bright", async ({ page, isMobile }) => {
  test.skip(!isMobile, "a remote's own theme; a frame wears the server's");
  const cardColour = (scope: string) =>
    page.locator(`${scope} .home-card .chakra-card__root`).first().evaluate((el) => getComputedStyle(el).backgroundColor);
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("mode-set")) localStorage.setItem("local-theme-mode", "dark");
    sessionStorage.setItem("mode-set", "1");
  });
  await home(page);
  const dark = await cardColour("#root");
  await leave(page);
  await page.evaluate(() => localStorage.setItem("local-theme-mode", "bright"));

  const release = await holdApp(page);
  await page.goto("/", { waitUntil: "commit" });
  await expect(keptTile(page, "Living Room")).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/\blight\b/);
  const keptBright = await cardColour("#kept-screen");
  expect(keptBright).not.toBe(dark);
  await release();
  await settled(page);
  // The very colour the app draws the card in by day.
  expect(await cardColour("#root")).toBe(keptBright);
});

test("a page whose script can't be had goes to the server for the page, once", async ({ page }) => {
  let refused = 0;
  await page.route(/\/assets\/index-[^/]+\.js$/, (route) => {
    refused++;
    return route.abort();
  });
  await page.goto("/lights", { waitUntil: "commit" });
  await expect.poll(() => pathOf(page)).toBe("/fresh/lights");
  // And having tried, it stops: no loop on a server that has no such file.
  await page.waitForTimeout(500);
  expect(pathOf(page)).toBe("/fresh/lights");
  expect(refused).toBe(2);
});

test("an app whose own chunk can't be had goes to the server for the page, once", async ({ page }) => {
  await page.route(APP_CHUNK, (route) => route.abort());
  const visited: string[] = [];
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) visited.push(new URL(frame.url()).pathname);
  });
  await page.goto("/lights", { waitUntil: "commit" });
  // The entry ran and asked for the app; the app didn't come: the server's page.
  await expect.poll(() => visited).toContain("/fresh/lights");
  // Which opens on the page asked for, and — its chunk refused again — stops there.
  await expect.poll(() => pathOf(page)).toBe("/lights");
  await page.waitForTimeout(700);
  expect(visited.filter((path) => path === "/fresh/lights")).toHaveLength(1);
  expect(pathOf(page)).toBe("/lights");
});

