import { expect, test, type Page } from "@playwright/test";
import { pageErrors, quietHouse, resetStub, splashGone, stub } from "./helpers";
import { FRESH_DEVICE } from "./settingsCards";

test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

test("the home page comes up with live cards and no errors", async ({ page }) => {
  const errors = pageErrors(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/home$/);

  // The header, the climate card's tiles (named by climate_names — "1st
  // Floor AC", shown without the word AC since 0.169.2 —, read live from the
  // stub), the energy card's figure.
  // The header's icon — and its name, but on a phone on the stub's busy day,
  // where the name gives way to the buttons since the chat's (0.183.0).
  await expect(page.locator("[data-header-name]")).toBeVisible();
  await expect(page.getByText("1st Floor", { exact: true })).toBeVisible();
  await expect(page.getByText("Heating to 70°")).toBeVisible();
  await expect(page.getByText("Cooling to 72°")).toBeVisible();
  await expect(page.getByText("Solar covered today")).toBeVisible();
  // Beside the titles, in grey like Calendar's count (0.131): who's playing,
  // and the rooms' temperatures, coolest to warmest.
  await expect(page.getByText("FSU vs MIA", { exact: true })).toBeVisible();
  await expect(page.getByText("64–75°", { exact: true })).toBeVisible();

  expect(errors).toEqual([]);
});

test("the 3D printer card shows the job, its status and progress, follows a pause, and opens the Printer page", async ({ page, request }) => {
  await page.goto("/home");
  // The stub's A1 is printing a Benchy: 63%, 1.4 h to go, layer 142 of 226.
  const card = page.locator('[data-card="printer"]');
  await expect(card.getByRole("heading", { name: "3D printer" })).toBeVisible();
  await expect(card.getByText("Printing")).toBeVisible();
  await expect(card.getByText("1h 24m left")).toBeVisible();
  await expect(card.getByText("Benchy_0.2mm_PLA")).toBeVisible();
  await expect(card.getByText(/^Layer 142 of 226 · finishes \d+:\d\d/)).toBeVisible();
  await expect(card.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "63");
  await expect(card.locator('img[src^="/api/printer/cover"]')).toBeVisible();

  await stub(request, "/_stub/state", {
    entity_id: "sensor.a1_03919c442700723_print_status",
    state: "pause",
  });
  await expect(card.getByText("Paused")).toBeVisible();
  await expect(card.getByText("Layer 142 of 226", { exact: true })).toBeVisible();

  await card.getByRole("button", { name: "Open the printer page" }).click();
  await expect(page).toHaveURL(/\/printer$/);
});

// 0.189.0, the user: "Hide the 3d printer card too on the Home Screen if
// advanced is turned off". A new device has it off; the suite's browsers
// have it on (SUITE_DEVICE), as the test above is.
test.describe("on a new device, without Settings' Advanced switch", () => {
  test.use({ storageState: FRESH_DEVICE });

  test("Home has no 3D printer card, and turning Advanced on brings it", async ({ page }) => {
    await page.goto("/home");
    await splashGone(page);
    // The board is up, the stub's A1 printing all the while.
    await expect(page.locator('[data-card="climate"]')).toBeVisible();
    await expect(page.locator('[data-card="printer"]')).toHaveCount(0);
    await page.goto("/control");
    await page.locator("[data-advanced-switch]").click();
    await expect(page.getByRole("checkbox", { name: "Advanced" })).toBeChecked();
    await page.goto("/home");
    await expect(page.locator('[data-card="printer"]').getByRole("heading", { name: "3D printer" })).toBeVisible();
  });
});

