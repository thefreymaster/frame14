import { devices, expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";
import { quietHouse, resetStub, settled } from "./helpers";
import { APP_URL } from "./ports";

// An iPhone's launch image (0.187.0, lib/launchImage): the logo on the page's
// colour, drawn on the phone where an icon can be added to its Home Screen —
// and the page's own splash in the Home Screen app, which carries on from it.
// Its phones are its own (an iPhone's screen, pixel ratio and user agent, in
// Chromium), so it runs once, not per project.
test.skip(({ isMobile }) => isMobile, "its own phones, not the project's");

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
/** An iPhone 13 Pro: 390 x 844 points at 3x. */
const PHONE = { width: 390, height: 844 };
const APP_CHUNK = /\/assets\/mount-[^/]+\.js$/;

/**
 * An iPhone's browser: Safari, as far as the page can tell. Its screen is the
 * phone's own unless a test says what Safari answers instead — and said here
 * in any case: a context made in a test starts from the project's, a desktop's.
 */
const safari = (browser: Browser, phone = PHONE, colorScheme: "dark" | "light" = "dark", screen = phone) =>
  browser.newContext({
    baseURL: APP_URL,
    viewport: phone,
    screen,
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent: IPHONE_UA,
    colorScheme,
    serviceWorkers: "block",
  });

/** The same phone's Home Screen app. */
async function homeScreenApp(browser: Browser, colorScheme: "dark" | "light" = "dark") {
  const context = await safari(browser, PHONE, colorScheme);
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "standalone", { get: () => true, configurable: true });
  });
  return context;
}

type Picture = { width: number; height: number; data: Buffer };
const decode = async (png: Buffer): Promise<Picture> => {
  const { data, info } = await sharp(png).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
};
const at = (picture: Picture, x: number, y: number) =>
  Array.from(picture.data.subarray((y * picture.width + x) * 4, (y * picture.width + x) * 4 + 3));

/** The launch image the page hands iOS, once it has drawn it. */
async function launchImage(page: Page) {
  const link = page.locator('link[rel="apple-touch-startup-image"]');
  await expect(link).toHaveCount(1, { timeout: 15_000 });
  const href = (await link.getAttribute("href"))!;
  expect(href.slice(0, 22)).toBe("data:image/png;base64,");
  return decode(Buffer.from(href.slice(22), "base64"));
}

/** The share of two pictures' pixels that differ by more than a rounding. */
function apart(a: Picture, b: Picture) {
  expect([b.width, b.height]).toEqual([a.width, a.height]);
  let differing = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const off = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
    if (off > 30) differing++;
  }
  return differing / (a.data.length / 4);
}

/** The page's own colour: what its splash paints. */
const pageColour = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement("i");
    probe.style.color = getComputedStyle(document.documentElement).getPropertyValue("--splash-bg");
    document.body.appendChild(probe);
    const [r, g, b] = getComputedStyle(probe).color.match(/[\d.]+/g)!.map(Number);
    probe.remove();
    return [r, g, b];
  });

// The logo's tile on that phone: 88 points a side at the screen's middle, in
// its 512-unit box.
const SIDE = 88 * 3;
const LEFT = (PHONE.width * 3 - SIDE) / 2;
const TOP = (PHONE.height * 3 - SIDE) / 2;
const inLogo = (x: number, y: number) => [Math.round(LEFT + (x / 512) * SIDE), Math.round(TOP + (y / 512) * SIDE)] as const;

let contexts: BrowserContext[] = [];
const opened = <T extends BrowserContext>(context: T) => (contexts.push(context), context);

test.beforeEach(async ({ request }) => {
  await resetStub(request);
  await quietHouse(request);
});
test.afterEach(async () => {
  await Promise.all(contexts.map((context) => context.close()));
  contexts = [];
});

