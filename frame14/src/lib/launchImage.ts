import { deviceName } from "./deviceName";

/**
 * An iPhone's launch image (0.187.0): what iOS shows from the moment the
 * Home Screen icon is tapped until the page has something to paint — a
 * blank screen until now, white by day. The user's pick of three (an empty
 * frame of the app, the page's colour alone, the logo): "C logo" — the
 * app's icon on the page's colour, which is the page's own splash at rest
 * (index.html), so the page can carry straight on from it.
 *
 * iOS takes the picture from `<link rel="apple-touch-startup-image">` as the
 * icon is added to the Home Screen, and never again. **It is drawn here, on
 * the phone, and handed over as a data URL**, rather than served as a file:
 *
 * - It must be the screen's exact pixels, and the link's media query can't
 *   pick a file by them any more: since iOS 26 Safari answers such queries
 *   with a rounded-off screen (its fingerprinting protection — an 18 Pro,
 *   402 points wide, says 414 x 896). One link with no query, made for this
 *   phone, has nothing to match.
 * - It should be the colour the page will be, and that is this device's
 *   theme — a palette and a mode kept in its own storage, which no file on
 *   the server knows. iOS keeps the picture as it was when the icon was
 *   added, so it is drawn again whenever the theme turns: the one that was
 *   worn as the icon was added is the one that stays.
 * - Whether iOS would fetch a file with Cloudflare Access's cookie isn't
 *   known; a data URL is fetched from nowhere.
 *
 * Only where an icon can be added: an iPhone's or iPad's browser, not the
 * Home Screen app itself. An iPhone gets one picture, upright — its Home
 * Screen never turns; an iPad one each way, told apart by `orientation`,
 * the one query the rounding leaves alone. Drawn once the launch has
 * settled — it is no part of one. Not seen on a phone (2026-12-14): that
 * iOS 27 takes a link a script has put there, and a data URL in it, as iOS
 * 18 did.
 */

/**
 * The logo, as index.html's splash draws it in its 512-unit box — the same
 * shapes and colours, so the launch image and the page's first frame are one
 * picture (launchImage.test holds the two together).
 */
export const LOGO = {
  box: 512,
  /** The tile's corner, of its side. */
  radius: 0.225,
  gradient: { angle: 160, from: "#2fa6fd", to: "#1793f6" },
  /** The glow under the tile: its drop and its blur in vmin, as the splash's box-shadow. */
  shadow: { color: "rgba(28, 157, 253, 0.28)", y: 1.5, blur: 5 },
  photo: { x: 190, y: 221, width: 132, height: 136, fill: "#a6dafc" },
  hills: [
    { d: "M188 300 L220 279 L268 312 V360 H188 Z", fill: "#5ebdfc" },
    { d: "M188 330 L240 296 L296 266 L324 284 V360 H188 Z", fill: "#3aabfc" },
    { d: "M188 343 L324 270 V360 H188 Z", fill: "#087bdd" },
  ],
  frame: {
    d: "M199 216 H313 A14 14 0 0 1 327 230 V348 A14 14 0 0 1 313 362 H199 A14 14 0 0 1 185 348 V230 A14 14 0 0 1 199 216 Z",
    width: 15,
  },
  chimney: { x: 334, y: 137, width: 30, height: 70, radius: 3 },
  roof: { d: "M126 236 L256 120 L386 236", width: 21 },
  walls: {
    d: "M151 214 V374 A20 20 0 0 0 171 394 H341 A20 20 0 0 0 361 374 V214",
    width: 20,
  },
} as const;

/** The tile's side in CSS pixels: the splash's `clamp(88px, 13vmin, 200px)`. */
export function tileSide(vmin: number): number {
  return Math.min(200, Math.max(88, 13 * vmin));
}

/** A screen as a launch image is made for it: upright, in points, and its pixel ratio. */
export type LaunchScreen = { width: number; height: number; ratio: number };

/**
 * The iPhones that run an iOS whose Safari rounds the screen off (26 and
 * later), by their width in points — which the window still says truly.
 */
const IPHONES: LaunchScreen[] = [
  { width: 375, height: 667, ratio: 2 },
  { width: 375, height: 812, ratio: 3 },
  { width: 390, height: 844, ratio: 3 },
  { width: 393, height: 852, ratio: 3 },
  { width: 402, height: 874, ratio: 3 },
  { width: 414, height: 896, ratio: 2 },
  { width: 414, height: 896, ratio: 3 },
  { width: 420, height: 912, ratio: 3 },
  { width: 428, height: 926, ratio: 3 },
  { width: 430, height: 932, ratio: 3 },
  { width: 440, height: 956, ratio: 3 },
];

/** What a window says of itself and its screen. */
export type WindowSays = {
  innerWidth: number;
  innerHeight: number;
  devicePixelRatio: number;
  screen: { width: number; height: number };
};

