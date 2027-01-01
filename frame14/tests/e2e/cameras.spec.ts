import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { fingers, lightButtons, resetStub, settled, zoomOf, type Point } from "./helpers";

/** A camera's card, by its heading. */
const cameraCard = (page: Page, name: string) =>
  page.locator(".chakra-card__root").filter({ has: page.getByRole("heading", { name }) });

test.describe("the Cameras page", () => {
  test.beforeEach(async ({ request }) => {
    await resetStub(request);
  });

  test("the 3D printer's card carries the printer's icon and a Live badge once its stream is up", async ({ page }) => {
    await page.goto("/cameras");
    // The stub streams a short MJPEG for the A1's camera (tests/stub/stub-ha.mjs).
    const card = cameraCard(page, "3D printer");
    await expect(card).toBeVisible();
    await expect(card.getByText("Live")).toBeVisible();
    const icon = await card
      .getByRole("heading", { name: "3D printer" })
      .evaluate((h) => h.parentElement?.querySelector("svg") != null);
    expect(icon).toBe(true);
    // The other cameras keep theirs.
    await expect(page.getByRole("heading", { name: "Front Porch High" })).toBeVisible();
  });

  test("a camera goes full screen, with its room's lights as the header's buttons (0.144)", async ({ page }) => {
    await page.goto("/cameras");
    const card = cameraCard(page, "Front Porch High");
    await card.getByRole("button", { name: "Full screen" }).click();
    const dialog = page.getByRole("dialog", { name: "Front Porch High" });
    await expect(dialog).toBeVisible();
    // The whole screen, on every device (once its scale-in has played).
    const viewport = page.viewportSize()!;
    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        return box && [Math.round(box.width), Math.round(box.height)];
      })
      .toEqual([viewport.width, viewport.height]);
    // The picture, letterboxed on the black body; the card's well is empty meanwhile.
    await expect(dialog.locator("video, img").first()).toBeAttached();
    await expect(card.locator("video, img")).toHaveCount(0);

    // The stub puts the porch camera outside, with the yard and porch lights
    // (frame14.test.json's Outside room), alphabetical; the backyard's grill
    // icon as its tile has it.
    await expect.poll(() => lightButtons(dialog)).toEqual(["Backyard", "Front Porch", "Front Yard"]);
    const backyard = dialog.getByRole("button", { name: "Backyard" });
    await expect(backyard.locator('[data-mdi-icon="grill"]')).toHaveCount(1);
    await expect(backyard).toHaveAttribute("aria-pressed", "false");
    await backyard.click();
    await expect(backyard).toHaveAttribute("aria-pressed", "true");
    await expect(backyard).toHaveAttribute("aria-busy", "false");
    await backyard.click();
    await expect(backyard).toHaveAttribute("aria-pressed", "false");

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    // The card's picture comes back.
    await expect(card.locator("video, img").first()).toBeAttached();
  });

  test("a camera in no room has no lights to control from its full screen", async ({ page }) => {
    await page.goto("/cameras");
    await cameraCard(page, "Front Porch RTSP").getByRole("button", { name: "Full screen" }).click();
    const dialog = page.getByRole("dialog", { name: "Front Porch RTSP" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("group", { name: "Lights" })).toHaveCount(0);
    await expect(dialog.getByRole("button")).toHaveCount(1);
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
  });

  test("the printer's camera goes full screen with its chamber light in the header", async ({ page }) => {
    await page.goto("/cameras");
    const card = cameraCard(page, "3D printer");
    await expect(card.getByText("Live")).toBeVisible();
    await card.getByRole("button", { name: "Full screen" }).click();
    const dialog = page.getByRole("dialog", { name: "3D printer" });
    await expect(dialog).toBeVisible();
    // The stream moves to the full screen: its frame, then the Live badge there.
    await expect(dialog.getByRole("img", { name: "The printer's camera" })).toBeVisible();
    await expect(dialog.getByText("Live")).toBeVisible();
    await expect.poll(() => lightButtons(dialog)).toEqual(["A1 Chamber Light"]);
    const light = dialog.getByRole("button", { name: "A1 Chamber Light" });
    await expect(light).toHaveAttribute("aria-pressed", "false");
    await light.click();
    await expect(light).toHaveAttribute("aria-pressed", "true");
    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
    await expect(card.getByText("Live")).toBeVisible();
  });
});