// 0.143: the Lights card — the lights that are on, as the Lights page's tiles.
test("the Lights card shows the lights that are on as the Lights page's tiles, a tap turns one off, and the last one off takes the card", async ({ page, request }) => {
  // An ordinary day: on a desktop the board fits the screen (0.171.0), and
  // with every card the stub has the Lights card is folded to its header.
  await quietHouse(request);
  await page.goto("/home");
  const card = page.locator('[data-card="lights"]');
  await expect(card.getByRole("heading", { name: "Lights" })).toBeVisible();
  // The stub's five lights on (the kitchen's plug indicator is a config
  // entity, not a room's light), alphabetical by the name each tile shows —
  // the word Light dropped, as on the page — with the brightness of each.
  await expect(card.getByText("5 on")).toBeVisible();
  const labels = () => card.locator("[data-light-entry]").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
  await expect.poll(labels).toEqual([
    "Evan’s Office: 100%",
    "Kid's Hatch: 50%",
    "Kitchen Cabinet: 35%",
    "Living Room: 80%",
    "Movie Theater: 100%",
  ]);
  await expect(card.getByRole("button", { name: "Turn off all lights" })).toBeVisible();
  // The icon set in Home Assistant, drawn as on the page.
  await expect(card.locator('[data-mdi-icon="theater"]')).toBeVisible();

  // A tap turns a light off; its tile leaves the card once the stub reports it.
  await card.getByRole("button", { name: /^Living Room: / }).click();
  await expect(card.getByRole("button", { name: /^Living Room: / })).toHaveCount(0);
  await expect(card.getByText("4 on")).toBeVisible();

  // The rest off in Home Assistant: nothing on, no card.
  for (const id of ["light.evans_office", "light.aidens_hatch_light", "light.kitchen_cabinet_lights", "light.movie_theater"]) {
    await stub(request, "/_stub/state", { entity_id: id, state: "off" });
  }
  await expect(card).toBeHidden();

  // And back with the first light on.
  await stub(request, "/_stub/state", { entity_id: "light.backyard", state: "on" });
  await expect(card.getByRole("button", { name: "Backyard: On" })).toBeVisible();
  await expect(card.getByText("1 on")).toBeVisible();
});

