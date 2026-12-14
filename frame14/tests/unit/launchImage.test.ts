import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addsToHomeScreen,
  AGAIN_MS,
  launchScreenOf,
  LOGO,
  SETTLE_MS,
  setLaunchImages,
  tileSide,
  watchLaunchImage,
} from "../../src/lib/launchImage";

// An iPhone's launch image (0.187.0): which screen it is made for, the logo
// it draws, and the link it is handed over in. The drawing itself is a
// canvas's — launchimage.spec looks at the pixels.

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const says = (innerWidth: number, innerHeight: number, screen: [number, number], devicePixelRatio = 3) => ({
  innerWidth,
  innerHeight,
  devicePixelRatio,
  screen: { width: screen[0], height: screen[1] },
});

describe("the screen a launch image is made for", () => {
  it("is the screen as it says it is, where the window agrees", () => {
    // A 13 Pro in Safari: the window as wide as the screen, less tall by the bars.
    expect(launchScreenOf(says(390, 664, [390, 844]))).toEqual({ width: 390, height: 844, ratio: 3 });
    // An SE, at 2x.
    expect(launchScreenOf(says(375, 548, [375, 667], 2))).toEqual({ width: 375, height: 667, ratio: 2 });
    // On its side the window is as wide as the screen is tall.
    expect(launchScreenOf(says(844, 340, [390, 844]))).toEqual({ width: 390, height: 844, ratio: 3 });
    // An iPad, whatever its size: the screen's word.
    expect(launchScreenOf(says(820, 1106, [820, 1180], 2))).toEqual({ width: 820, height: 1180, ratio: 2 });
  });

  it("is the iPhone of the window's width where Safari has rounded the screen off", () => {
    // iOS 26 and later answer 414 x 896 for every phone wider than 390: an
    // 18 Pro is 402 x 874, and the window still says 402.
    expect(launchScreenOf(says(402, 700, [414, 896]))).toEqual({ width: 402, height: 874, ratio: 3 });
    expect(launchScreenOf(says(393, 659, [414, 896]))).toEqual({ width: 393, height: 852, ratio: 3 });
    expect(launchScreenOf(says(440, 780, [414, 896]))).toEqual({ width: 440, height: 956, ratio: 3 });
    // On its side: by its height.
    expect(launchScreenOf(says(874, 350, [414, 896]))).toEqual({ width: 402, height: 874, ratio: 3 });
    // The width alone says which phone, whatever the ratio is given as.
    expect(launchScreenOf(says(402, 700, [414, 896], 2))).toEqual({ width: 402, height: 874, ratio: 3 });
    // Two phones share 375 points: the ratio tells them apart.
    expect(launchScreenOf(says(375, 635, [390, 844], 3))).toEqual({ width: 375, height: 812, ratio: 3 });
    expect(launchScreenOf(says(375, 548, [390, 844], 2))).toEqual({ width: 375, height: 667, ratio: 2 });
  });

  it("is nothing when it can't be said for certain: no picture beats one of the wrong size", () => {
    // A width that is no iPhone's (the page zoomed, a split screen).
    expect(launchScreenOf(says(349, 600, [414, 896]))).toBeNull();
    expect(launchScreenOf(says(507, 700, [414, 896], 2))).toBeNull();
    // Taller than the phone that width would make it.
    expect(launchScreenOf(says(375, 700, [390, 844], 2))).toBeNull();
    // Two phones of that width and a ratio that is neither's.
    expect(launchScreenOf(says(375, 600, [390, 844], 1))).toBeNull();
    expect(launchScreenOf(says(0, 0, [0, 0]))).toBeNull();
  });
});

