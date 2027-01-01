import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { APP_URL } from "./ports";
import { appUp, PAGES, quietHouse, resetStub, settled, splashGone, stub, sweepTimeout } from "./helpers";

// Jurassic Park, the palette whose components are drawn their own way
// (lib/skins): its page, a card's face, square corners, its fonts, and the
// Theme row with it and no Slate. Worn as a remote's own colours, so nothing
// is sent to the server and every other spec keeps its Gray.

type Skin = "jurassic";
type Mode = "dark" | "bright";

/** This browser as a remote wearing its own colours and mode. */
async function wear(page: Page, palette: string, mode: Mode = "dark") {
  await page.evaluate(
    ([palette, mode]) => {
      localStorage.setItem("device-mode", "controller");
      localStorage.setItem("local-theme-palette", palette);
      localStorage.setItem("local-theme-mode", mode);
    },
    [palette, mode],
  );
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme-mode", mode);
  await appUp(page);
}

const CARD = ".chakra-card__root";

const look = (page: Page) =>
  page.evaluate((card) => {
    const root = getComputedStyle(document.documentElement);
    const node = document.querySelector(card)!;
    const cs = getComputedStyle(node);
    const tile = document.querySelector("[data-light-entry]");
    return {
      page: root.backgroundColor,
      face: cs.backgroundColor,
      ink: cs.color,
      corner: cs.borderTopLeftRadius,
      tileCorner: tile && getComputedStyle(tile).borderTopLeftRadius,
      edges: [cs.borderTopColor, cs.borderBottomColor],
      shadow: cs.boxShadow,
      body: getComputedStyle(document.body).fontFamily,
      display: root.getPropertyValue("--display-font").trim(),
    };
  }, CARD);