test("a hold on a light's tile opens its drawer, not arranging, and the tile stays while the drawer turns it off", async ({ page, request }) => {
  await quietHouse(request);
  await page.goto("/home");
  const card = page.locator('[data-card="lights"]');
  const tile = card.getByRole("button", { name: /^Living Room: / });
  await expect(tile).toHaveAttribute("aria-label", "Living Room: 80%");
  await splashGone(page);
  await tile.scrollIntoViewIfNeeded();
  const box = (await tile.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();

  // The light's drawer, the Lights page's; the board hasn't started arranging.
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Living Room" })).toBeVisible();
  await expect(dialog.getByRole("slider", { name: "Brightness" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Done" })).toHaveCount(0);

  // Its switch turns the light off: the tile stays while the drawer is up
  // (the page under a drawer is aria-hidden, so by its attribute), and
  // leaves with it.
  await dialog.getByText("On", { exact: true }).click();
  await expect(dialog.getByText("Light off")).toBeVisible();
  await expect(card.locator('[data-light-entry][aria-label="Living Room: Off"]')).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(tile).toHaveCount(0);
  await expect(card.getByText("4 on")).toBeVisible();
});

// 0.153.0: this device's favourites, starred in a light's drawer, are the
// card's in place of the lights that are on — on or off.
test("with favourites starred, the Lights card shows them, on or off, in place of the lights that are on", async ({ page, request }) => {
  await quietHouse(request);
  await page.goto("/home");
  const card = page.locator('[data-card="lights"]');
  const labels = () => card.locator("[data-light-entry]").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
  await expect(card.getByText("5 on")).toBeVisible();

  // Starred from the card's own drawer: the card is that light alone now.
  const tile = card.getByRole("button", { name: /^Living Room: / });
  await splashGone(page);
  await tile.scrollIntoViewIfNeeded();
  const box = (await tile.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Favorite" }).click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect.poll(labels).toEqual(["Living Room: 80%"]);
  await expect(card.getByText("1 on")).toBeVisible();
  // The title's bulb lit while one of the card's lights is on (0.154.0).
  const icon = card.locator(".chakra-card__header svg").first();
  await expect(icon).toHaveCSS("color", "rgb(234, 179, 8)");

  // And one that is off, starred on /lights (this device's list, kept in
  // its storage): it shows here off, and stays when turned on and off.
  await page.evaluate(() =>
    localStorage.setItem("light-favorites", JSON.stringify(["light.living_room", "light.backyard"])),
  );
  await page.reload();
  await expect.poll(labels).toEqual(["Backyard: Off", "Living Room: 80%"]);
  await card.getByRole("button", { name: "Backyard: Off" }).click();
  await expect(card.getByRole("button", { name: /^Backyard: / })).toHaveAttribute("aria-label", "Backyard: 100%");
  await expect(card.getByText("2 on")).toBeVisible();

  // All off is the card's: its two off, the other lights on as they were.
  await card.getByRole("button", { name: "Turn off all lights" }).click();
  await expect.poll(labels).toEqual(["Backyard: Off", "Living Room: Off"]);
  await expect(card.getByText(/\d+ on/)).toHaveCount(0);
  await expect(icon).not.toHaveCSS("color", "rgb(234, 179, 8)");
  await page.goto("/lights");
  await expect(page.locator("[data-light-entry][aria-pressed=true]")).toHaveCount(4);
});

test("the navigation reaches every main page", async ({ page }) => {
  await page.goto("/home");
  for (const [label, path] of [
    ["Lights", "/lights"],
    ["Climate", "/climate"],
    ["Settings", "/control"],
  ] as const) {
    await page.getByRole("tab", { name: label }).first().click();
    // A page with tabs lands on its first one (0.138): /control/views on a phone.
    await expect(page).toHaveURL(new RegExp(`${path}(/[a-z]+)?$`));
  }
});

type CardBox = { id: string; left: number; right: number; top: number; bottom: number };

/** Every card on the page and its box, in the grid's own pixels. */
const cardBoxes = (page: Page): Promise<CardBox[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".home-card")]
      .filter((el) => el.offsetHeight > 0)
      .map((el) => ({
        id: el.dataset.card ?? "",
        left: el.offsetLeft,
        right: el.offsetLeft + el.offsetWidth,
        top: el.offsetTop,
        bottom: el.offsetTop + el.offsetHeight,
      })),
  );

/** The cards' boxes once nothing has moved for a moment (a collapse animates). */
async function settledCardBoxes(page: Page) {
  let last = await cardBoxes(page);
  for (;;) {
    await page.waitForTimeout(250);
    const next = await cardBoxes(page);
    if (JSON.stringify(next) === JSON.stringify(last)) return next;
    last = next;
  }
}

test("collapsing a card keeps every card in its column and moves only the cards under it", async ({ page, isMobile }) => {
  // The packing alone, every card whole: a desktop window too short to be
  // held to the screen (HOME_FIT_QUERY), so the board scrolls as it used to.
  // Where it is held (0.171.0), a card that folds also gives its room to the
  // cards cut short under it — fit.spec's.
  if (!isMobile) await page.setViewportSize({ width: 1920, height: 540 });
  await page.goto("/home");
  await expect(page.getByText("Heating to 70°")).toBeVisible();
  await expect(page.getByText("Solar covered today")).toBeVisible();
  await expect(page.locator(".home-card[data-fit-cut]")).toHaveCount(0);
  const before = await settledCardBoxes(page);
  const climate = before.find((b) => b.id === "climate");
  if (!climate) throw new Error("no climate card on the page");

  // The card's title is its collapse trigger; its name carries the rooms'
  // temperature range after the title (0.131).
  await page.getByRole("button", { name: /^Climate\b/ }).first().click();
  await expect(page.getByText("Heating to 70°")).toBeHidden();
  const after = await settledCardBoxes(page);

  // The same cards, each in the column it was in.
  expect(after.map((b) => [b.id, b.left, b.right])).toEqual(
    before.map((b) => [b.id, b.left, b.right]),
  );
  const collapsed = after.find((b) => b.id === "climate")!;
  const shorter = climate.bottom - climate.top - (collapsed.bottom - collapsed.top);
  expect(shorter).toBeGreaterThan(0);

  for (const was of before) {
    const now = after.find((b) => b.id === was.id)!;
    const below = was.top >= climate.bottom;
    const within = was.left >= climate.left && was.right <= climate.right;
    const beside = was.right <= climate.left || was.left >= climate.right;
    if (below && within) {
      // Directly under it, in its columns: up by what the card lost (the
      // grid's 2px rows round it).
      expect(Math.abs(was.top - now.top - shorter)).toBeLessThanOrEqual(2);
    } else if (!below || beside) {
      // Above it, or in other columns: where it was. (No card here is wider
      // than its columns; one under both columns could carry its own up.)
      expect(now.top).toBe(was.top);
    } else {
      expect(now.top).toBeLessThanOrEqual(was.top);
    }
  }
});

test("a card casts the drop shadow the side navigation does", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone has the bottom bar, not the rail");
  await page.goto("/home");
  await expect(page.getByText("Solar covered today")).toBeVisible();
  const shadows = await page.evaluate(() => {
    const shadowOf = (el: Element | null) => el && getComputedStyle(el).boxShadow;
    return {
      rail: shadowOf(document.querySelector('[data-nav="rail"]')),
      card: shadowOf(document.querySelector('[data-card="energy"] > .home-card-body > *')),
    };
  });
  // Chromium reports it in color(srgb …) form; it is a shadow, and the same one.
  expect(shadows.rail).not.toBe("none");
  expect(shadows.card).toBe(shadows.rail);
});

// 0.139: the order a drag left is the order saved. The drop fired before
// React had committed the last move, so a card dragged across in one move
// showed in its new place and was saved in its old one — Done put it back.
test("a card dragged while arranging stays where it was dropped, through Done and a reload", async ({ page, isMobile }) => {
  test.skip(isMobile, "a phone's one column has no sideways drag");
  await page.goto("/home");
  const slots = page.locator("[data-card]");
  // The first card showing: the weather alerts' slot is above it, empty on a
  // day with none.
  const shown = page.locator("[data-card]:visible");
  await expect(shown.first()).toBeVisible();
  // The mouse, unlike a click, doesn't wait for the launch splash to leave.
  await splashGone(page);
  const order = () => slots.evaluateAll((els) => els.filter((el) => (el as HTMLElement).offsetHeight > 0).map((el) => el.getAttribute("data-card")));
  const before = await order();
  expect(before.length).toBeGreaterThan(2);
  const [first, second] = before;
  // While arranging, cards with nothing to show stand in too; the order of
  // the cards that were on the page is what's compared.
  const placed = async () => (await order()).filter((id) => before.includes(id));
  const a = page.locator(`[data-card="${first}"]`);
  const b = page.locator(`[data-card="${second}"]`);
  // Press and hold enters arranging.
  const ab = (await a.boundingBox())!;
  await page.mouse.move(ab.x + ab.width / 2, ab.y + 40);
  await page.mouse.down();
  await page.waitForTimeout(800);
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "Done" })).toBeVisible();
  // What a card wears while arranging has a button's corner, a tile's small
  // one (0.169.1): the eye, the grip drawn opposite it — no button, but its
  // twin —, and the width picker with the box that casts its shadow.
  const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  const eye = a.getByRole("button", { name: /^Hide / });
  const corner = await eye.evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
  expect(parseFloat(corner)).toBeCloseTo(0.25 * rem, 1);
  await expect(a.locator("[data-drag-grip]")).toHaveCSS("border-radius", corner);
  const picker = a.getByRole("radiogroup", { name: / width$/ });
  await expect(picker).toHaveCSS("border-radius", corner);
  await expect(picker.locator("xpath=..")).toHaveCSS("border-radius", corner);
  // One drag: the first card onto the second, in one move. Both are measured
  // again: arranging puts the stand-ins on the board, the weather alerts' at
  // its top, so every card has moved down.
  const held = (await a.boundingBox())!;
  const bb = (await b.boundingBox())!;
  await page.mouse.move(held.x + held.width / 2, held.y + 40);
  await page.mouse.down();
  await page.mouse.move(held.x + held.width / 2 + 10, held.y + 40);
  await page.mouse.move(bb.x + bb.width / 2, bb.y + 40, { steps: 3 });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await expect.poll(placed).toEqual([second, first, ...before.slice(2)]);
  // dnd-kit stops every click for 50 ms after a drop. No hand is that quick;
  // this test was, once it ran on a fast enough machine.
  await page.waitForTimeout(100);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: "Done" })).toHaveCount(0);
  expect(await placed()).toEqual([second, first, ...before.slice(2)]);
  await page.reload();
  await expect(shown.first()).toBeVisible();
  await expect.poll(placed).toEqual([second, first, ...before.slice(2)]);
  // Back as it was, for the specs after this one.
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("home-layout:")) localStorage.removeItem(k); });
});