describe("the logo", () => {
  it("is the splash's side: clamp(88px, 13vmin, 200px)", () => {
    expect(tileSide(3.9)).toBe(88);
    expect(tileSide(10.24)).toBeCloseTo(133.12);
    expect(tileSide(20)).toBe(200);
  });

  it("is index.html's own: the same shapes, colours and proportions as the splash it carries on from", () => {
    const html = readFileSync("index.html", "utf-8");
    const has = (text: string) => expect(html, text).toContain(text);
    has("width: clamp(88px, 13vmin, 200px);");
    has(`border-radius: ${LOGO.radius * 100}%;`);
    has(`background: linear-gradient(${LOGO.gradient.angle}deg, ${LOGO.gradient.from}, ${LOGO.gradient.to});`);
    has(`box-shadow: 0 ${LOGO.shadow.y}vmin ${LOGO.shadow.blur}vmin rgb(28 157 253 / 0.28);`);
    expect(LOGO.shadow.color).toBe("rgba(28, 157, 253, 0.28)");
    // The photo's window: the splash places it by insets, of the tile's 512.
    const inset = /\.splash-photo \{[^}]*inset: ([\d.]+)% ([\d.]+)% ([\d.]+)% ([\d.]+)%;/.exec(html)!.slice(1).map(Number);
    const [top, right, bottom, left] = inset.map((share) => (share / 100) * LOGO.box);
    expect(Math.round(left)).toBe(LOGO.photo.x);
    expect(Math.round(top)).toBe(LOGO.photo.y);
    expect(Math.round(LOGO.box - left - right)).toBe(LOGO.photo.width);
    expect(Math.round(LOGO.box - top - bottom)).toBe(LOGO.photo.height);
    has(`background: ${LOGO.photo.fill};`);
    has(`viewBox="${LOGO.photo.x} ${LOGO.photo.y} ${LOGO.photo.width} ${LOGO.photo.height}"`);
    for (const hill of LOGO.hills) has(`<path d="${hill.d}" fill="${hill.fill}" />`);
    has(`stroke-width="${LOGO.frame.width}" d="${LOGO.frame.d}"`);
    const { chimney } = LOGO;
    has(`<rect x="${chimney.x}" y="${chimney.y}" width="${chimney.width}" height="${chimney.height}" rx="${chimney.radius}" fill="#fff" />`);
    has(`<path stroke-width="${LOGO.roof.width}" d="${LOGO.roof.d}" />`);
    has(`<path stroke-width="${LOGO.walls.width}" d="${LOGO.walls.d}" />`);
  });
});

describe("where an icon is added", () => {
  const nav = (userAgent: string, more: Record<string, unknown> = {}) => ({ userAgent, maxTouchPoints: 5, ...more }) as unknown as Navigator;
  it("is an iPhone's or an iPad's browser, and not the Home Screen app itself", () => {
    expect(addsToHomeScreen(nav(IPHONE))).toBe(true);
    expect(addsToHomeScreen(nav(IPHONE, { standalone: false }))).toBe(true);
    expect(addsToHomeScreen(nav(IPHONE, { standalone: true }))).toBe(false);
    // An iPad says it is a Mac; a Mac has no touch screen.
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
    expect(addsToHomeScreen(nav(mac))).toBe(true);
    expect(addsToHomeScreen(nav(mac, { maxTouchPoints: 0 }))).toBe(false);
    expect(addsToHomeScreen(nav("Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36"))).toBe(false);
  });
});

describe("the links it is handed over in", () => {
  afterEach(() => {
    setLaunchImages(null);
  });
  const links = () => Array.from(document.head.querySelectorAll('link[rel="apple-touch-startup-image"]'));

  it("is one link with no media query for an iPhone, replaced as it is drawn again, and taken back when there is no picture", () => {
    setLaunchImages([{ url: "data:image/png;base64,AAAA" }]);
    expect(links()).toHaveLength(1);
    expect(links()[0].getAttribute("href")).toBe("data:image/png;base64,AAAA");
    // No query: Safari answers them with a rounded-off screen.
    expect(links()[0].hasAttribute("media")).toBe(false);
    setLaunchImages([{ url: "data:image/png;base64,BBBB" }]);
    expect(links()).toHaveLength(1);
    expect(links()[0].getAttribute("href")).toBe("data:image/png;base64,BBBB");
    setLaunchImages(null);
    expect(links()).toHaveLength(0);
  });

  it("is a link each way for an iPad, told apart by the screen's turn alone", () => {
    setLaunchImages([
      { url: "data:image/png;base64,UP", media: "(orientation: portrait)" },
      { url: "data:image/png;base64,SIDE", media: "(orientation: landscape)" },
    ]);
    expect(links().map((link) => [link.getAttribute("media"), link.getAttribute("href")])).toEqual([
      ["(orientation: portrait)", "data:image/png;base64,UP"],
      ["(orientation: landscape)", "data:image/png;base64,SIDE"],
    ]);
    // An iPhone's after it: the two go.
    setLaunchImages([{ url: "data:image/png;base64,AAAA" }]);
    expect(links()).toHaveLength(1);
  });
});

