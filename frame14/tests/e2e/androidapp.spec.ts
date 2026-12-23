import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { appUp, pageErrors, resetStub } from "./helpers";
import { FRESH_ADVANCED_DEVICE, FRESH_DEVICE } from "./settingsCards";

// The Android app (android/, 0.191.0), as far as a browser goes: its settings
// page, with the app behind it made up, and what it does to Frame14's own
// page. WebView is Chromium; what is Android's (the screen, the camera, the
// permissions) isn't here.

const ANDROID = resolve("../android");
const SETUP = pathToFileURL(`${ANDROID}/assets/setup.html`).href;

test.use({
  viewport: { width: 1600, height: 2400 },
  storageState: FRESH_DEVICE,
  userAgent:
    "Mozilla/5.0 (Linux; Android 15; Tablet; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/159.0.0.0 Safari/537.36 Frame14App/0.1.2",
});
test.beforeEach(async ({ request, isMobile }) => {
  test.skip(isMobile, "the app is a tablet's");
  await resetStub(request);
});

interface Kiosk {
  state: Record<string, unknown>;
  did: unknown[][];
}

/** The settings page over a made-up app: `state` is what it says, `did` what it was asked. */
async function setup(page: Page, state: Record<string, unknown>) {
  await page.addInitScript((given) => {
    const app = {
      state: { version: "9.9.9", wakeOnMotion: true, sensitivity: 1, bar: 0.02, locked: false, link: "down", lux: -1, brightness: -1, seeing: "off", moved: 0, ...given } as Record<string, unknown>,
      did: [] as unknown[][],
    };
    const note = (what: string) => (...args: unknown[]) => void app.did.push([what, ...args]);
    Object.assign(window, {
      app,
      kiosk: {
        ...Object.fromEntries(
          ["check", "ask", "setWakeOnMotion", "setSensitivity", "setLocked", "blink", "giveUpOwner", "done"].map((n) => [n, note(n)]),
        ),
        state: () => JSON.stringify(app.state),
        save: (address: string, secure: string) => {
          note("save")(address, secure);
          if (!address) return '{"wrong":"address"}';
          return JSON.stringify({ address: `http://${address}`, secure: secure || undefined });
        },
      },
    });
  }, state);
  await page.goto(SETUP);
}
const app = (page: Page) => page.evaluate(() => (window as unknown as { app: Kiosk }).app);
const becomes = (page: Page, state: Record<string, unknown>) =>
  page.evaluate((now) => void Object.assign((window as unknown as { app: Kiosk }).app.state, now), state);
const checked = (page: Page, answer: Record<string, unknown>) =>
  page.evaluate((a) => (window as unknown as { checked(a: unknown): void }).checked(a), answer);

test("the app's settings: an address is kept, asked for Frame14 and answered for", async ({ page }) => {
  const errors = pageErrors(page);
  await setup(page, {});
  await expect(page.locator("#link")).toHaveText("Not set up yet");
  const address = page.getByLabel("On your home network");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("#address-says")).toContainText("That isn't an address");
  await expect(address).toBeFocused();

  await address.fill("192.0.2.7:4000");
  await page.getByLabel("Its https address").fill("https://frame14.example.com");
  await page.keyboard.press("Enter");
  // What was understood is what the field shows, and both are asked.
  await expect(address).toHaveValue("http://192.0.2.7:4000");
  expect((await app(page)).did).toEqual([
    ["save", "", ""],
    ["save", "192.0.2.7:4000", "https://frame14.example.com"],
    ["check", "address", "http://192.0.2.7:4000"],
    ["check", "secure", "https://frame14.example.com"],
  ]);

  await checked(page, { which: "address", address: "http://192.0.2.7:4000", status: 200, body: '{"ok":true,"version":"1.2.3"}' });
  await expect(page.locator("#address-says")).toHaveText("Frame14 1.2.3 is there.");
  await checked(page, { which: "secure", address: "https://frame14.example.com", status: 302, body: "" });
  await expect(page.locator("#secure-says")).toContainText("sign in first");
  await checked(page, { which: "address", address: "http://192.0.2.7:4000", status: 302, body: "" });
  await expect(page.locator("#address-says")).toContainText("cut off whenever that runs out");
  await checked(page, { which: "address", address: "http://192.0.2.7:4000", status: 200, body: "<html>a router</html>" });
  await expect(page.locator("#address-says")).toHaveText("Something else answered (200).");
  await checked(page, { which: "address", address: "http://192.0.2.7:4000", error: "timeout" });
  await expect(page.locator("#address-says")).toHaveText("No answer: timeout");
  // An answer about an address that has been changed since says nothing.
  await checked(page, { which: "address", address: "http://192.0.2.9", status: 200, body: '{"version":"1.2.3"}' });
  await expect(page.locator("#address-says")).toHaveText("No answer: timeout");

  await becomes(page, { address: "http://192.0.2.7:4000", link: "up" });
  await expect(page.locator("#link")).toHaveText("Connected");
  await becomes(page, { link: "sign_in" });
  await expect(page.locator("#link")).toContainText("Waiting for a sign-in");
  expect(errors).toEqual([]);
});