// 0.196.0, the user: "Allow for pinch to zoom for camera views as well as the
// 3d printer camera view."
test.describe("zooming a camera's picture", () => {
  // The worker's own requests would pass `page.route` by.
  test.use({ serviceWorkers: "block" });

  let still: Buffer;
  let printer: Buffer;
  test.beforeAll(async () => {
    // Real pictures, since the stub's JPEG is a single pixel.
    const picture = (width: number, height: number) =>
      sharp({ create: { width, height, channels: 3, background: "#3366aa" } }).jpeg().toBuffer();
    still = await picture(1920, 1080);
    printer = await picture(1536, 1080);
  });

  test.beforeEach(async ({ page, request }) => {
    await resetStub(request);
    // No live stream: the stills start at once.
    await page.route("**/api/camera/hls*", (route) => route.fulfill({ status: 503 }));
    await page.route("**/api/camera/snapshot*", (route) => route.fulfill({ contentType: "image/jpeg", body: still }));
    await page.route("**/api/printer/camera/stream*", (route) =>
      route.fulfill({ contentType: "image/jpeg", body: printer }),
    );
    await page.goto("/cameras");
  });

  /** The zoom in `scope`, its picture in, brought to the middle of the screen. */
  async function ready(page: Page, scope: Locator) {
    const zoom = scope.locator("[data-pinch-zoom]");
    await expect.poll(() => zoom.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(1);
    await settled(page);
    await zoom.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const box = (await zoom.boundingBox())!;
    const at = (x: number, y: number): Point => [box.x + box.width * x, box.y + box.height * y];
    return { zoom, box, at, centre: at(0.5, 0.5) };
  }

  async function porch(page: Page) {
    const card = cameraCard(page, "Front Porch High");
    await expect(card.getByText("Stills")).toBeVisible();
    return { card, ...(await ready(page, card)) };
  }

  /** The zoom once the page has stopped moving (a swipe is flung on). */
  async function atRest(zoom: Locator) {
    let last = await zoomOf(zoom);
    await expect
      .poll(async () => {
        const before = last;
        last = await zoomOf(zoom);
        return Math.abs(last.scrolled - before.scrolled) + Math.abs(last.scale - before.scale);
      }, { intervals: [200] })
      .toBe(0);
    return last;
  }

  test.describe("with fingers", () => {
    test.skip(({ isMobile }) => !isMobile, "fingers are a phone's");

    test("two fingers enlarge the picture and one moves it; a swipe it can't use scrolls the page", async ({ page }) => {
      const { zoom, box, at, centre } = await porch(page);
      const hand = await fingers(page);
      const top = (await zoomOf(zoom)).scrolled;

      // Whole: one finger's swipe is the page's.
      await hand.drag(at(0.5, 0.8), at(0.5, 0.2));
      const swiped = await atRest(zoom);
      expect(swiped.scrolled).toBeGreaterThan(top + 20);
      expect(swiped.scale).toBeCloseTo(1, 2);
      await zoom.evaluate((el) => el.scrollIntoView({ block: "center" }));

      const before = await atRest(zoom);
      await hand.pinch(centre, 60, 180);
      const pinched = await atRest(zoom);
      expect(pinched.scale).toBeGreaterThan(2.6);
      expect(pinched.scale).toBeLessThan(3.4);
      expect(pinched.scrolled).toBe(before.scrolled);
      expect(await page.evaluate(() => window.visualViewport!.scale)).toBe(1);

      // One finger moves it as far as the finger goes, and it stays there.
      await hand.drag(centre, [centre[0] + 60, centre[1] + 30]);
      const moved = await atRest(zoom);
      expect(Math.abs(moved.x - pinched.x - 60)).toBeLessThan(3);
      expect(Math.abs(moved.y - pinched.y - 30)).toBeLessThan(3);
      await page.waitForTimeout(400);
      expect(await zoomOf(zoom)).toEqual(moved);

      // Places on the box as it lies now, brought back to the middle: a swipe
      // let go to the page flings it some way, never the same way twice.
      const again = async () => {
        await atRest(zoom);
        await zoom.evaluate((el) => el.scrollIntoView({ block: "center" }));
        const now = (await zoom.boundingBox())!;
        return (x: number, y: number): Point => [now.x + now.width * x, now.y + now.height * y];
      };

      // Dragged far, its edge stops at the box's: never black inside the card.
      for (let i = 0; i < 2; i++) {
        const on = await again();
        await hand.drag(on(0.5, 0.95), [on(0.5, 0)[0], on(0.5, 0)[1] - box.height]);
      }
      const edge = await atRest(zoom);
      expect(Math.abs(edge.y + edge.height - edge.boxHeight)).toBeLessThan(1.5);
      // And further that way is the page's.
      const there = await again();
      const level = (await zoomOf(zoom)).scrolled;
      await hand.drag(there(0.5, 0.8), there(0.5, 0.1));
      const on = await atRest(zoom);
      expect(on.scrolled).toBeGreaterThan(level + 20);
      expect(on.y).toBeCloseTo(edge.y, 0);

      // Together again: whole, and no smaller.
      await zoom.evaluate((el) => el.scrollIntoView({ block: "center" }));
      const back = (await zoom.boundingBox())!;
      await hand.pinch([back.x + back.width / 2, back.y + back.height / 2], 180, 20);
      const whole = await atRest(zoom);
      expect(whole.scale).toBeCloseTo(1, 2);
      expect(Math.abs(whole.x)).toBeLessThan(1);
      expect(Math.abs(whole.y)).toBeLessThan(1);
    });

    test("a double tap zooms in and out; two quick swipes don't", async ({ page }) => {
      const { zoom, at, centre } = await porch(page);
      const hand = await fingers(page);
      const doubleTap = async () => {
        await hand.tap(centre);
        await page.waitForTimeout(80);
        await hand.tap(centre);
      };
      await doubleTap();
      await expect.poll(async () => (await zoomOf(zoom)).scale).toBeCloseTo(2.5, 2);
      await page.waitForTimeout(400);
      await doubleTap();
      await expect.poll(async () => (await zoomOf(zoom)).scale).toBeCloseTo(1, 2);

      await page.waitForTimeout(400);
      await hand.drag(at(0.5, 0.7), at(0.5, 0.4), 3);
      await hand.drag(at(0.5, 0.7), at(0.5, 0.4), 3);
      expect((await atRest(zoom)).scale).toBeCloseTo(1, 2);
    });

    test("a new still keeps the last one up until it has come, and doesn't end a pinch", async ({ page }) => {
      const { zoom, centre } = await porch(page);
      // From here on a still is held back until the test lets it go.
      let letGo = () => {};
      const held = new Promise<void>((done) => (letGo = done));
      await page.route("**/api/camera/snapshot*", async (route) => {
        await held;
        await route.fulfill({ contentType: "image/jpeg", body: still });
      });
      const hand = await fingers(page);
      await hand.down(hand.pair(centre, 60)[0]);
      await hand.down(...hand.pair(centre, 60));
      await hand.spread(centre, 60, 100);
      // The next still's address is set, and its picture is still on the way.
      const img = zoom.locator("img");
      const arrived = () => img.evaluate((i: HTMLImageElement) => i.complete);
      const first = await img.getAttribute("src");
      await expect(img).not.toHaveAttribute("src", first!, { timeout: 10_000 });
      expect(await arrived()).toBe(false);
      // What is painted meanwhile is the last picture (blue), not the well's black.
      const shot = await page.screenshot({ clip: (await zoom.boundingBox())! });
      expect((await sharp(shot).stats()).channels[2].mean).toBeGreaterThan(120);
      // It comes under the fingers, and they go on.
      letGo();
      await expect.poll(arrived).toBe(true);
      const midway = (await zoomOf(zoom)).scale;
      await hand.spread(centre, 100, 180);
      expect((await zoomOf(zoom)).scale).toBeGreaterThan(midway + 0.8);
      await hand.up();
    });

    test("in the full screen the picture keeps its shape, and can't be lost in the black", async ({ page }) => {
      const { card } = await porch(page);
      await card.getByRole("button", { name: "Full screen" }).click();
      const dialog = page.getByRole("dialog", { name: "Front Porch High" });
      const { zoom, box, at, centre } = await ready(page, dialog);
      const opened = await zoomOf(zoom);
      expect(opened.scale).toBeCloseTo(1, 2);
      expect(opened.boxHeight).toBeGreaterThan(opened.boxWidth);
      expect(opened.width / opened.height).toBeCloseTo(16 / 9, 1);

      const hand = await fingers(page);
      await hand.pinch(centre, 60, 180);
      expect((await atRest(zoom)).scale).toBeGreaterThan(2.6);
      // Dragged far each way: across, it still covers the box; up and down,
      // where it is shorter than the box, it stays in the middle (or, taller, covers it).
      const held = async () => {
        const now = await atRest(zoom);
        for (const [start, size, room] of [
          [now.x, now.width, now.boxWidth],
          [now.y, now.height, now.boxHeight],
        ]) {
          if (size >= room) {
            expect(start).toBeLessThan(1.5);
            expect(start + size).toBeGreaterThan(room - 1.5);
          } else {
            expect(Math.abs(start + size / 2 - room / 2)).toBeLessThan(1.5);
          }
        }
      };
      for (const to of [
        [centre[0] + box.width, centre[1] + box.height],
        [centre[0] - box.width, centre[1] - box.height],
      ] as Point[]) {
        await hand.drag(at(0.5, 0.5), to);
        await hand.drag(at(0.5, 0.5), to);
        await held();
      }

      await dialog.getByRole("button", { name: "Close" }).click();
      await expect(dialog).toBeHidden();
      await card.getByRole("button", { name: "Full screen" }).click();
      const again = await ready(page, dialog);
      expect((await zoomOf(again.zoom)).scale).toBeCloseTo(1, 2);
    });

    test("the printer's camera zooms too, in its card and full screen", async ({ page }) => {
      const card = cameraCard(page, "3D printer");
      await expect(card.getByText("Live")).toBeVisible();
      const inCard = await ready(page, card);
      const hand = await fingers(page);
      await hand.pinch(inCard.centre, 60, 180);
      expect((await atRest(inCard.zoom)).scale).toBeGreaterThan(2.6);

      await card.getByRole("button", { name: "Full screen" }).click();
      const dialog = page.getByRole("dialog", { name: "3D printer" });
      const full = await ready(page, dialog);
      const opened = await zoomOf(full.zoom);
      expect(opened.scale).toBeCloseTo(1, 2);
      expect(opened.width / opened.height).toBeCloseTo(1536 / 1080, 1);
      await hand.pinch(full.centre, 60, 180);
      expect((await atRest(full.zoom)).scale).toBeGreaterThan(2.6);
    });
  });

  test("on a computer a trackpad's pinch zooms, a drag moves and a double click puts it back; a wheel scrolls", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "a mouse is a computer's");
    // As a remote: a frame's /cameras doesn't scroll.
    await page.addInitScript(() => localStorage.setItem("device-mode", "controller"));
    await page.reload();
    const { zoom, centre } = await porch(page);
    const top = (await zoomOf(zoom)).scrolled;
    await page.mouse.move(...centre);
    await page.mouse.wheel(0, 100);
    await expect.poll(async () => (await zoomOf(zoom)).scrolled).toBeGreaterThan(top);
    expect((await atRest(zoom)).scale).toBeCloseTo(1, 2);

    await zoom.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const box = (await zoom.boundingBox())!;
    const middle: Point = [box.x + box.width / 2, box.y + box.height / 2];
    // The picture itself is under the pointer, so the browser's own menu is its.
    expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, middle)).toBe("IMG");
    await page.mouse.move(...middle);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -100);
    await page.keyboard.up("Control");
    await expect.poll(async () => (await zoomOf(zoom)).scale).toBeGreaterThan(1.3);
    const zoomed = await atRest(zoom);

    await page.mouse.down();
    await page.mouse.move(middle[0] + 30, middle[1] + 20, { steps: 5 });
    await page.mouse.up();
    const moved = await atRest(zoom);
    expect(moved.x - zoomed.x).toBeGreaterThan(20);
    expect(moved.y - zoomed.y).toBeGreaterThan(10);

    await page.mouse.dblclick(...middle);
    await expect.poll(async () => (await zoomOf(zoom)).scale).toBeCloseTo(1, 2);
  });
});