// On a touch screen, while arranging, a swipe from a card didn't scroll the
// page: the cards under the screen were out of reach (0.192.1). Each card
// held every finger (`touch-action: none`, from 0.139); now the touch is the
// board's TouchSensor's, which picks a card up only after a short hold.
test("while arranging, a swipe from a card scrolls the page and a hold still drags the card", async ({ page, isMobile }) => {
  test.skip(!isMobile, "a desktop has no touch screen");
  await page.goto("/home");
  const slots = page.locator("[data-card]");
  const shown = page.locator("[data-card]:visible");
  await expect(shown.first()).toBeVisible();
  await splashGone(page);
  // A finger, by CDP: Playwright's touchscreen only taps.
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number, y?: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined || y === undefined ? [] : [{ x, y }] });
  // Press and hold enters arranging.
  const first = (await shown.first().boundingBox())!;
  await touch("touchStart", first.x + first.width / 2, first.y + 40);
  await page.waitForTimeout(900);
  await touch("touchEnd");
  await expect(page.getByRole("button", { name: "Done" })).toBeVisible();

  const room = page.locator("[data-page-room]");
  const scrolled = () => room.evaluate((el) => el.scrollTop);
  expect(await scrolled()).toBe(0);
  // Taller than the screen, or a swipe has nothing to show.
  expect(await room.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeGreaterThan(200);

  // A quick swipe up, begun on a card.
  const viewport = page.viewportSize()!;
  const x = viewport.width / 2;
  const from = viewport.height * 0.7;
  const to = viewport.height * 0.3;
  expect(await page.evaluate(([px, py]) => !!document.elementFromPoint(px, py)?.closest("[data-card]"), [x, from])).toBe(true);
  await touch("touchStart", x, from);
  for (let i = 1; i <= 12; i++) {
    await page.waitForTimeout(16);
    await touch("touchMove", x, from + ((to - from) * i) / 12);
  }
  // The finger rests before it lifts: a fling would still be scrolling the
  // page as it is put back below.
  await page.waitForTimeout(150);
  await touch("touchMove", x, to);
  await touch("touchEnd");
  await expect.poll(scrolled).toBeGreaterThan(100);
  await room.evaluate((el) => {
    el.scrollTop = 0;
  });
  await expect.poll(scrolled).toBe(0);

  // A hold, then a drag: the card goes with the finger and the page stays put.
  const order = () => slots.evaluateAll((els) => els.filter((el) => (el as HTMLElement).offsetHeight > 0).map((el) => el.getAttribute("data-card")));
  const before = await order();
  const [a, b, c] = before;
  const ab = (await page.locator(`[data-card="${a}"]`).boundingBox())!;
  const cb = (await page.locator(`[data-card="${c}"]`).boundingBox())!;
  const start = { x: ab.x + ab.width / 2, y: ab.y + 40 };
  // Clear of the screen's foot, where a drag scrolls the page by itself.
  const end = { x: cb.x + cb.width / 2, y: Math.min(cb.y + 40, viewport.height * 0.6) };
  await touch("touchStart", start.x, start.y);
  await page.waitForTimeout(60);
  // The drift a real finger has inside the hold.
  await touch("touchMove", start.x, start.y + 2);
  await page.waitForTimeout(300);
  for (let i = 1; i <= 15; i++) {
    await page.waitForTimeout(30);
    await touch("touchMove", start.x + ((end.x - start.x) * i) / 15, start.y + ((end.y - start.y) * i) / 15);
  }
  await page.waitForTimeout(300);
  expect(await scrolled()).toBe(0);
  await expect(page.locator("[data-dragging]")).toHaveCount(1);
  await touch("touchEnd");
  await expect.poll(order).toEqual([b, c, a, ...before.slice(3)]);
  await cdp.detach();
  // dnd-kit stops every click for 50 ms after a drop.
  await page.waitForTimeout(100);
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: "Done" })).toHaveCount(0);
  // Back as it was, for the specs after this one.
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("home-layout:")) localStorage.removeItem(k); });
});