test("the app's settings: what Android allows ticks off, and the camera shows what it sees", async ({ page }) => {
  await setup(page, { address: "http://192.0.2.7:4000", link: "up" });
  const row = (name: string) => page.locator(".row", { has: page.getByText(name, { exact: true }) });
  for (const [name, ask] of [["Home app", "home"], ["Turning the screen off", "admin"], ["Coming back to the front", "front"], ["Camera", "camera"], ["Microphone", "microphone"], ["Running without battery limits", "battery"]]) {
    await row(name).getByRole("button").click();
    expect((await app(page)).did.at(-1)).toEqual(["ask", ask]);
    await becomes(page, { [ask]: true });
    await expect(row(name)).toContainText("✓ Yes");
    await expect(row(name).getByRole("button")).toHaveCount(0);
  }
  // Both allowed, there is nothing left for Android to restrict; either one taken back, there is.
  const restricted = page.getByText("Restricted setting");
  await expect(restricted).toBeHidden();
  await becomes(page, { front: false });
  await expect(restricted).toBeVisible();
  await becomes(page, { front: true });
  await expect(restricted).toBeHidden();
  // Taken back in Android's settings, it is asked for again.
  await becomes(page, { admin: false });
  await expect(row("Turning the screen off").getByRole("button")).toBeVisible();
  await expect(restricted).toBeVisible();
  await page.getByRole("button", { name: "Turn the screen off for five seconds" }).click();
  await expect(page.locator("#blink-says")).toHaveText("Allow turning the screen off first.");
  await becomes(page, { admin: true });
  await expect(row("Turning the screen off")).toContainText("✓ Yes");
  await page.getByRole("button", { name: "Turn the screen off for five seconds" }).click();
  expect((await app(page)).did.at(-1)).toEqual(["blink"]);

  // The meter: past the mark is what would wake the screen.
  const past = async () => {
    const [moved, bar] = await Promise.all([page.locator("#moved").boundingBox(), page.locator("#bar").boundingBox()]);
    return moved!.x + moved!.width > bar!.x + bar!.width;
  };
  await becomes(page, { seeing: "watching", moved: 0.01 });
  await expect(page.locator("#seeing")).toContainText("Nothing moving");
  await expect.poll(past).toBe(false);
  await becomes(page, { moved: 0.05 });
  await expect(page.locator("#seeing")).toContainText("this would wake the screen");
  await expect.poll(past).toBe(true);
  await becomes(page, { seeing: "dark" });
  await expect(page.locator("#seeing")).toContainText("Too dark");
  await becomes(page, { seeing: "Another app has the camera", lux: 42, brightness: 128 });
  await expect(page.locator("#seeing")).toHaveText("Another app has the camera. Trying again by itself.");
  await expect(page.locator("#lux")).toHaveText("42 lux");
  await expect(page.locator("#brightness")).toHaveText("50%");

  await page.getByRole("radio", { name: "High" }).click();
  await page.getByRole("switch", { name: "Wake on movement" }).click();
  await page.getByRole("switch", { name: "Lock the tablet to Frame14" }).click();
  expect((await app(page)).did.slice(-3)).toEqual([["setSensitivity", 2], ["setWakeOnMotion", false], ["setLocked", true]]);

  // Owning the tablet is given up at the second tap.
  const give = page.locator("#give-up");
  await expect(give).toBeHidden();
  await becomes(page, { owner: true });
  await give.click();
  expect((await app(page)).did.at(-1)).toEqual(["setLocked", true]);
  await give.click();
  expect((await app(page)).did.at(-1)).toEqual(["giveUpOwner"]);
  await page.getByRole("button", { name: "Done" }).click();
  expect((await app(page)).did.at(-1)).toEqual(["done"]);
});

