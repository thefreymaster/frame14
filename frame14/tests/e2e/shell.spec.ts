import { expect, test, type Page, type Response } from "@playwright/test";

// The page from the device (0.186.0, public/sw.js): the service worker
// answers a launch with the page it has kept, and asks the server for it only
// behind the launch — or outright, for an address under /fresh. Its rules are
// tests/server/sw.test.js's, against a made-up cache; here it is the real
// worker in a real browser, against the built app.
test.skip(({ isMobile }) => isMobile, "the worker is the same for every device");

/** The page as the worker has kept it, and the build's files with it. */
const keptPaths = (page: Page) =>
  page.evaluate(async () => {
    const cache = await caches.open("frame14-v5");
    return (await cache.keys()).map((request) => new URL(request.url).pathname);
  });

/** A first visit, until the worker has the page and has taken this tab. */
async function installed(page: Page) {
  await page.goto("/home");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller != null)).toBe(true);
  await expect.poll(() => keptPaths(page)).toContain("/home");
}

/** The page's path, exactly: "/fresh/lights" ends in "/lights" too. */
const pathOf = (page: Page) => new URL(page.url()).pathname;

/** When the server sent what a navigation was answered with (its Date header, in whole seconds). */
const sentAt = (response: Response | null) => Date.parse(response!.headers().date);

test("the worker keeps the page under the start URL and Home, with every file the page runs", async ({ page }) => {
  await installed(page);
  const html = await (await page.request.get("/")).text();
  const named = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  // The entry, the stylesheet — and the app's own chunk, which the entry asks
  // for and the page names so that it is kept (vite.config.ts).
  expect(named.some((file) => /\/mount-[^/]+\.js$/.test(file))).toBe(true);
  expect(named.some((file) => /\/index-[^/]+\.js$/.test(file))).toBe(true);
  expect(named.some((file) => /\/index-[^/]+\.css$/.test(file))).toBe(true);
  const kept = await keptPaths(page);
  expect(kept).toEqual(expect.arrayContaining(["/", "/home", "/favicon-96x96.png", ...named]));
});

test("a launch is answered with the kept page, and an address under /fresh by the server", async ({ page }) => {
  await installed(page);
  // Long enough to tell the kept page from a new answer by when the server
  // sent it.
  await page.waitForTimeout(5000);
  const launched = Date.now();
  const launch = await page.goto("/");
  expect(launch!.status()).toBe(200);
  // Sent seconds before this launch began: the page the worker had kept.
  expect(sentAt(launch)).toBeLessThan(launched - 3000);
  await expect.poll(() => pathOf(page)).toBe("/home");
  await expect(page.locator("#root [data-header]")).toBeVisible();

  // Under /fresh the server answers, whatever is kept — and the app opens on
  // the address without the prefix.
  const asked = Date.now();
  const fresh = await page.goto("/fresh/lights");
  expect(fresh!.status()).toBe(200);
  expect(sentAt(fresh)).toBeGreaterThanOrEqual(asked - 1000);
  await expect.poll(() => pathOf(page)).toBe("/lights");
  await expect(page.getByRole("heading", { name: "Lights" }).first()).toBeVisible();

  // What the server answered is the kept page now: the next launch has it.
  const next = await page.goto("/");
  expect(sentAt(next)).toBe(sentAt(fresh));
});

test("a launch needs no network for the page or the app", async ({ page, context }) => {
  await installed(page);
  await context.setOffline(true);
  try {
    await page.goto("/");
    await expect.poll(() => pathOf(page)).toBe("/home");
    // The app itself, run from the kept files: its header and its nav.
    await expect(page.locator("#root [data-header]")).toBeVisible();
    await expect(page.locator("#root [data-nav]:visible")).toHaveCount(1);
    // Another page of the app is the same kept page.
    await page.goto("/lights");
    await expect(page.locator("#root [data-header]")).toBeVisible();
    await expect.poll(() => pathOf(page)).toBe("/lights");
  } finally {
    await context.setOffline(false);
  }
});

test("a launch's page is answered without waking the worker, where the browser routes for it", async ({ page }) => {
  await installed(page);
  await page.goto("/");
  await expect(page.locator("#root [data-header]")).toBeVisible();
  const routed = await page.evaluate(() => {
    const [nav] = performance.getEntriesByType("navigation") as (PerformanceNavigationTiming & {
      workerMatchedSourceType?: string;
      workerFinalSourceType?: string;
    })[];
    return "workerMatchedSourceType" in nav
      ? { matched: nav.workerMatchedSourceType, final: nav.workerFinalSourceType }
      : null;
  });
  // A browser with no static routes (or none it reports): the worker's own
  // handler answers, which the tests above hold.
  if (!routed) return;
  expect(routed).toEqual({ matched: "cache", final: "cache" });
  // The data still goes straight to the server.
  const api = await page.evaluate(async () => {
    await fetch("/api", { cache: "no-store" });
    const entry = performance.getEntriesByType("resource").find((e) => new URL(e.name).pathname === "/api") as
      | (PerformanceResourceTiming & { workerMatchedSourceType?: string })
      | undefined;
    return entry?.workerMatchedSourceType ?? null;
  });
  expect(api).toBe("network");
});
