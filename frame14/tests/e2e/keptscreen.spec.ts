import { expect, test, type APIRequestContext, type Page, type Route } from "@playwright/test";
import sharp from "sharp";
import { appUp, quietHouse, resetStub, settled, stub } from "./helpers";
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

/**
 * Watches the moment the launch shows the page — `data-splash` leaving
 * "pending" — and the second after it: what was running in the page then
 * that ends, and any animation that starts in it afterwards. Transitions
 * after it are left out: those are the page changing as live states land
 * (the connection's icon taking its colour), not an entrance.
 */
async function watchReveal(page: Page) {
  await page.addInitScript(() => {
    type Seen = { name: string; progress: number | null };
    const w = window as unknown as {
      __reveal: { at: Seen[] | null; after: Seen[]; states: (string | null)[]; logo: boolean };
    };
    // Also every data-splash the launch went through, and whether the logo
    // was ever on the screen.
    w.__reveal = { at: null, after: [], states: [], logo: false };
    const ends = (a: Animation) => a.effect?.getTiming().iterations !== Infinity && a.playState !== "finished";
    const inPage = (a: Animation) => ((a.effect as KeyframeEffect | null)?.target as Element | null)?.closest("#root") != null;
    const seen = (a: Animation): Seen => ({
      name: (a as CSSAnimation).animationName ?? `transition ${(a as CSSTransition).transitionProperty}`,
      progress: a.effect?.getComputedTiming().progress ?? null,
    });
    let was: string | undefined;
    new MutationObserver(() => {
      const now = document.documentElement?.dataset.splash;
      if (now !== was) w.__reveal.states.push(now ?? null);
      const logo = document.getElementById("splash");
      if (logo && getComputedStyle(logo).display !== "none") w.__reveal.logo = true;
      if (was === "pending" && now !== "pending" && w.__reveal.at === null) {
        w.__reveal.at = document.getAnimations().filter((a) => ends(a) && inPage(a)).map(seen);
        const before = new Set(document.getAnimations());
        const from = performance.now();
        const look = () => {
          for (const a of document.getAnimations())
            if (!before.has(a) && a instanceof CSSAnimation && ends(a) && inPage(a)) {
              before.add(a);
              w.__reveal.after.push(seen(a));
            }
          if (performance.now() - from < 1000) requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }
      was = now;
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ["data-splash"] });
  });
}

type Reveal = { at: unknown[]; after: unknown[]; states: (string | null)[]; logo: boolean };
const revealed = (page: Page) => page.evaluate(() => (window as unknown as { __reveal: Reveal }).__reveal);

/** Share of two screenshots' pixels that differ, past antialiasing. */
async function apart(one: Buffer, other: Buffer) {
  const [a, b] = await Promise.all([one, other].map((png) => sharp(png).raw().ensureAlpha().toBuffer({ resolveWithObject: true })));
  expect([b.info.width, b.info.height]).toEqual([a.info.width, a.info.height]);
  let differing = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    const off = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
    if (off > 24) differing++;
  }
  return differing / (a.data.length / 4);
}

/** The page as the launch first shows it, against the same page a moment later. */
async function revealedAtRest(page: Page) {
  await page.waitForFunction(() => (window as unknown as { __reveal: { at: unknown } }).__reveal.at !== null);
  const first = await page.screenshot();
  const reveal = await revealed(page);
  // Nothing in the page that ends was under way as it was shown, and
  // nothing started after: the page entering (PageTransition's fade and
  // scale) played under the reveal until 0.187.1.
  expect.soft({ at: reveal.at, after: reveal.after }).toEqual({ at: [], after: [] });
  await page.waitForTimeout(1200);
  const later = await page.screenshot();
  const off = await apart(first, later);
  test.info().annotations.push({ type: "first frame vs settled", description: `${(off * 100).toFixed(2)}%` });
  // What still moves is what moves for ever — a glow, a clock's hand.
  expect(off).toBeLessThan(0.03);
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

// Behind Cloudflare a navigation's page carries Cloudflare's Web Analytics
// beacon, a module script put in before </body>, and the house's DNS refuses
// it. index.html's listener once took that for the app's own script and went
// to /fresh, again and again (0.188.1). The tag as Cloudflare writes it, put
// in here as Cloudflare does — to the documents alone.
const BEACON = "https://static.cloudflareinsights.com/beacon.min.js/vtest";

/** Every document with the beacon in it; its request held until `fail` is called, then refused. */
async function withBeacon(page: Page) {
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() !== "document") return route.fallback();
    const response = await route.fetch();
    // Before the last </body>, as Cloudflare puts it.
    const html = await response.text();
    const end = html.lastIndexOf("</body>");
    const body = `${html.slice(0, end)}<script type="module" src="${BEACON}" crossorigin="anonymous"></script>${html.slice(end)}`;
    return route.fulfill({ response, body });
  });
  let fail = () => {};
  const failing = new Promise<void>((resolve) => (fail = resolve));
  await page.route("https://static.cloudflareinsights.com/**", async (route) => {
    await failing;
    await route.abort("connectionrefused");
  });
  const fresh: string[] = [];
  page.on("request", (request) => {
    if (request.isNavigationRequest() && new URL(request.url()).pathname.startsWith("/fresh")) fresh.push(request.url());
  });
  // Registered ahead of the page's own listener, so the page's has run by
  // the task after: what it did to its guard is read there.
  await page.addInitScript((src) => {
    addEventListener(
      "error",
      (e) => {
        if ((e.target as HTMLScriptElement | null)?.src !== src) return;
        setTimeout(() => {
          const w = window as { beaconFailed?: boolean; retriedAfter?: string | null };
          w.retriedAfter = sessionStorage.getItem("shell-retried");
          w.beaconFailed = true;
        });
      },
      true,
    );
  }, BEACON);
  return { fail, fresh };
}