/** Whether the family's files have been fetched and can be drawn with. */
const loaded = (page: Page, family: string) =>
  page.evaluate(async (family) => {
    await document.fonts.load(`16px "${family}"`);
    return [...document.fonts].some((f) => f.family.replace(/"/g, "") === family && f.status === "loaded");
  }, family);

/** The woff2 files the page has fetched. */
const fontFiles = (page: Page) =>
  page.evaluate(() =>
    performance
      .getEntriesByType("resource")
      .map((e) => new URL(e.name).pathname)
      .filter((path) => path.endsWith(".woff2")),
  );

const WANT: Record<Skin, Record<Mode, { page: string; face: string; ink: string }>> = {
  jurassic: {
    dark: { page: "rgb(141, 141, 141)", face: "rgb(154, 154, 154)", ink: "rgb(0, 0, 0)" },
    bright: { page: "rgb(169, 169, 169)", face: "rgb(181, 181, 181)", ink: "rgb(0, 0, 0)" },
  },
};

test.beforeEach(async ({ request, page }) => {
  await resetStub(request);
  await page.goto("/home");
  await settled(page);
});

for (const palette of ["jurassic"] as const)
  for (const mode of ["dark", "bright"] as const)
    test(`${palette} by ${mode}: its page, its cards, square corners, its fonts`, async ({ page }) => {
      await wear(page, palette, mode);
      await expect(page.locator("html")).toHaveAttribute("data-palette", palette);
      await settled(page);
      const want = WANT[palette][mode];
      await expect.poll(async () => (await look(page)).face).toBe(want.face);
      const drawn = await look(page);
      expect(drawn.page).toBe(want.page);
      expect(drawn.ink).toBe(want.ink);
      expect(drawn.corner).toBe("0px");
      expect(drawn.tileCorner).toBe("0px");
      // A bevel: light along the top, dark along the foot.
      expect(drawn.edges[0]).not.toBe(drawn.edges[1]);
      expect(drawn.shadow).toContain("inset");
      expect(drawn.body).toContain("Arimo");
      expect(drawn.display).toContain("Arimo");
      expect(await loaded(page, "Arimo")).toBe(true);
      await expect(page.locator("[data-wallpaper]")).toHaveCount(0);
    });

test("a skin's fonts are fetched only where it is worn", async ({ page }) => {
  await wear(page, "gray");
  await settled(page);
  expect(await fontFiles(page)).toEqual([]);
  await wear(page, "jurassic");
  await expect.poll(async () => (await fontFiles(page)).join()).toContain("arimo");
});

test("the Theme row offers three, the skin last, and no Slate", async ({ page }) => {
  await wear(page, "gray");
  await page.goto("/control/device");
  const row = page.getByRole("radiogroup", { name: "Theme" });
  await expect(row.locator("[data-palette-swatch]")).toHaveCount(3);
  await expect(row.locator("[data-palette-label]")).toHaveText([
    "Gray",
    "Apple Home",
    "Jurassic Park",
  ]);
  await expect(row.getByText("Slate")).toHaveCount(0);
  // One row, inside its card.
  const fits = await row.evaluate((el) => {
    const card = el.closest(".chakra-card__root")!.getBoundingClientRect();
    const items = [...el.querySelectorAll("[data-part=item]")].map((i) => i.getBoundingClientRect());
    return {
      rows: new Set(items.map((i) => Math.round(i.top))).size,
      inside: items.every((i) => i.left >= card.left - 0.5 && i.right <= card.right + 0.5),
    };
  });
  expect(fits).toEqual({ rows: 1, inside: true });
  await row.getByText("Jurassic Park", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "jurassic");
});

// --- Jurassic Park's chassis: the things every page is made of -------------

/** An element's computed style, or a pseudo-element's: the named properties. */
const css = (el: Locator, props: string[], pseudo?: string) =>
  el.evaluate(
    (node, [props, pseudo]) => {
      const cs = getComputedStyle(node, pseudo ?? undefined);
      return Object.fromEntries((props as string[]).map((p) => [p, cs.getPropertyValue(p)]));
    },
    [props, pseudo ?? null] as const,
  );

const BLACK = "rgb(0, 0, 0)";
const WHITE = "rgb(255, 255, 255)";
const PAPER = "rgb(252, 252, 252)";
const SAGE = "rgb(156, 168, 156)";
const RED = "rgb(201, 37, 28)";
const GREEN = "rgb(31, 125, 56)";

/** A page of this device's in Jurassic Park, settled. */
async function jurassic(page: Page, path: string, mode: Mode = "dark") {
  await wear(page, "jurassic", mode);
  await page.goto(path);
  await settled(page);
}

/** A grey's lightness. */
const lightness = (rgb: string) => Number(rgb.match(/\d+/)![0]);

for (const mode of ["dark", "bright"] as const)
  test(`Jurassic Park by ${mode}: a card is an engraved tab with its menu box over a pane`, async ({ page }) => {
    await jurassic(page, "/climate", mode);
    const card = page.locator(CARD).first();
    const heading = card.getByRole("heading", { name: "Climate" });
    expect(await css(heading, ["font-family", "text-transform"])).toMatchObject({
      "font-family": expect.stringContaining("Archivo Black"),
      "text-transform": "uppercase",
    });
    const tab = heading.locator("xpath=..");
    expect(await css(tab, ["content", "width", "border-top-width"], "::after")).toMatchObject({
      content: '""',
      width: expect.stringMatching(/px$/),
      "border-top-width": "1px",
    });
    // The section's icon isn't drawn, and the tab hugs its words.
    await expect(tab.locator("svg").first()).toBeHidden();
    expect((await tab.boundingBox())!.width).toBeLessThan((await card.boundingBox())!.width / 2 + 40);
    const body = page.locator(".chakra-card__body").first();
    const want = mode === "dark" ? { "background-color": BLACK, color: WHITE } : { "background-color": PAPER, color: BLACK };
    await expect.poll(() => css(body, ["background-color", "color"])).toEqual(want);
  });

test("Jurassic Park: a button is sage, bevelled, engraved; held, darker with the bevel turned over", async ({ page }) => {
  await jurassic(page, "/lights");
  const button = page.getByRole("button", { name: "Turn off all lights" }).first();
  const face = () =>
    css(button, ["background-color", "color", "border-top-color", "border-bottom-color", "font-family", "text-transform"]);
  expect(await face()).toMatchObject({
    "background-color": SAGE,
    color: "rgb(27, 36, 27)",
    "border-top-color": "rgb(214, 223, 210)",
    "border-bottom-color": "rgb(79, 86, 75)",
    "font-family": expect.stringContaining("Archivo Black"),
    "text-transform": "uppercase",
  });
  await button.scrollIntoViewIfNeeded();
  const box = (await button.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(button).toHaveAttribute("data-pressing", "");
  await expect.poll(face).toMatchObject({
    "background-color": "rgb(124, 134, 118)",
    color: "rgb(12, 20, 12)",
    "border-top-color": "rgb(79, 86, 75)",
    "border-bottom-color": "rgb(214, 223, 210)",
  });
  await page.mouse.move(0, 0);
  await page.mouse.up();
});

test("Jurassic Park: status chips are red and green with white words, a gray badge a black label", async ({ page, request }) => {
  // Drawing from the grid: the Energy page says Importing, in red.
  await jurassic(page, "/energy");
  const chip = (text: string) => page.locator(".chakra-badge", { hasText: text }).first();
  await expect.poll(() => css(chip("Importing"), ["background-color", "color", "font-style", "text-transform", "border-top-left-radius"])).toEqual({
    "background-color": RED,
    color: WHITE,
    "font-style": "italic",
    "text-transform": "uppercase",
    "border-top-left-radius": "0px",
  });
  await stub(request, "/_stub/state", { entity_id: "sensor.envoy_482518016321_current_power_production", state: "3.1" });
  await expect.poll(() => css(chip("Exporting"), ["background-color", "color"])).toEqual({
    "background-color": GREEN,
    color: WHITE,
  });
  await page.goto("/control/device");
  await settled(page);
  await expect.poll(() => css(chip("Up to date"), ["background-color", "color", "text-transform"])).toEqual({
    "background-color": BLACK,
    color: WHITE,
    "text-transform": "none",
  });
});

test("Jurassic Park: the selected tab and segment are lighter than the others", async ({ page }) => {
  await jurassic(page, "/energy");
  const solar = page.getByRole("tab", { name: "Solar" });
  const circuits = page.getByRole("tab", { name: "Circuits" });
  await expect(solar).toHaveAttribute("aria-selected", "true");
  const tabLook = (el: Locator) => css(el, ["background-color", "color", "text-transform", "font-family"]);
  const on = await tabLook(solar);
  const off = await tabLook(circuits);
  expect(lightness(on["background-color"])).toBeGreaterThan(lightness(off["background-color"]));
  expect(on.color).toBe(WHITE);
  expect(off["text-transform"]).toBe("uppercase");
  expect(off["font-family"]).toContain("Archivo Black");

  await page.goto("/control/device");
  await settled(page);
  const items = page.getByRole("radiogroup", { name: "Appearance" }).locator("[data-part=item]");
  await items.filter({ hasText: "Dark" }).click();
  const chosen = await css(items.filter({ hasText: "Dark" }), ["background-color", "color"]);
  const other = await css(items.filter({ hasText: "Bright" }), ["background-color", "color"]);
  expect(lightness(chosen["background-color"])).toBeGreaterThan(lightness(other["background-color"]));
  expect(chosen.color).toBe(WHITE);
  // The Theme row is swatches, the chosen name white on black.
  const name = page.getByRole("radiogroup", { name: "Theme" }).locator("[data-palette-name]", { hasText: "Jurassic Park" });
  // The night's pane is black, so there it is turned over: black on white.
  expect(await css(name, ["background-color", "color"])).toEqual({ "background-color": WHITE, color: BLACK });
});

test("Jurassic Park: a switch is ON | OFF, the side that is on held down", async ({ page }) => {
  await jurassic(page, "/control/device");
  const control = page.locator("[data-advanced-switch] [data-part=control], [data-advanced-switch][data-part=control]").first();
  await expect(control).toHaveAttribute("data-state", "checked");
  const cell = (pseudo: string) => css(control, ["content", "background-color"], pseudo);
  expect(await cell("::before")).toEqual({ content: '"ON" / ""', "background-color": "rgb(124, 134, 118)" });
  expect(await cell("::after")).toEqual({ content: '"OFF" / ""', "background-color": SAGE });
});

test("Jurassic Park: a sheet is a square raised panel with its title as a tab and a sage close button", async ({ page }) => {
  await jurassic(page, "/climate");
  await page.locator("[data-climate-tile], .chakra-card__body button, .chakra-card__body .chakra-card__root").first().click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  await expect.poll(() => css(sheet, ["background-color", "border-top-left-radius"])).toEqual({
    "background-color": "rgb(154, 154, 154)",
    "border-top-left-radius": "0px",
  });
  expect(await css(sheet.getByRole("heading").first(), ["text-transform", "font-family"])).toEqual({
    "text-transform": "uppercase",
    "font-family": expect.stringContaining("Archivo Black"),
  });
  const close = sheet.getByRole("button", { name: "Close" });
  expect(await css(close, ["background-color", "border-top-left-radius"])).toEqual({
    "background-color": SAGE,
    "border-top-left-radius": "0px",
  });
});

test("Jurassic Park: the header's name is the SCREEN field, its status icons wear lamps", async ({ page, isMobile }) => {
  await jurassic(page, "/home");
  const label = () => css(page.locator("[data-header-name]"), ["content", "display"], "::before");
  if (isMobile) expect((await label()).display).toBe("none");
  else expect(await label()).toEqual({ content: '"SCREEN" / ""', display: "flex" });
  const icon = page.locator("[data-header-status]").getByRole("button", { name: "Connected" });
  await expect(icon).toHaveAttribute("data-led", "ok");
  expect(await css(icon, ["background-color"])).toEqual({ "background-color": PAPER });
  expect(await css(icon, ["background-image", "border-top-left-radius"], "::before")).toMatchObject({
    "background-image": expect.stringContaining("radial-gradient"),
  });
});

test("Jurassic Park: the busiest phone header still keeps its buttons on the screen", async ({ page, request, isMobile }) => {
  test.skip(!isMobile, "the phone project's");
  for (const entity_id of [
    "binary_sensor.cloths_washer_clothes_washer_running",
    "binary_sensor.drier_dryer_running",
    "binary_sensor.dishwasher_running",
  ])
    await stub(request, "/_stub/state", { entity_id, state: "on" });
  await jurassic(page, "/home");
  const status = page.locator("[data-header-status]").getByRole("button");
  await expect(status).toHaveCount(6);
  const width = page.viewportSize()!.width;
  await expect
    .poll(() =>
      page.locator("[data-header] button:visible").evaluateAll(
        (buttons, width) => buttons.every((b) => b.getBoundingClientRect().left >= 0 && b.getBoundingClientRect().right <= width),
        width,
      ),
    )
    .toBe(true);
  // Crowded, a status icon's lamp is in its corner, the box no wider than a button.
  expect((await status.first().boundingBox())!.width).toBeLessThanOrEqual(33);
  expect(await css(status.first(), ["position"], "::before")).toEqual({ position: "absolute" });
});

test("Jurassic Park: the navigation is the SYS ICONS strip, the page on screen white on black", async ({ page, isMobile }) => {
  await jurassic(page, "/lights");
  const nav = page.locator("[data-nav]:visible");
  const strip = nav.getByRole("tablist");
  const label = await css(strip, ["content", "display"], "::before");
  if (isMobile) expect(label.display).toBe("none");
  else expect(label.content).toBe('"SYS ICONS" / ""');
  expect(await css(strip, ["background-color"])).toEqual({ "background-color": PAPER });
  const word = (name: string) => nav.getByRole("tab", { name }).locator("[data-nav-label]");
  expect(await css(word("Lights"), ["background-color", "color"])).toEqual({ "background-color": BLACK, color: WHITE });
  expect(await css(word("Home"), ["background-color", "color"])).toEqual({ "background-color": "rgba(0, 0, 0, 0)", color: BLACK });
});

test("Jurassic Park: a refusal's toast is a white row with a FAILED chip", async ({ page, request }) => {
  await stub(request, "/_stub/service", { fail: { "automation.living_room_movie_mode": "Automation is disabled" } });
  await jurassic(page, "/lights");
  await page.locator("[data-scene-entry]").filter({ hasText: /movie/i }).click();
  const toast = page.locator("[data-scope=toast][data-part=root]").first();
  await expect(toast).toBeVisible();
  await expect.poll(() => css(toast, ["content", "background-color"], "::before")).toEqual({
    content: '"FAILED" / ""',
    "background-color": RED,
  });
  expect(await css(toast, ["background-color", "color"])).toEqual({ "background-color": PAPER, color: BLACK });
  // The chip says it: the toaster's own icon (an svg with no class of the
  // recipe's) is put away.
  // (Its style, not toBeHidden: that waits, and passes once the toast has
  // gone by itself.)
  await expect(toast.locator(":scope > svg")).toHaveCount(1);
  await expect(toast.locator(":scope > svg")).toHaveCSS("display", "none", { timeout: 1000 });
});

/** Whether /home is held to the screen: fitted, nothing scrolling, no card past the board's foot. */
const fitted = (page: Page) =>
    page.evaluate(() => {
      const grid = document.querySelector(".home-board") as HTMLElement;
      const floor = grid.offsetTop + grid.offsetHeight - parseFloat(getComputedStyle(grid).paddingBottom);
      const cards = [...document.querySelectorAll<HTMLElement>(".home-card")].filter((c) => c.offsetHeight > 0);
      const around: Element[] = [document.scrollingElement as Element];
      for (let el = grid.parentElement; el; el = el.parentElement)
        if (/auto|scroll/.test(getComputedStyle(el).overflowY)) around.push(el);
      return {
        fits: grid.hasAttribute("data-fits"),
        scrolls: around.some((el) => el.scrollHeight > el.clientHeight + 1),
        over: cards.filter((c) => c.offsetTop + c.offsetHeight > floor + 1).length,
      };
    });

test("Jurassic Park: /home still fits a desktop's screen", async ({ page, request, isMobile }) => {
  test.skip(isMobile, "the desktop project's");
  await quietHouse(request);
  await jurassic(page, "/home");
  await splashGone(page);
  await expect.poll(() => fitted(page)).toEqual({ fits: true, scrolls: false, over: 0 });
});

// The theme's dialog recipe makes every modal a panel; the voice overlay,
// surfaceless, is not one.
test("Jurassic Park: the voice overlay keeps its clear face, and a tile is no panel", async ({ page }) => {
  await jurassic(page, "/climate");
  const tile = page.locator(".chakra-card__body .chakra-card__root").first();
  expect((await css(tile, ["box-shadow"]))["box-shadow"]).not.toContain("rgb(228, 228, 228)");
  await page.getByRole("button", { name: /Talk to/ }).click();
  const overlay = page.locator("[data-voice-overlay]");
  await expect(overlay).toBeVisible();
  expect(await css(overlay, ["background-color", "border-top-width"])).toEqual({
    "background-color": "rgba(0, 0, 0, 0)",
    "border-top-width": "0px",
  });
});

test("Jurassic Park: a menu is white paper in a frame, the page on screen white on black", async ({ page }) => {
  await jurassic(page, "/climate");
  await page.locator("[data-header-status]").getByRole("button", { name: "Connected" }).click();
  const menu = page.locator('[data-scope="popover"][data-part="content"][data-state="open"]');
  await expect.poll(() => css(menu, ["background-color", "color"])).toEqual({ "background-color": PAPER, color: BLACK });
  expect((await css(menu, ["box-shadow"]))["box-shadow"]).toContain("rgb(154, 154, 154)");
});

test("Jurassic Park: a link in a pane is the pane's white", async ({ page }) => {
  await jurassic(page, "/control/device");
  await page.getByRole("heading", { name: "Software" }).click();
  const link = page.getByRole("link", { name: /release on GitHub/ }).first();
  await expect.poll(async () => (await css(link, ["color"])).color).toBe(WHITE);
});

test("Jurassic Park: a heading in a card's contents, or in a sheet's title, is not a second tab", async ({ page }) => {
  await jurassic(page, "/home");
  const today = page.locator(".chakra-card__body [data-card-title]", { hasText: "Today" }).first();
  expect(await css(today, ["background-color", "border-top-width"])).toEqual({
    "background-color": "rgba(0, 0, 0, 0)",
    "border-top-width": "0px",
  });
  await page.locator("[data-header-buttons]").getByRole("button", { name: "Chat", exact: true }).click();
  const inner = page.getByRole("dialog").locator("h2 [data-card-title]");
  expect(await css(inner, ["background-color", "border-top-width"])).toEqual({
    "background-color": "rgba(0, 0, 0, 0)",
    "border-top-width": "0px",
  });
});

// --- The tiles, and what is inside the dialogs and sheets ------------------

/** WCAG's contrast of two `rgb()` colours. */
function contrast(a: string, b: string) {
  const lum = (rgb: string) => {
    const [r, g, bl] = rgb.match(/[\d.]+/g)!.slice(0, 3).map((v) => {
      const c = Number(v) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TAG_ON = "rgb(56, 113, 222)";
const TAG_OFF = "rgb(10, 10, 28)";
const HELD_ON = "rgb(37, 84, 174)";

const lightRow = (page: Page, name: string) => page.locator(`[data-light-entry][aria-label^="${name}: "]`);
/** The tag's colour: its inner shape, or the band that says how bright. */
const tagFill = (tile: Locator) =>
  tile.locator("[data-tile-tag]").evaluate((el) => {
    const cs = getComputedStyle(el, "::before");
    return `${cs.backgroundColor} ${cs.backgroundImage}`;
  });
const led = (tile: Locator) => css(tile, ["background-image"], "::before").then((s) => s["background-image"]);
const LED_GREEN = /rgb\(70, 194, 70\)/;
const LED_RED = /rgb\(220, 69, 46\)/;
const LED_OFF = /rgb\(59, 29, 25\)/;

for (const mode of ["dark", "bright"] as const)
  test(`Jurassic Park by ${mode}: a light is a lamp beside an arrow tag, blue on and navy off`, async ({ page }) => {
    await jurassic(page, "/lights", mode);
    const on = page.locator('[data-light-entry][aria-pressed="true"]').first();
    const off = page.locator('[data-light-entry][aria-pressed="false"]').first();
    await expect.poll(() => tagFill(on)).toContain(TAG_ON);
    await expect.poll(() => tagFill(off)).toContain(TAG_OFF);
    expect(await led(on)).toMatch(LED_GREEN);
    expect(await led(off)).toMatch(LED_OFF);
    expect((await css(on.locator("[data-tile-tag]"), ["clip-path"]))["clip-path"]).toContain("polygon");
    const name = on.locator("[data-tile-name]");
    const words = await css(name, ["color", "font-style", "text-transform"]);
    expect(words).toEqual({ color: WHITE, "font-style": "italic", "text-transform": "uppercase" });
    expect(contrast(words.color, TAG_ON)).toBeGreaterThanOrEqual(4.5);
    // The status is at the tag's right end, on the name's line.
    const a = (await name.boundingBox())!;
    const b = (await on.locator("[data-tile-status]").boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(a.x + a.width - 1);
    expect(b.y + b.height / 2).toBeGreaterThan(a.y);
    expect(b.y + b.height / 2).toBeLessThan(a.y + a.height);
  });

test("Jurassic Park: a held light's tag is a darker blue", async ({ page }) => {
  await jurassic(page, "/lights");
  const on = page.locator('[data-light-entry][aria-pressed="true"]').first();
  await on.scrollIntoViewIfNeeded();
  const box = (await on.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(on).toHaveAttribute("data-pressing", "");
  await expect.poll(() => tagFill(on)).toContain(HELD_ON);
  await page.mouse.move(1, 1);
  await page.mouse.up();
});

test("Jurassic Park: a fan is the same row, lit or not, and a scene's lamp waits unlit", async ({ page, request }) => {
  await jurassic(page, "/home");
  const fan = (name: RegExp) => page.getByRole("button", { name }).first();
  const on = fan(/^Living Room Ceiling Fan: 50%/);
  const off = fan(/^Guest Room Fan: off/);
  await expect.poll(() => tagFill(on)).toContain(TAG_ON);
  await expect.poll(() => tagFill(off)).toContain(TAG_OFF);
  expect(await led(on)).toMatch(LED_GREEN);
  expect(await led(off)).toMatch(LED_OFF);
  await expect(on.locator("[data-spinning]")).toHaveCount(1);
  await page.goto("/lights");
  await settled(page);
  const scene = page.locator("[data-scene-entry]").first();
  await expect.poll(() => tagFill(scene)).toContain(TAG_OFF);
  expect(await led(scene)).toMatch(LED_OFF);
  await stub(request, "/_stub/service", { delay_ms: 1500 });
  await scene.click();
  await expect(scene).toHaveAttribute("data-scene-phase", "running");
  expect(await led(scene)).toMatch(LED_RED);
  await expect(scene).toHaveAttribute("data-scene-phase", "done");
  expect(await led(scene)).toMatch(LED_GREEN);
});

test("Jurassic Park: a thermostat is an outlined box with a label, a readout pill and a chip", async ({ page }) => {
  await jurassic(page, "/home");
  const heating = page.getByRole("button", { name: /^1st Floor: .*Heating to/ });
  await expect
    .poll(() => css(heating, ["border-top-width", "border-top-color", "background-color", "box-shadow"]))
    .toEqual({ "border-top-width": "2px", "border-top-color": WHITE, "background-color": "rgba(0, 0, 0, 0)", "box-shadow": "none" });
  expect(await css(heating.locator(".chakra-stat__label"), ["background-color", "color", "font-style"])).toEqual({
    "background-color": PAPER,
    color: BLACK,
    "font-style": "italic",
  });
  const readout = heating.locator("[data-readout]");
  expect(await css(readout, ["background-color", "color", "border-top-width"])).toEqual({
    "background-color": BLACK,
    color: WHITE,
    "border-top-width": "2px",
  });
  expect(parseFloat((await css(readout, ["border-top-left-radius"]))["border-top-left-radius"])).toBeGreaterThan(20);
  const chip = heating.locator("[data-chip]");
  await expect(chip).toHaveText("Heating");
  expect(await css(chip, ["background-color", "color", "text-transform"])).toEqual({
    "background-color": RED,
    color: WHITE,
    "text-transform": "uppercase",
  });
  const off = page.getByRole("button", { name: /^2nd Floor: .*Off/ });
  await expect.poll(async () => (await css(off, ["border-top-color"]))["border-top-color"]).toBe("rgb(106, 106, 106)");
  expect(await css(off.locator(".chakra-badge"), ["background-color", "text-transform"])).toEqual({
    "background-color": "rgb(92, 92, 92)",
    "text-transform": "uppercase",
  });
});

for (const mode of ["dark", "bright"] as const)
  test(`Jurassic Park by ${mode}: the thermostat's dial is ticks in a pane with a red marker`, async ({ page }) => {
    await jurassic(page, "/climate", mode);
    await page.getByRole("button", { name: /^1st Floor: / }).click();
    const sheet = page.getByRole("dialog");
    const dial = sheet.locator("[data-dial]");
    await expect.poll(async () => (await css(dial, ["background-color"]))["background-color"]).toBe(mode === "dark" ? BLACK : PAPER);
    expect((await css(sheet.locator("[data-dial-face]"), ["border-top-left-radius", "box-shadow"]))).toEqual({
      "border-top-left-radius": "0px",
      "box-shadow": "none",
    });
    const marker = sheet.locator("[data-dial-triangle]");
    await expect(marker).toBeVisible();
    expect(await css(marker, ["fill"])).toEqual({ fill: "rgb(212, 42, 32)" });
    const reading = await css(sheet.locator("[data-dial-reading]"), ["font-family", "font-style", "font-weight", "color"]);
    expect(reading["font-family"]).toContain("Arimo");
    expect(reading).toMatchObject({ "font-style": "italic", "font-weight": "700", color: mode === "dark" ? WHITE : BLACK });
    // The mode control stands on the pane, as its tabs.
    await settled(page);
    const tabs = (await sheet.getByRole("radiogroup", { name: "Mode" }).boundingBox())!;
    expect(tabs.y + tabs.height).toBeLessThanOrEqual((await dial.boundingBox())!.y + 1);
  });

test("Jurassic Park: a phone's Lights card holds its tiles one to a row", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the phone project's");
  await jurassic(page, "/home");
  const tiles = page.locator(".home-card [data-light-entry]");
  await expect(tiles.nth(1)).toBeVisible();
  const lefts = await tiles.evaluateAll((els) => new Set(els.map((el) => Math.round(el.getBoundingClientRect().left))).size);
  expect(lefts).toBe(1);
});

test("Jurassic Park: a light's sheet has a sage, square favourite button and square swatches", async ({ page }) => {
  await jurassic(page, "/lights");
  const tile = lightRow(page, "Living Room");
  await tile.first().scrollIntoViewIfNeeded();
  const box = (await tile.first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  await page.mouse.up();
  const star = sheet.getByRole("button", { name: "Favorite" });
  expect(await css(star, ["background-color", "border-top-left-radius"])).toEqual({
    "background-color": SAGE,
    "border-top-left-radius": "0px",
  });
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await css(star, ["color"])).color).toBe("rgb(240, 252, 96)");
});

test("Jurassic Park: the Stocks drawer is panes and square tracks", async ({ page }) => {
  await jurassic(page, "/stocks");
  await page.getByRole("button", { name: "Show AAPL detail" }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer.locator("[data-rating-bar]")).toBeVisible();
  expect(await css(drawer.getByRole("button", { name: "Close" }), ["background-color"])).toEqual({ "background-color": SAGE });
  const rounded = await drawer.evaluate((el) =>
    [...el.querySelectorAll("*")]
      .filter((node) => parseFloat(getComputedStyle(node).borderTopLeftRadius) > 0)
      .map((node) => `${node.tagName} ${node.className}`),
  );
  expect(rounded).toEqual([]);
  const track = drawer.locator("[data-stock-range-track]").first();
  expect(await css(track, ["background-color"])).toEqual({ "background-color": BLACK });
});

test("Jurassic Park: the chat is a pane, a question a white label box, its dots white", async ({ page, request }) => {
  await stub(request, "/_stub/assist", { delay_ms: 400 });
  await jurassic(page, "/climate");
  await page.locator("[data-header-buttons]").getByRole("button", { name: /^Chat/ }).click();
  const dialog = page.locator("[data-chat-dialog]");
  const log = dialog.getByRole("log");
  await expect.poll(async () => (await css(log, ["background-color"]))["background-color"]).toBe(BLACK);
  await dialog.locator("textarea").fill("Is the porch light on?");
  await dialog.locator("textarea").press("Enter");
  const question = dialog.locator('[data-chat-message="user"] > div');
  expect(await css(question, ["background-color", "color", "font-style"])).toEqual({
    "background-color": PAPER,
    color: BLACK,
    "font-style": "italic",
  });
  await expect(dialog.locator("[data-chat-typing]")).toBeVisible();
  expect(await css(dialog.locator("[data-chat-typing] > div").first(), ["background-color"])).toEqual({
    "background-color": WHITE,
  });
});

test("Jurassic Park: the weather sheet's wells are panes, its headings at the left", async ({ page }) => {
  await jurassic(page, "/home");
  await page.locator('[data-card="header"]').getByText(/^\d+°$/).first().click();
  const sheet = page.getByRole("dialog");
  const chart = sheet.locator('[data-weather-well="chart"]');
  await expect.poll(async () => (await css(chart, ["background-color"]))["background-color"]).toBe(BLACK);
  await settled(page);
  const heading = sheet.locator("[data-card-title]", { hasText: "Next hours" });
  await heading.scrollIntoViewIfNeeded();
  expect((await heading.boundingBox())!.x - (await chart.boundingBox())!.x).toBeLessThan(2);
});

// --- Home's cards: the title block, the alert, energy, the calendar ---------

const LEMON = "rgb(240, 252, 96)";

/** The computed `content` of a pseudo-element, without its empty alt text. */
const word = async (el: Locator, pseudo: string) => (await css(el, ["content"], pseudo)).content;

test("Jurassic Park: the wall's first card is a lemon title block, the clock white in the display font", async ({ browser, isMobile }) => {
  test.skip(isMobile, "the desktop project's, as a frame");
  const context = await browser.newContext({
    baseURL: APP_URL,
    viewport: { width: 1600, height: 2400 },
    screen: { width: 1600, height: 2400 },
    userAgent:
      "Mozilla/5.0 (Linux; Android 13; NXTPAPER 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
  });
  const page = await context.newPage();
  await page.goto("/home");
  await settled(page);
  await jurassic(page, "/home");
  const card = page.locator('[data-card="header"]');
  const block = card.locator("[data-title-block]");
  await expect.poll(() => css(block, ["background-color", "display"])).toEqual({ "background-color": LEMON, display: "grid" });
  expect(await word(block, "::before")).toBe('"OUTSIDE" / ""');
  expect(await word(block, "::after")).toBe('"MOON" / ""');
  const clock = block.locator('[data-tb="clock"]');
  const drawn = await css(clock, ["color", "font-family", "font-style", "background-color"]);
  expect(drawn).toMatchObject({ color: WHITE, "font-style": "italic", "background-color": BLACK });
  expect(drawn["font-family"]).toContain("Arimo");
  expect(await clock.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  const inside = (await block.boundingBox())!;
  const box = (await clock.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(inside.x);
  expect(box.x + box.width).toBeLessThanOrEqual(inside.x + inside.width);
  // The moon's box: its drawing and lit share, over the name and detail band.
  const moon = block.locator("[data-moon-lit]");
  expect(await word(moon, "::after")).toContain('%" / ""');
  expect((await moon.boundingBox())!.x).toBeGreaterThan(box.x + box.width - 1);
  await context.close();
});

test("Jurassic Park: a phone's weather card is the title block with the hours as black cells", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the phone project's");
  await jurassic(page, "/home");
  const block = page.locator('[data-card="header"] [data-title-block]');
  await expect.poll(async () => (await css(block, ["background-color"]))["background-color"]).toBe(LEMON);
  const cells = block.locator('[data-forecast="hourly"] [data-hour]');
  await expect(cells).toHaveCount(5);
  await expect(cells.last()).toBeVisible();
  expect(await css(cells.first(), ["background-color", "color"])).toEqual({ "background-color": BLACK, color: WHITE });
  const tops = await cells.evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().top))).size);
  expect(tops).toBe(1);
});

test("Jurassic Park: the song playing has a black box of its own in the title block", async ({ page, request }) => {
  await jurassic(page, "/home");
  await stub(request, "/_stub/state", {
    entity_id: "media_player.dining_room_2",
    state: "playing",
    attributes: { app_id: "com.apple.Music", source: "AirMusic", media_title: "Milord", media_artist: "Fred Mollin" },
  });
  const block = page.locator('[data-card="header"] [data-title-block]');
  const song = block.locator('[data-tb="song"]');
  await expect(song).toContainText("Milord · Fred Mollin");
  await expect.poll(async () => (await css(song, ["background-color"]))["background-color"]).toBe(BLACK);
  expect(await css(song.locator("[data-now-playing]"), ["background-color", "color", "border-top-width"])).toEqual({
    "background-color": "rgba(0, 0, 0, 0)",
    color: WHITE,
    "border-top-width": "0px",
  });
  // Inside the block's lemon, clear of the moon's boxes.
  const [inside, box, moon] = await Promise.all(
    [block, song, block.locator("[data-moon-name]")].map(async (el) => (await el.boundingBox())!),
  );
  expect(box.x).toBeGreaterThanOrEqual(inside.x);
  expect(box.x + box.width).toBeLessThanOrEqual(inside.x + inside.width);
  expect(box.y + box.height).toBeLessThanOrEqual(inside.y + inside.height);
  expect(box.y >= moon.y + moon.height || box.x >= moon.x + moon.width).toBe(true);
});

test("Jurassic Park: the other palettes' phone card has no hours", async ({ page, isMobile }) => {
  test.skip(!isMobile, "the phone project's");
  await wear(page, "gray");
  await expect(page.locator('[data-card="header"] [data-moon-line]')).toBeVisible();
  await expect(page.locator('[data-card="header"] [data-forecast]')).toHaveCount(0);
});

test("Jurassic Park: the energy flow is bare line art, lemon bands with a running trace, figures in pills", async ({ page }) => {
  await jurassic(page, "/energy");
  const flow = page.locator("[data-flow]").first();
  const node = flow.locator('[data-flow-part="solar"]');
  await expect.poll(() => css(node, ["background-color", "border-top-width"])).toEqual({
    "background-color": "rgba(0, 0, 0, 0)",
    "border-top-width": "0px",
  });
  await expect(flow.locator("[data-flow-ring]")).toBeHidden();
  const wave = flow.locator("[data-flow-wave]").first();
  expect(await css(wave, ["background-color"], "::before")).toEqual({ "background-color": LEMON });
  const trace = wave.locator("[data-flow-trace]");
  expect(await css(trace, ["background-image"])).toMatchObject({ "background-image": expect.stringContaining("d42a20") });
  await expect
    .poll(() => trace.evaluate((el) => el.getAnimations().map((a) => [a.playState, a.playbackRate > 0])))
    .toEqual([["running", true]]);
  const pill = flow.locator("[data-flow-value]").first();
  expect(await css(pill, ["background-color", "color", "border-top-width"])).toEqual({
    "background-color": BLACK,
    color: WHITE,
    "border-top-width": "2px",
  });
  expect(await css(flow.locator("[data-flow-label]").first(), ["background-color", "color"])).toEqual({
    "background-color": PAPER,
    color: BLACK,
  });
});

for (const mode of ["dark", "bright"] as const)
  test(`Jurassic Park by ${mode}: a calendar row is a green time chip and black words on paper`, async ({ page }) => {
    await jurassic(page, "/calendar", mode);
    const row = page.locator("[data-calendar-event]").first();
    const pane = row.locator("xpath=ancestor::*[@data-list-pane]");
    await expect.poll(async () => (await css(pane, ["background-color"]))["background-color"]).toBe(PAPER);
    expect(await css(row, ["background-color"])).toEqual({ "background-color": "rgba(0, 0, 0, 0)" });
    const time = row.locator("[data-event-time]");
    expect(await css(time, ["background-color", "color", "text-transform"])).toEqual({
      "background-color": GREEN,
      color: WHITE,
      "text-transform": "uppercase",
    });
    const name = row.locator("[data-event-name]");
    expect(await css(name, ["color", "font-style"])).toEqual({ color: BLACK, "font-style": "italic" });
    expect(await word(name, "::before")).toBe('"- " / ""');
    expect((await time.boundingBox())!.x).toBeLessThan((await name.boundingBox())!.x);
  });

test("Jurassic Park: an alert is a paper row with a red chip", async ({ page, request }) => {
  const samples = JSON.parse(readFileSync(new URL("../stub/nws-samples.json", import.meta.url), "utf-8"));
  const { onsetHours, endsHours, ...rest } = samples.highWind;
  const at = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
  const held = async () =>
    ((await (await request.get(`${APP_URL}/api/weather/alerts`)).json()) as { alerts: unknown[] }).alerts.length;
  await stub(request, "/_stub/nws", { alerts: [{ ...rest, onset: at(onsetHours), ends: at(endsHours), expires: at(endsHours) }] });
  try {
    await expect.poll(held).toBe(1);
    await jurassic(page, "/home");
    const alert = page.locator("[data-weather-alert]");
    const content = alert.locator(".chakra-alert__content");
    await expect.poll(async () => (await css(content, ["background-color"]))["background-color"]).toBe(PAPER);
    expect(await css(alert.locator(".chakra-alert__title"), ["background-color", "color", "font-style"])).toEqual({
      "background-color": RED,
      color: WHITE,
      "font-style": "italic",
    });
    await expect(alert.locator(".chakra-alert__indicator")).toBeHidden();
    expect(await css(alert.locator(".chakra-alert__description"), ["color"])).toEqual({ color: BLACK });
  } finally {
    await resetStub(request);
    await expect.poll(held).toBe(0);
  }
});

// --- Jurassic Park's forms and the rest of Chakra's parts -----------------

const FIELD_LOOK = [
  "background-color",
  "color",
  "border-top-color",
  "border-bottom-color",
  "border-top-left-radius",
];
// Sunk: dark along the top, light along the foot.
const FIELD = {
  "background-color": PAPER,
  color: BLACK,
  "border-top-color": "rgb(51, 51, 51)",
  "border-bottom-color": "rgb(238, 238, 238)",
  "border-top-left-radius": "0px",
};

for (const mode of ["dark", "bright"] as const)
  test(`Jurassic Park by ${mode}: a field is white paper sunk in, focused a black line and a lemon one`, async ({ page }) => {
    await jurassic(page, "/chat", mode);
    const field = page.getByRole("textbox", { name: "Message" });
    expect(await css(field, FIELD_LOOK)).toEqual(FIELD);
    await field.focus();
    expect(await css(field, ["outline-color", "outline-style", "outline-width", "border-top-color"])).toEqual({
      "outline-color": BLACK,
      "outline-style": "solid",
      "outline-width": "2px",
      "border-top-color": "rgb(51, 51, 51)",
    });
    expect((await css(field, ["box-shadow"]))["box-shadow"]).toMatch(new RegExp(`^${LEMON.replace(/[()]/g, "\\$&")} 0px 0px 0px`));
  });

test("Jurassic Park: a select is a white field with its arrow in a sage box", async ({ page, request }) => {
  await stub(request, "/_stub/state", { entity_id: "vacuum.roborock_q5_pro", state: "docked" });
  await jurassic(page, "/vacuum");
  const select = page.locator("[data-vacuum-rooms]");
  expect(await css(select, FIELD_LOOK)).toEqual(FIELD);
  const arrow = page.locator(".chakra-native-select__indicator");
  expect(await css(arrow, ["background-color", "border-top-color", "border-bottom-color"])).toEqual({
    "background-color": SAGE,
    "border-top-color": "rgb(214, 223, 210)",
    "border-bottom-color": "rgb(79, 86, 75)",
  });
  // The box is inside the field, at its right end.
  const [field, box] = [(await select.boundingBox())!, (await arrow.boundingBox())!];
  expect(box.x).toBeGreaterThan(field.x + field.width / 2);
  expect(box.x + box.width).toBeLessThanOrEqual(field.x + field.width);
  expect(box.height).toBeLessThan(field.height);
});

test("Jurassic Park: a button that stops something is red, not sage", async ({ page }) => {
  await jurassic(page, "/printer");
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  const stop = page.getByRole("button", { name: "Stop print" });
  await expect.poll(() => css(stop, ["background-color", "color", "border-top-left-radius"])).toEqual({
    "background-color": RED,
    color: WHITE,
    "border-top-left-radius": "0px",
  });
  // The other one stays a sage button.
  expect(await css(page.getByRole("button", { name: "Keep printing" }), ["background-color"])).toEqual({
    "background-color": SAGE,
  });
});

test.describe("while something is on its way", () => {
  // The routes are the test's to hold back.
  test.use({ serviceWorkers: "block" });

  test("Jurassic Park: a skeleton is a dark grey bar in the black pane", async ({ page }) => {
    await page.route("**/api/home/calendar/agenda**", () => {});
    await wear(page, "jurassic");
    await page.goto("/calendar");
    const bar = page.locator(".chakra-skeleton").first();
    await expect(bar).toBeVisible();
    expect(await css(bar, ["background-color", "border-top-left-radius"])).toEqual({
      "background-color": "rgb(61, 61, 61)",
      "border-top-left-radius": "0px",
    });
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });

  // The weather card's icon stands in as a circle everywhere else.
  test("Jurassic Park: a circle's skeleton is square too", async ({ page }) => {
    // Neither the route nor the socket says what the weather is.
    await page.route("**/api/home/weather**", () => {});
    await page.route("**/socket.io/**", () => {});
    await page.routeWebSocket("**/socket.io/**", () => {});
    await wear(page, "jurassic");
    // No weather kept from the last page either (lib/persistedQueries).
    await page.addInitScript(() => {
      for (const key of Object.keys(localStorage)) if (key.startsWith("query-cache:")) localStorage.removeItem(key);
    });
    await page.reload();
    const bars = page.locator(".home-board .chakra-skeleton");
    await expect.poll(() => bars.count()).toBeGreaterThan(2);
    await appUp(page);
    await expect
      .poll(async () => [...new Set(await bars.evaluateAll((els) => els.map((el) => getComputedStyle(el).borderTopLeftRadius)))])
      .toEqual(["0px"]);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  });
});

/**
 * Every box with a rounded corner, but for what is round by what it is: a
 * lamp, a readout's pill, a switch's or a progress bar's parts, a picture,
 * and a fan's wind (a drawing clipped to a ring, no box).
 */
const rounded = (page: Page) =>
  page.evaluate(() => {
    const ROUND = [
      ".chakra-status__indicator",
      "[data-readout]",
      "[data-flow-value]",
      "[data-printer-progress]",
      "[data-energy-share] > p",
      "[data-scope=switch]",
      "[data-scope=progress]",
      "[data-fan-gust]",
      "img",
      "video",
      "canvas",
      "iframe",
      "svg *",
    ].join(", ");
    const found: string[] = [];
    for (const el of document.querySelectorAll("body *")) {
      if (el.closest("#kept-screen, #splash") || el.matches(ROUND)) continue;
      const box = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (box.width < 2 || box.height < 2 || cs.visibility === "hidden") continue;
      const corners = [
        cs.borderTopLeftRadius,
        cs.borderTopRightRadius,
        cs.borderBottomRightRadius,
        cs.borderBottomLeftRadius,
      ];
      if (corners.some((c) => parseFloat(c) > 0))
        found.push(`${el.tagName} ${el.className} "${(el.textContent ?? "").trim().slice(0, 24)}" ${corners[0]}`);
    }
    return [...new Set(found)];
  });

test("Jurassic Park: nothing on any page has a rounded corner the theme shouldn't", async ({ page }) => {
  test.setTimeout(sweepTimeout(PAGES));
  await wear(page, "jurassic");
  const wrong: Record<string, string[]> = {};
  for (const path of PAGES) {
    await page.goto(path);
    await settled(page);
    const found = await rounded(page);
    if (found.length) wrong[path] = found;
  }
  expect(wrong).toEqual({});
});
