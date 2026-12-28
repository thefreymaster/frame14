import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import fs from "node:fs";
import { APP_URL } from "./ports";
import { pageErrors, resetStub, settled, splashGone, stub } from "./helpers";

// Severe weather alerts (0.192.0): the stub is the National Weather Service,
// asked by this worker's server twice a second. Every test leaves the server
// with none again: the card would sit atop every later spec's Home.

const SAMPLES = JSON.parse(fs.readFileSync(new URL("../stub/nws-samples.json", import.meta.url), "utf-8"));
type Sample = "highWind" | "winterWatch" | "flood" | "tornado";

function properties(name: Sample) {
  const { onsetHours, endsHours, ...rest } = SAMPLES[name];
  const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
  return { ...rest, onset: at(onsetHours), ends: at(endsHours), expires: at(endsHours) };
}

const setAlerts = (request: APIRequestContext, ...names: Sample[]) =>
  stub(request, "/_stub/nws", { alerts: names.map(properties) });

/** Waits until the server holds this many. */
const heard = (request: APIRequestContext, count: number) =>
  expect
    .poll(async () => ((await (await request.get(`${APP_URL}/api/weather/alerts`)).json()) as { alerts: unknown[] }).alerts.length)
    .toBe(count);

const card = (page: Page) => page.locator('.home-card[data-card="weatherAlerts"]');

test.beforeEach(async ({ request }) => {
  await resetStub(request);
  await heard(request, 0);
});

test.afterEach(async ({ request }) => {
  await resetStub(request);
  await heard(request, 0);
});

test("an alert comes to the top of Home without a reload, opens in full at a tap, and goes when it is over", async ({ page, request }) => {
  const errors = pageErrors(page);
  await page.goto("/home");
  await splashGone(page);
  await expect(page.locator('[data-card="header"]')).toBeVisible();
  await expect(card(page)).toBeHidden();

  await setAlerts(request, "highWind");
  const alert = card(page).locator('[data-weather-alert="High Wind Warning"]');
  await expect(alert).toBeVisible();
  await expect(alert.getByText(/^Until /)).toBeVisible();
  await expect(alert.getByText("West winds 30 to 40 mph with gusts up to 65 mph expected.")).toBeVisible();
  await expect(card(page).locator(".chakra-card__root")).toHaveCount(0);
  await settled(page);
  await expect
    .poll(async () => {
      const top = (await card(page).boundingBox())!;
      const header = (await page.locator('.home-card[data-card="header"]').boundingBox())!;
      const board = (await page.locator(".home-grid").boundingBox())!;
      return {
        above: top.y + top.height <= header.y + 1,
        across: Math.abs(top.width - board.width) < 1,
      };
    })
    .toEqual({ above: true, across: true });

  await card(page).getByRole("button", { name: /^High Wind Warning, .*Show in full$/ }).click({ position: { x: 40, y: 40 } });
  const dialog = page.getByRole("dialog", { name: "Weather alerts" });
  await expect(dialog.getByText("What to do")).toBeVisible();
  await expect(dialog.getByText(/People should avoid being outside/)).toBeVisible();
  await expect(dialog.getByText("NWS Upton NY")).toBeVisible();

  await setAlerts(request);
  await expect(dialog).toBeHidden();
  await expect(card(page)).toBeHidden();
  expect(errors).toEqual([]);
});

test("a board arranged before the alerts has them first", async ({ page, request, isMobile }) => {
  await page.addInitScript(
    (grid) => {
      localStorage.setItem(
        `home-layout:${grid}col`,
        JSON.stringify([{ id: "climate", span: 1 }, { id: "header", span: 2 }, { id: "calendar", span: 1 }]),
      );
    },
    isMobile ? 2 : 4,
  );
  await setAlerts(request, "flood");
  await heard(request, 1);
  await page.goto("/home");
  await splashGone(page);
  await expect(card(page).locator("[data-weather-alert]")).toBeVisible();
  await expect(page.locator(".home-card").first()).toHaveAttribute("data-card", "weatherAlerts");
});

// The tablet on the wall (its drawers and header go by the user agent), and a
// desktop. A row of two and one under it ran the tablet's board past its foot.
const BOARDS = {
  "desktop's": {},
  "wall tablet's": {
    viewport: { width: 1600, height: 2400 },
    screen: { width: 1600, height: 2400 },
    userAgent:
      "Mozilla/5.0 (Linux; Android 15; Tablet) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  },
};

for (const [where, options] of Object.entries(BOARDS)) {
  test(`three alerts on a busy ${where} board: still no scrolling, and all three whole side by side`, async ({ browser, request, isMobile }) => {
    test.skip(isMobile, "the desktop project's: a phone's board scrolls");
    const context = await browser.newContext({ baseURL: APP_URL, ...options });
    const page = await context.newPage();
    await setAlerts(request, "highWind", "winterWatch", "tornado");
    await heard(request, 3);
    await page.goto("/home");
    await settled(page);
    const alerts = card(page).locator("[data-weather-alert]");
    await expect(alerts).toHaveCount(3);
    await expect(alerts.first()).toHaveAttribute("data-weather-alert", "Tornado Warning");
    await expect
      .poll(() =>
        page.evaluate(() => {
          const board = document.querySelector(".home-board") as HTMLElement;
          const slot = document.querySelector<HTMLElement>('.home-card[data-card="weatherAlerts"]')!;
          const found = [...slot.querySelectorAll<HTMLElement>("[data-weather-alert]")];
          const boxes = found.map((el) => el.getBoundingClientRect());
          const bottom = slot.getBoundingClientRect().bottom;
          const foot = slot.querySelector<HTMLElement>(":scope > .home-card-foot");
          let scrolls = false;
          for (let el: Element | null = board; el; el = el.parentElement) {
            if (/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1) scrolls = true;
          }
          return {
            fits: board.hasAttribute("data-fits"),
            scrolls,
            whole: found.every((el, i) => !el.closest("[inert]") && boxes[i].height > 0 && boxes[i].bottom <= bottom + 1),
            foot: foot?.checkVisibility() ?? false,
            beside: boxes.every((b) => Math.abs(b.top - boxes[0].top) < 1),
          };
        }),
      )
      .toEqual({ fits: true, scrolls: false, whole: true, foot: false, beside: true });
    // Any of them opens all three in full.
    await alerts.nth(2).click();
    await expect(page.getByRole("dialog", { name: "Weather alerts" }).locator("[data-weather-alert-detail]")).toHaveCount(3);
    await context.close();
  });
}