/**
 * The screen this window is on, upright — or null when it can't be said for
 * certain, and no picture is better than one of the wrong size.
 *
 * The window's width is the screen's (its height isn't: the browser's bars
 * take some). Where the screen says the same, the screen is believed, height
 * and all. Where it doesn't, it has been rounded off, and the width picks the
 * iPhone from the list.
 */
export function launchScreenOf(win: WindowSays): LaunchScreen | null {
  const upright = win.innerHeight >= win.innerWidth;
  const short = Math.min(win.screen.width, win.screen.height);
  const long = Math.max(win.screen.width, win.screen.height);
  const ratio = win.devicePixelRatio;
  if (!(ratio > 0) || !(win.innerWidth > 0)) return null;
  // On its side the window is as wide as the screen is tall.
  const agrees = upright ? short === win.innerWidth : long === win.innerWidth;
  if (agrees) return { width: short, height: long, ratio };
  const fits = IPHONES.filter((phone) =>
    upright ? phone.width === win.innerWidth : phone.height === win.innerWidth,
  );
  const phone =
    fits.length === 1 ? fits[0] : fits.find((p) => p.ratio === ratio);
  if (!phone) return null;
  // A window can't be taller than its screen: this isn't that phone.
  if (upright && win.innerHeight > phone.height) return null;
  return phone;
}

/** A rounded rectangle as SVG path data, for Path2D (no `roundRect` before Safari 16). */
function rounded(
  x: number,
  y: number,
  width: number,
  height: number,
  r: number,
): string {
  return (
    `M${x + r} ${y} H${x + width - r} A${r} ${r} 0 0 1 ${x + width} ${y + r} ` +
    `V${y + height - r} A${r} ${r} 0 0 1 ${x + width - r} ${y + height} ` +
    `H${x + r} A${r} ${r} 0 0 1 ${x} ${y + height - r} ` +
    `V${y + r} A${r} ${r} 0 0 1 ${x + r} ${y} Z`
  );
}

/** A CSS `linear-gradient(<angle>deg, …)` across a square of `side`, as a canvas gradient's two ends. */
function gradientEnds(side: number, angle: number) {
  const a = (angle * Math.PI) / 180;
  const [dx, dy] = [Math.sin(a), -Math.cos(a)];
  const half = (side * (Math.abs(dx) + Math.abs(dy))) / 2;
  const mid = side / 2;
  return [mid - dx * half, mid - dy * half, mid + dx * half, mid + dy * half] as const;
}

/**
 * Draws the launch image on `ctx`, whose canvas is the screen's pixels: the
 * page's colour, and the logo at its middle exactly as the splash has it —
 * the same side, corner, glow and drawing.
 */
export function drawLaunchImage(
  ctx: CanvasRenderingContext2D,
  screen: LaunchScreen,
  background: string,
) {
  const { ratio } = screen;
  const width = Math.round(screen.width * ratio);
  const height = Math.round(screen.height * ratio);
  const vmin = Math.min(screen.width, screen.height) / 100;
  const side = tileSide(vmin) * ratio;

  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.translate((width - side) / 2, (height - side) / 2);
  const tile = new Path2D(rounded(0, 0, side, side, side * LOGO.radius));
  const [x0, y0, x1, y1] = gradientEnds(side, LOGO.gradient.angle);
  const blue = ctx.createLinearGradient(x0, y0, x1, y1);
  blue.addColorStop(0, LOGO.gradient.from);
  blue.addColorStop(1, LOGO.gradient.to);
  // A canvas's shadow is in its own pixels, whatever the transform.
  ctx.shadowColor = LOGO.shadow.color;
  ctx.shadowOffsetY = LOGO.shadow.y * vmin * ratio;
  ctx.shadowBlur = LOGO.shadow.blur * vmin * ratio;
  ctx.fillStyle = blue;
  ctx.fill(tile);
  ctx.shadowColor = "transparent";
  ctx.clip(tile);
  ctx.scale(side / LOGO.box, side / LOGO.box);

  // The framed photo: its window, the hills in it, the frame round it.
  const { photo } = LOGO;
  ctx.save();
  const windowPath = new Path2D(
    rounded(photo.x, photo.y, photo.width, photo.height, 6),
  );
  ctx.clip(windowPath);
  ctx.fillStyle = photo.fill;
  ctx.fill(windowPath);
  for (const hill of LOGO.hills) {
    ctx.fillStyle = hill.fill;
    ctx.fill(new Path2D(hill.d));
  }
  ctx.restore();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = LOGO.frame.width;
  ctx.stroke(new Path2D(LOGO.frame.d));

  // The house over it: chimney, roof, walls.
  const { chimney } = LOGO;
  ctx.fillStyle = "#fff";
  ctx.fill(
    new Path2D(
      rounded(chimney.x, chimney.y, chimney.width, chimney.height, chimney.radius),
    ),
  );
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = LOGO.roof.width;
  ctx.stroke(new Path2D(LOGO.roof.d));
  ctx.lineWidth = LOGO.walls.width;
  ctx.stroke(new Path2D(LOGO.walls.d));
  ctx.restore();
}