describe("keeping the launch image in the page", () => {
  // A canvas that draws nothing and says what it was asked: jsdom has none.
  let drawn: { width: number; height: number; fills: string[] }[];
  let restore: (() => void)[];
  /** The watchers a test started, stopped after it: each listens to the one document. */
  let stops: (() => void)[];
  const watch = (w: unknown) => void stops.push(watchLaunchImage(w as Window));
  beforeEach(() => {
    vi.useFakeTimers();
    drawn = [];
    stops = [];
    const proto = HTMLCanvasElement.prototype;
    const getContext = vi.spyOn(proto, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
      const record = { width: this.width, height: this.height, fills: [] as string[] };
      drawn.push(record);
      const gradient = { addColorStop() {} };
      return new Proxy(
        { createLinearGradient: () => gradient },
        {
          get: (target, key) => (key in target ? target[key as keyof typeof target] : () => {}),
          set: (_target, key, value) => {
            if (key === "fillStyle" && typeof value === "string") record.fills.push(value);
            return true;
          },
        },
      ) as unknown as CanvasRenderingContext2D;
    } as never);
    const toDataURL = vi.spyOn(proto, "toDataURL").mockImplementation(() => `data:image/png;base64,${drawn.length}`);
    vi.stubGlobal("Path2D", class {});
    restore = [() => getContext.mockRestore(), () => toDataURL.mockRestore(), () => vi.unstubAllGlobals()];
  });
  afterEach(() => {
    stops.forEach((stop) => stop());
    restore.forEach((fn) => fn());
    vi.useRealTimers();
    setLaunchImages(null);
    document.documentElement.removeAttribute("data-palette");
  });

  /** A window: an iPhone 13 Pro's Safari, unless told otherwise. */
  function win(more: Record<string, unknown> = {}) {
    const listeners: Record<string, (() => void)[]> = {};
    return {
      document,
      navigator: { userAgent: IPHONE, maxTouchPoints: 5 },
      innerWidth: 390,
      innerHeight: 664,
      devicePixelRatio: 3,
      screen: { width: 390, height: 844 },
      background: " #1f1f23 ",
      getComputedStyle(this: { background: string }) {
        return { getPropertyValue: () => this.background };
      },
      addEventListener: (type: string, fn: () => void) => void (listeners[type] ??= []).push(fn),
      removeEventListener: (type: string, fn: () => void) => void (listeners[type] = (listeners[type] ?? []).filter((had) => had !== fn)),
      fire: (type: string) => listeners[type]?.forEach((fn) => fn()),
      ...more,
    };
  }
  const links = () => Array.from(document.head.querySelectorAll<HTMLLinkElement>("link[data-launch-image]"));
  const link = () => links()[0] ?? null;

  it("draws it once the launch has settled: this phone's pixels, the page's colour", () => {
    const w = win();
    watch(w);
    vi.advanceTimersByTime(SETTLE_MS - 1);
    expect(link()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(link()?.getAttribute("href")).toBe("data:image/png;base64,1");
    expect(link()?.getAttribute("rel")).toBe("apple-touch-startup-image");
    expect(drawn[0]).toMatchObject({ width: 1170, height: 2532 });
    // The page's colour first, whole.
    expect(drawn[0].fills[0]).toBe("#1f1f23");
  });

  it("draws an iPad one each way: its Home Screen turns", () => {
    const ipad = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";
    watch(win({ navigator: { userAgent: ipad, maxTouchPoints: 5 }, innerWidth: 820, innerHeight: 1106, devicePixelRatio: 2, screen: { width: 820, height: 1180 } }));
    vi.advanceTimersByTime(SETTLE_MS);
    expect(drawn.map((canvas) => [canvas.width, canvas.height])).toEqual([
      [1640, 2360],
      [2360, 1640],
    ]);
    expect(links().map((l) => l.getAttribute("media"))).toEqual(["(orientation: portrait)", "(orientation: landscape)"]);
  });

  it("draws it again when the theme turns, and not before the launch has settled", async () => {
    const w = win();
    watch(w);
    // The app sets the theme's class as it starts: no drawing for that.
    document.documentElement.setAttribute("data-palette", "embossed");
    await Promise.resolve();
    vi.advanceTimersByTime(AGAIN_MS);
    expect(drawn).toHaveLength(0);
    vi.advanceTimersByTime(SETTLE_MS);
    expect(drawn).toHaveLength(1);

    w.background = "#ececf0";
    document.documentElement.setAttribute("data-palette", "gray");
    await Promise.resolve();
    vi.advanceTimersByTime(AGAIN_MS);
    expect(drawn).toHaveLength(2);
    expect(drawn[1].fills[0]).toBe("#ececf0");
    expect(link()?.getAttribute("href")).toBe("data:image/png;base64,2");
  });

  it("takes it back when the window no longer says which screen it is on", () => {
    const w = win();
    watch(w);
    vi.advanceTimersByTime(SETTLE_MS);
    expect(link()).not.toBeNull();
    // Zoomed, or a split screen: a width that is no screen's.
    w.innerWidth = 349;
    w.fire("resize");
    vi.advanceTimersByTime(AGAIN_MS);
    expect(link()).toBeNull();
  });

  it("does nothing where no icon is added", () => {
    watch(win({ navigator: { userAgent: IPHONE, maxTouchPoints: 5, standalone: true } }));
    watch(win({ navigator: { userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 7) Chrome/126.0 Mobile Safari/537.36", maxTouchPoints: 5 } }));
    vi.advanceTimersByTime(SETTLE_MS * 4);
    expect(link()).toBeNull();
    expect(drawn).toHaveLength(0);
  });
});