async function reloadedNothing(page: Page, fresh: string[]) {
  await page.waitForFunction(() => (window as { beaconFailed?: boolean }).beaconFailed === true);
  // The page's listener marks its try before it navigates: nothing marked, nothing tried.
  expect(await page.evaluate(() => (window as { retriedAfter?: string | null }).retriedAfter)).toBeNull();
  expect(fresh).toEqual([]);
  expect(pathOf(page)).toBe("/home");
  await appUp(page);
}

test("someone else's module script failing after the app is up — Cloudflare's Web Analytics beacon on a network that blocks it — reloads nothing", async ({ page }) => {
  const { fail, fresh } = await withBeacon(page);
  // Not `load`, which waits for the beacon.
  await page.goto("/home", { waitUntil: "commit" });
  await appUp(page);
  fail();
  await reloadedNothing(page, fresh);
});

test("someone else's module script failing at once reloads nothing either", async ({ page }) => {
  const { fail, fresh } = await withBeacon(page);
  fail();
  await page.goto("/home", { waitUntil: "commit" });
  await appUp(page);
  await reloadedNothing(page, fresh);
});


test("the app takes the kept screen's place at rest: nothing entering as it is shown", async ({ page }) => {
  await home(page);
  await leave(page);
  await watchReveal(page);
  const release = await holdApp(page);
  await page.goto("/", { waitUntil: "commit" });
  await expect(keptTile(page, "Living Room")).toBeVisible();
  await release();
  await revealedAtRest(page);
  // A page navigated to afterwards still enters.
  await page.locator('#root [data-nav] [role="tab"][data-value="/lights"]:visible').click();
  await expect(page.locator('#root [data-page-transition="enter"]')).toBeAttached();
});

test("a quick launch with no kept screen shows its page at rest too", async ({ page }) => {
  await page.goto("/lights");
  await settled(page);
  // The last launch was quick: this one waits without the logo, and shows
  // the page whole once it is ready (lib/splash's pageReady).
  await page.evaluate(() => localStorage.setItem("launch-ready-ms", "300"));
  await watchReveal(page);
  await page.goto("/lights", { waitUntil: "commit" });
  await revealedAtRest(page);
});

test("a kept-screen launch whose data hasn't come by the deadline is shown still, with no logo", async ({ page }) => {
  test.setTimeout(45_000);
  await home(page);
  await leave(page);
  // Nothing of Home's data on the device, and none coming: the page has
  // only its placeholders when lib/splash's deadline (three seconds) comes.
  await page.addInitScript(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith("query-cache:")) localStorage.removeItem(key);
  });
  await page.route("**/api/home/**", () => {});
  await watchReveal(page);
  await page.goto("/", { waitUntil: "commit" });
  await expect(keptTile(page, "Living Room")).toBeVisible();
  await page.waitForFunction(() => (window as unknown as { __reveal: { at: unknown } }).__reveal.at !== null, null, { timeout: 10_000 });
  await page.waitForTimeout(1200);
  const reveal = await revealed(page);
  // Straight from waiting to shown: never the hand-over's "out" — the logo
  // lifting and the cards rising off a still picture of Home, as until 0.187.1.
  expect.soft(reveal.states).toEqual(["pending", null]);
  expect.soft(reveal.logo).toBe(false);
  expect({ at: reveal.at, after: reveal.after }).toEqual({ at: [], after: [] });
  await expect(kept(page).locator("> *")).toHaveCount(0);
  await expect(page.locator("#splash")).toHaveCount(0);
  // The page, with what it has.
  await expect(page.locator("#root .home-card:visible").first()).toBeVisible();
});