/** The launch image for `screen` on `background`, as a PNG's data URL; null where it can't be drawn. */
export function launchImageUrl(
  screen: LaunchScreen,
  background: string,
  doc: Document = document,
): string | null {
  const canvas = doc.createElement("canvas");
  canvas.width = Math.round(screen.width * screen.ratio);
  canvas.height = Math.round(screen.height * screen.ratio);
  const ctx = canvas.getContext("2d");
  if (!ctx || typeof Path2D === "undefined") return null;
  drawLaunchImage(ctx, screen, background);
  const url = canvas.toDataURL("image/png");
  // The pixels go back at once: a 3x phone's screen is twelve megabytes of them.
  canvas.width = canvas.height = 0;
  return url.startsWith("data:image/png") ? url : null;
}

/** A launch image as iOS is handed it: the picture, and the query that picks it where there are two. */
export type LaunchPicture = { url: string; media?: string };

/**
 * The pictures for `screen`: one, upright — or, where the Home Screen
 * `turns` (an iPad's), one each way. Null where they can't be drawn.
 */
export function launchPictures(
  screen: LaunchScreen,
  background: string,
  turns: boolean,
  doc: Document = document,
): LaunchPicture[] | null {
  const upright = launchImageUrl(screen, background, doc);
  if (!upright) return null;
  if (!turns) return [{ url: upright }];
  const onItsSide = launchImageUrl(
    { width: screen.height, height: screen.width, ratio: screen.ratio },
    background,
    doc,
  );
  if (!onItsSide) return null;
  return [
    { url: upright, media: "(orientation: portrait)" },
    { url: onItsSide, media: "(orientation: landscape)" },
  ];
}

const LINKS = "link[data-launch-image]";

/** Hands the page's launch images over, in place of any it had; none takes them back. */
export function setLaunchImages(
  pictures: LaunchPicture[] | null,
  doc: Document = document,
) {
  doc.querySelectorAll(LINKS).forEach((link) => link.remove());
  for (const picture of pictures ?? []) {
    const link = doc.createElement("link");
    link.setAttribute("data-launch-image", "");
    link.setAttribute("rel", "apple-touch-startup-image");
    if (picture.media) link.setAttribute("media", picture.media);
    link.setAttribute("href", picture.url);
    doc.head.appendChild(link);
  }
}

/** The kind of Apple device a browser is on, as lib/deviceName tells it (an iPad says it is a Mac). */
const appleDevice = (nav: Navigator) => {
  const device = deviceName(nav.userAgent, nav.maxTouchPoints ?? 0, false);
  return device === "iPhone" || device === "iPad" ? device : null;
};

/** An iPhone's or iPad's browser — where an icon is added — and not the Home Screen app. */
export function addsToHomeScreen(nav: Navigator = navigator): boolean {
  return (
    appleDevice(nav) != null &&
    (nav as { standalone?: boolean }).standalone !== true
  );
}

/** How long after the page has loaded the picture is first drawn: the launch is over. */
export const SETTLE_MS = 1_500;
/** How long after the theme turns, or the window does, it is drawn again. */
export const AGAIN_MS = 300;

/**
 * Keeps this phone's launch image in the page for as long as it is open:
 * drawn once the launch has settled, and again when the theme turns (a mode,
 * a palette) or the window does. Nothing where no icon can be added. Returns
 * the way to stop.
 */
export function watchLaunchImage(win: Window = window): () => void {
  if (!addsToHomeScreen(win.navigator)) return () => {};
  const doc = win.document;
  const draw = () => {
    const screen = launchScreenOf(win);
    const background = win
      .getComputedStyle(doc.documentElement)
      .getPropertyValue("--splash-bg")
      .trim();
    setLaunchImages(
      screen && background
        ? launchPictures(
            screen,
            background,
            // An iPad's Home Screen turns; an iPhone's never does.
            appleDevice(win.navigator) === "iPad",
            doc,
          )
        : null,
      doc,
    );
  };
  // Not before the launch has settled, whatever turns meanwhile: the app
  // sets the theme's class as it starts.
  let settled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const again = () => {
    if (!settled) return;
    clearTimeout(timer);
    timer = setTimeout(draw, AGAIN_MS);
  };
  const first = () => {
    timer = setTimeout(() => {
      settled = true;
      draw();
    }, SETTLE_MS);
  };
  if (doc.readyState === "complete") first();
  else win.addEventListener("load", first, { once: true });
  const themes = new MutationObserver(again);
  themes.observe(doc.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme-mode", "data-palette", "class"],
  });
  win.addEventListener("resize", again);
  return () => {
    settled = false;
    clearTimeout(timer);
    themes.disconnect();
    win.removeEventListener("load", first);
    win.removeEventListener("resize", again);
  };
}