/** MainActivity's own script, out of its Java. */
function beAFrame() {
  const source = readFileSync(`${ANDROID}/src/io/github/thefreymaster/frame14/MainActivity.java`, "utf8");
  const [, words] = /BE_A_FRAME =\s*((?:"[^"\n]*"\s*\+?\s*)+);/.exec(source)!;
  return [...words.matchAll(/"([^"\n]*)"/g)].map((m) => m[1]).join("");
}

test("the app makes a tablet new to Frame14 a frame, once, and leaves any other page alone", async ({ page }) => {
  const script = beAFrame();
  await page.setContent("<p>Sign in</p>");
  expect(await page.evaluate(script)).toBe(false);

  // What the page finds as `window.fully` while the app's own link is up: nothing for it to do or report.
  await page.addInitScript(() => {
    window.fully = {
      turnScreenOn() {},
      turnScreenOff() {},
      setScreenBrightness() {},
      getScreenBrightness: () => NaN,
      getSensorValue: () => -1,
    };
  });
  const sent: string[] = [];
  page.on("websocket", (ws) => ws.on("framesent", ({ payload }) => sent.push(String(payload))));
  await page.goto("/");
  await appUp(page);
  // A new device is a plain remote (0.189.0): no power button in its header.
  const power = page.locator("[data-header-buttons]").getByRole("button", { name: /screen/i });
  await expect(power).toHaveCount(0);

  const reloaded = page.waitForEvent("load");
  expect(await page.evaluate(script)).toBe(true);
  await reloaded;
  await appUp(page);
  await expect(power).toHaveCount(1);
  await expect.poll(() => sent.filter((f) => f.includes("entity:subscribe")).length).toBeGreaterThan(0);
  expect(sent.filter((f) => /_report/.test(f))).toEqual([]);

  // Already a frame, the page stays as it is.
  await page.evaluate(() => Object.assign(window, { stays: true }));
  expect(await page.evaluate(script)).toBe(true);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => "stays" in window)).toBe(true);
});

// The app listens for the wake word itself: the page tells it whether to,
// and shows the turns it sends as `frame14-app` events.

/**
 * A made-up app that listens: what the page tells it is noted, and so is every
 * asking for a microphone, which fails. `plainHttp` is a page with none to ask.
 */
async function listeningApp(page: Page, { plainHttp = false } = {}) {
  await page.addInitScript((http) => {
    const app = { said: [] as string[], asked: 0 };
    const nothing = () => {};
    Object.assign(window, {
      app,
      fully: {
        turnScreenOn: nothing,
        turnScreenOff: nothing,
        listenForWakeWord: (on: boolean) => void app.said.push(`listen ${on}`),
        voiceOver: () => void app.said.push("over"),
        cancelVoice: () => void app.said.push("cancel"),
      },
    });
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: http
        ? undefined
        : {
            getUserMedia: () => {
              app.asked += 1;
              throw new Error("the microphone is the app's");
            },
          },
    });
  }, plainHttp);
}
const told = (page: Page) => page.evaluate(() => (window as unknown as { app: { said: string[] } }).app.said);
const sends = (page: Page, detail: unknown) =>
  page.evaluate((d) => void window.dispatchEvent(new CustomEvent("frame14-app", { detail: d })), detail);