test("a phone's weather card centres its icon on the temperature, the high and low under both from the left", async ({ page, isMobile }) => {
  // 0.159.1, the user: "Center the weather icon with the temp, and push the
  // high and low to the left". The icon sat centred on the temperature and
  // the high and low together, so below the number, and the high and low
  // were indented under the temperature.
  test.skip(!isMobile, "a desktop's first card is the forecast card");
  await page.goto("/home");
  await splashGone(page);
  const card = page.locator('[data-card="header"]');
  const icon = card.locator("[data-weather-icon]");
  const temperature = card.locator("[data-weather-temperature]");
  const highLow = card.getByText(/^H \d+° · L \d+°$/);
  await expect(highLow).toBeVisible();
  // Polled: the page's scale-in draws every box a little short and off until
  // it ends.
  await expect
    .poll(async () => {
      const [i, t, h] = await Promise.all([icon, temperature, highLow].map(async (l) => (await l.boundingBox())!));
      return {
        iconCentred: Math.abs(i.y + i.height / 2 - (t.y + t.height / 2)) <= 1,
        highLowFromTheLeft: Math.abs(h.x - i.x) <= 1,
        highLowUnderBoth: h.y >= Math.max(i.y + i.height, t.y + t.height) - 1,
      };
    })
    .toEqual({ iconCentred: true, highLowFromTheLeft: true, highLowUnderBoth: true });
});