test("an iPhone's browser is handed the launch image: the logo on the page's colour, in the phone's own pixels", async ({ browser }) => {
  const page = await opened(await safari(browser)).newPage();
  await page.goto("/home");
  // A 13 Pro says its screen truly, on any iOS.
  expect(await page.evaluate(() => [screen.width, screen.height, innerWidth, devicePixelRatio])).toEqual([390, 844, 390, 3]);
  const picture = await launchImage(page);
  // The screen's pixels exactly: iOS takes no other size.
  expect([picture.width, picture.height]).toEqual([1170, 2532]);
  // One link, and no media query on it — Safari answers those with a
  // rounded-off screen.
  const link = page.locator('link[rel="apple-touch-startup-image"]');
  expect(await link.getAttribute("media")).toBeNull();

  // The page's colour to its corners…
  const colour = await pageColour(page);
  for (const [x, y] of [[4, 4], [1165, 4], [4, 2527], [1165, 2527], [585, 600]]) expect(at(picture, x, y), `${x},${y}`).toEqual(colour);
  // …and the logo at its middle: the tile's blue above the roof, the roof's
  // white at its peak, the nearest hill in the photo's window.
  const [r, g, b] = at(picture, ...inLogo(256, 60));
  expect(r).toBeLessThan(70);
  expect(g).toBeGreaterThan(140);
  expect(g).toBeLessThan(175);
  expect(b).toBeGreaterThan(235);
  expect(at(picture, ...inLogo(256, 120))).toEqual([255, 255, 255]);
  expect(at(picture, ...inLogo(300, 345))).toEqual([8, 123, 221]);
  // The glow under the tile: the page's colour with the logo's blue in it.
  const glow = at(picture, LEFT + SIDE / 2, TOP + SIDE + 24);
  expect(glow[2]).toBeGreaterThan(colour[2] + 20);
  expect(glow[2]).toBeGreaterThan(glow[0]);
});

test("the Home Screen app's own logo is that picture from its first frame, nothing drawn in — waiting for a slow launch or a quick one", async ({ browser }) => {
  const browserPage = await opened(await safari(browser)).newPage();
  await browserPage.goto("/home");
  const picture = await launchImage(browserPage);
  // In the browser the splash is as it was: its logo draws itself in.
  await expect(browserPage.locator("html")).not.toHaveAttribute("data-splash-logo");

  for (const launch of ["up", "pending"] as const) {
    const context = opened(await homeScreenApp(browser));
    // A quick last launch waits without the logo, anywhere else.
    if (launch === "pending") await context.addInitScript(() => localStorage.setItem("launch-ready-ms", "300"));
    const page = await context.newPage();
    // The app held back: the splash is all there is.
    await page.route(APP_CHUNK, () => {});
    await page.goto("/home", { waitUntil: "commit" });
    await expect(page.locator("html")).toHaveAttribute("data-splash", launch);
    await expect(page.locator("html")).toHaveAttribute("data-splash-logo", "still");
    await expect(page.locator("#splash .splash-tile")).toBeVisible();
    // Nothing is drawn in: no animation that ends is running, at any moment.
    const drawing = await page.evaluate(() =>
      document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity).length,
    );
    expect(drawing, launch).toBe(0);
    // The glint that crosses the tile while a launch waits, held for the picture.
    await page.addStyleTag({ content: ".splash-tile::after { animation: none !important; }" });
    const own = await decode(await page.screenshot());
    const share = apart(picture, own);
    test.info().annotations.push({ type: `pixels apart (${launch})`, description: `${(share * 100).toFixed(3)}%` });
    // The same picture: what differs is a pixel here and there on the edge
    // of a curve (six in a hundred thousand, as measured).
    expect(share, launch).toBeLessThan(0.0005);
    // The tile where the launch image has it, to the pixel.
    const box = (await page.locator("#splash .splash-tile").boundingBox())!;
    expect([box.x * 3, box.y * 3, box.width * 3]).toEqual([LEFT, TOP, SIDE]);
  }
});

test("a phone whose browser rounds its screen off is still given its own pixels", async ({ browser }) => {
  // An iPhone 18 Pro on iOS 26 or later: 402 x 874, and Safari says 414 x 896.
  const context = opened(await safari(browser, { width: 402, height: 874 }, "dark", { width: 414, height: 896 }));
  const page = await context.newPage();
  await page.goto("/home");
  expect(await page.evaluate(() => [screen.width, screen.height, innerWidth])).toEqual([414, 896, 402]);
  const picture = await launchImage(page);
  expect([picture.width, picture.height]).toEqual([1206, 2622]);
  // Its middle is the tile's.
  expect(at(picture, 603, 1311)).not.toEqual(await pageColour(page));
});