const turnEvent = (page: Page, type: string, data?: unknown) => sends(page, { type: "event", event: { type, data } });

/** A device with Advanced on and the Voice card open; `listens` is its switch. */
const voiceDevice = (listens: boolean) => ({
  cookies: [],
  origins: FRESH_ADVANCED_DEVICE.origins.map(({ origin, localStorage }) => ({
    origin,
    localStorage: [
      ...localStorage,
      { name: "board-collapsed:settings-voice", value: "0" },
      ...(listens ? [{ name: "wake-word", value: "on" }] : []),
    ],
  })),
});

test.describe("an app that listens, on a device turned on to", () => {
  test.use({ storageState: voiceDevice(true) });

  test("is told once a load, opens no microphone, and the page shows its turn", async ({ page }) => {
    const errors = pageErrors(page);
    const sent: string[] = [];
    page.on("websocket", (ws) => ws.on("framesent", ({ payload }) => sent.push(String(payload))));
    await listeningApp(page);
    await page.goto("/home");
    await appUp(page);
    await expect.poll(() => told(page)).toEqual(["listen true"]);
    await page.reload();
    await appUp(page);
    await expect.poll(() => told(page)).toEqual(["listen true"]);

    const overlay = page.locator("[data-voice-overlay]");
    await sends(page, { type: "heard" });
    await expect(overlay).toContainText("Listening");
    await turnEvent(page, "stt-vad-end");
    await turnEvent(page, "stt-end", { stt_output: { text: "turn on the kitchen lights" } });
    await expect(overlay).toContainText("“turn on the kitchen lights”");
    await turnEvent(page, "intent-end", { cue: "success" });
    await turnEvent(page, "run-end");
    await expect(overlay).toBeHidden({ timeout: 10_000 });
    expect(await told(page)).toEqual(["listen true", "over"]);

    await sends(page, { type: "heard" });
    await overlay.click();
    await expect(overlay).toBeHidden();
    expect(await told(page)).toEqual(["listen true", "over", "cancel", "over"]);

    expect(await page.evaluate(() => (window as unknown as { app: { asked: number } }).app.asked)).toBe(0);
    expect(sent.filter((f) => f.includes("assist:"))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test.describe("while the add-on is still reaching Home Assistant", () => {
    test.use({ serviceWorkers: "block" });

    test("says nothing until it knows, and asks again by itself", async ({ page }) => {
      let asked = 0;
      await page.route("**/api/assist/config", (route) =>
        ++asked === 1 ? route.fulfill({ json: { enabled: false, error: "ha_unreachable" } }) : route.continue(),
      );
      await listeningApp(page);
      await page.goto("/home");
      await appUp(page);
      await expect.poll(() => asked).toBe(1);
      await page.waitForTimeout(500);
      expect(await told(page)).toEqual([]);
      await expect.poll(() => told(page), { timeout: 10_000 }).toEqual(["listen true"]);
    });
  });
});

test.describe("an app that listens, on a device not turned on to", () => {
  test.use({ storageState: voiceDevice(false) });

  test("is told no, and the Voice card turns it on, on a page with no microphone of its own", async ({ page }) => {
    await listeningApp(page, { plainHttp: true });
    await page.goto("/control/device");
    await appUp(page);
    await expect.poll(() => told(page)).toEqual(["listen false"]);

    await expect(page.getByText("the Frame14 app keeps the tablet's microphone on, with the screen off as well")).toBeVisible();
    await page.locator("[data-wake-switch]").click();
    await expect.poll(() => told(page)).toEqual(["listen false", "listen true"]);
    const status = page.locator("[data-wake-status]");
    await sends(page, { type: "listening", status: "listening" });
    await expect(status).toHaveText("Listening for “Hey Jarvis”.");
    await sends(page, { type: "listening", status: "paused" });
    await expect(status).toHaveText("Paused while another app is on the screen.");
    await sends(page, { type: "listening", status: "error", code: "no-device" });
    await expect(status).toHaveText("The Frame14 app can't open this tablet's microphone.");
  });
});