test("an iPad is handed a picture each way, since its Home Screen turns", async ({ browser }) => {
  // An iPad Air: 820 x 1180 at 2x, and a Mac by its user agent.
  const context = opened(
    await browser.newContext({
      baseURL: APP_URL,
      viewport: { width: 820, height: 1180 },
      screen: { width: 820, height: 1180 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
      colorScheme: "dark",
      serviceWorkers: "block",
    }),
  );
  // Its touch screen is how the page tells it from a Mac: five fingers, where
  // the emulated one has one.
  await context.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "maxTouchPoints", { get: () => 5, configurable: true });
  });
  const page = await context.newPage();
  await page.goto("/home");
  const links = page.locator('link[rel="apple-touch-startup-image"]');
  await expect(links).toHaveCount(2, { timeout: 15_000 });
  const pictures = await links.evaluateAll((all) => all.map((link) => ({ media: link.getAttribute("media"), href: link.getAttribute("href")! })));
  expect(pictures.map((picture) => picture.media)).toEqual(["(orientation: portrait)", "(orientation: landscape)"]);
  const [upright, onItsSide] = await Promise.all(pictures.map((picture) => decode(Buffer.from(picture.href.slice(22), "base64"))));
  expect([upright.width, upright.height]).toEqual([1640, 2360]);
  expect([onItsSide.width, onItsSide.height]).toEqual([2360, 1640]);
  // The logo upright at the middle of each: the roof's peak above the middle, white.
  const colour = await pageColour(page);
  const side = Math.min(200, Math.max(88, 13 * 8.2)) * 2;
  for (const picture of [upright, onItsSide]) {
    const peak = [Math.round(picture.width / 2), Math.round(picture.height / 2 - side / 2 + (120 / 512) * side)] as const;
    expect(at(picture, ...peak)).toEqual([255, 255, 255]);
    expect(at(picture, 4, 4)).toEqual(colour);
  }
});

test("the picture is drawn again in the theme the device turns to", async ({ browser }) => {
  const page = await opened(await safari(browser)).newPage();
  await page.goto("/home");
  await settled(page);
  const dark = await pageColour(page);
  expect(at(await launchImage(page), 4, 4)).toEqual(dark);
  // A remote follows the phone's own appearance until told otherwise.
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveAttribute("data-theme-mode", "bright");
  const bright = await pageColour(page);
  expect(bright).not.toEqual(dark);
  await expect.poll(async () => at(await launchImage(page), 4, 4)).toEqual(bright);
  // The logo is the same on either.
  expect(at(await launchImage(page), ...inLogo(256, 120))).toEqual([255, 255, 255]);
});

test("no launch image is made where no icon is added: the Home Screen app itself, an Android phone, a desktop", async ({ browser, page }) => {
  const app = await opened(await homeScreenApp(browser)).newPage();
  const android = await opened(await browser.newContext({ ...devices["Pixel 7"], baseURL: APP_URL, serviceWorkers: "block" })).newPage();
  await Promise.all([app.goto("/home"), android.goto("/home"), page.goto("/home")]);
  await Promise.all([settled(app), settled(android), settled(page)]);
  // Past the moment an iPhone's browser has drawn its own.
  await page.waitForTimeout(2500);
  for (const [name, where] of [["the Home Screen app", app], ["Android", android], ["a desktop", page]] as const)
    await expect(where.locator('link[rel="apple-touch-startup-image"]'), name).toHaveCount(0);
});

test("in the Home Screen app a launch with a kept screen shows that, not the logo over it", async ({ browser }) => {
  const page = await opened(await homeScreenApp(browser)).newPage();
  await page.goto("/home");
  await settled(page);
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  expect(await page.evaluate(() => localStorage.getItem("kept-screen") !== null)).toBe(true);
  await page.route(APP_CHUNK, () => {});
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.locator("#kept-screen .home-card:visible").first()).toBeVisible();
  await expect(page.locator("#splash")).toBeHidden();
  await expect(page.locator("html")).not.toHaveAttribute("data-splash-logo");
});
