import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { APP_URL, STUB_URL } from "./ports";

/** A test-only call on the stub Home Assistant (see tests/stub/stub-ha.mjs). */
export async function stub(request: APIRequestContext, path: string, body: unknown = {}) {
  const res = await request.post(`${STUB_URL}${path}`, { data: body });
  expect(res.ok(), `${path} answered ${res.status()}`).toBeTruthy();
  return res.json();
}

/** Every state, registry and service behaviour back as at the stub's start. */
export const resetStub = (request: APIRequestContext) => stub(request, "/_stub/reset");

/** What the server says of the house's rooms: GET /api/entities' part read off Home Assistant's registries. */
export interface ServerRooms {
  rooms?: { name: string; lights: string[] }[];
  vacuumRooms?: Record<string, { id: string; name: string }[]>;
}

/**
 * The stub's registries as at its start — and the **server's** reading of
 * them too, which `resetStub` alone doesn't give: the server reads the
 * registries again a second after the reset's event (ha-areas.js), and until
 * then it has them as the test left them. A test that changed a registry
 * (`/_stub/registry`) ends with this, in a `finally`, with what the server
 * says once it is back: the test after it would otherwise load its page on
 * the old reading, and be handed the new one — the page regrouping under it
 * — a second in. `back` is asked of GET /api/entities until it holds.
 */
export async function registryBack(request: APIRequestContext, back: (config: ServerRooms) => boolean) {
  await resetStub(request);
  await expect
    .poll(async () => back((await (await request.get(`${APP_URL}/api/entities`)).json()) as ServerRooms), {
      message: "the server has read the registries as they were",
    })
    .toBe(true);
}

/** Every page a sweep goes over (corners.spec, press.spec). */
export const PAGES = [
  "/home",
  "/lights",
  "/climate",
  "/energy",
  "/energy/circuits",
  "/weather",
  "/weather/daily",
  "/printer",
  "/vacuum",
  "/cameras",
  "/unraid",
  "/calendar",
  "/stocks",
  "/chat",
  "/speedtest",
  "/control/views",
  "/control/display",
  "/control/device",
];

/**
 * How long a sweep may take: a test that goes over every page spends a load
 * and a wait on each, so its limit grows with its list. Under the suite's 30 s
 * the cards' sweep took 28 s here with fifteen pages, and ran past it on
 * GitHub's runners once Stocks was the fifteenth (0.179.0).
 */
export const sweepTimeout = (pages: readonly string[]) => 15_000 + pages.length * 5_000;

/**
 * The stub's house on an ordinary day: the game over, the print done, the
 * vacuum home — three cards off /home. Its usual state is the busiest one,
 * and where /home fits the screen instead of scrolling (0.171.0) a busy
 * board has its cards cut short; a test of one card whole asks for this.
 */
export async function quietHouse(request: APIRequestContext) {
  await stub(request, "/_stub/state", { entity_id: "sensor.teamtracker_fsu", state: "NOT_FOUND" });
  await stub(request, "/_stub/state", { entity_id: "sensor.a1_03919c442700723_print_status", state: "idle" });
  await stub(request, "/_stub/state", { entity_id: "vacuum.roborock_q5_pro", state: "docked" });
}

/** Collects the page's uncaught errors, for a test to assert there were none. */
export function pageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/**
 * Until the launch splash has left (`#splash`, lib/splash): it covers the
 * page for a second or so after a route mounts while its hand-off plays. A
 * locator's click waits for that itself; a `page.mouse` gesture doesn't, and
 * lands on the splash.
 */
export const splashGone = (page: Page) => page.locator("#splash").waitFor({ state: "detached" });

/**
 * Until the app itself is on the page. A second load of /home in one browser
 * opens on the screen the first one left (0.186.0, lib/keptScreen): a copy of
 * the page in `#kept-screen`, over an empty `#root`, until the app takes its
 * place. The copy is `aria-hidden` — a role locator never sees it — but a CSS
 * locator does, and what it reads there is the last launch's page, about to
 * be taken away: a test that reads Home by a CSS locator straight after
 * loading it again waits for this first.
 */
export const appUp = async (page: Page) => {
  await expect(page.locator("#kept-screen > *")).toHaveCount(0);
  await expect(page.locator("#root > *").first()).toBeAttached();
};

/**
 * Until the launch splash has gone and every animation on the page that ends
 * has ended — the splash's hand-over (the cards rising into place, a scale of
 * 0.98 on each), a route's scale-in (PageTransition), a modal's — leaving
 * those that run for ever (a wave, a spinning fan). A box measured during one
 * is a little short and off; a test that passed without waiting only did
 * because the machine was quick enough, and two workers at once made it
 * slower. The splash first: its hand-over hasn't begun while it is up, and a
 * wait for what is running then misses it.
 */
export const settled = async (page: Page) => {
  await splashGone(page);
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
};

/**
 * The colour on screen just inside the first card's top edge (its padding, so
 * nothing but the card's face), as [r, g, b]: what was painted — a browser's
 * own darkening, a view transition's pictures and all — not what the styles say.
 */
export async function cardPaint(page: Page): Promise<number[]> {
  const box = await page.locator(".chakra-card__root").first().boundingBox();
  if (!box) return [];
  const png = await page.screenshot({
    clip: { x: box.x + box.width / 2, y: box.y + 4, width: 1, height: 1 },
    scale: "css",
  });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const g = canvas.getContext("2d")!;
    g.drawImage(img, 0, 0);
    return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3));
  }, png.toString("base64"));
}

/** The names of the Lights group's buttons in a camera's full screen (0.144), in order. */
export const lightButtons = (dialog: Locator) =>
  dialog
    .getByRole("group", { name: "Lights" })
    .getByRole("button")
    .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));

/** A light or switch tile, by the name it shows. */
export function lightTile(page: Page, name: string) {
  return page.getByRole("button", { name: new RegExp(`^${name}: `) });
}

/** A nested corner rounder than concentric, as cornersRounderThanConcentric reports it. */
export type CornerFinding = {
  el: string;
  container: string;
  corner: "tl" | "tr" | "br" | "bl";
  radius: number;
  containerRadius: number;
  gap: number;
  max: number;
};

/**
 * Rounded boxes nested in rounded boxes whose corner is rounder than
 * concentric with the container's (0.145.4): an inset outline's radius is the
 * container's less the gap between them — the nearer side's, where the two
 * differ (0.188.5) — never less than `sm` (the theme's
 * own: a quarter rem, three in Apple Home's rounder corners) — plus the box's own ring, its border and an inset ring shadow, since a
 * ring keeps its width round the corner only with its inner edge that much
 * less round (0.149.0: a lit thermostat tile is `sm` + its 0.25rem ring). Pills and circles are left out, and so are corners too far from the
 * container's to read against it (a gap past twice the two radii). Each
 * one found is described — the element, its container, the corner and the
 * radii — for the test's message; none is the expectation.
 */
export function cornersRounderThanConcentric(page: Page): Promise<CornerFinding[]> {
  return page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const rem = parseFloat(root.fontSize);
    // The theme's `sm`, in rem ("0.25rem"; Apple Home's is rounder).
    const floor = parseFloat(root.getPropertyValue("--chakra-radii-sm")) * rem;
    const corners = (cs: CSSStyleDeclaration) =>
      [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius].map(
        (v) => parseFloat(v) || 0,
      );
    // A box's own ring: its border and an inset shadow with no offset or
    // blur ("rgb(…) 0px 0px 0px 3px inset", the spread last).
    const ringOf = (cs: CSSStyleDeclaration) => {
      let ring = parseFloat(cs.borderTopWidth) || 0;
      for (const shadow of cs.boxShadow.split(/,(?![^(]*\))/)) {
        if (!/\binset\b/.test(shadow)) continue;
        const [x, y, blur, spread] = (shadow.replace(/\([^)]*\)/g, "").match(/-?[\d.]+px/g) ?? []).map(parseFloat);
        if (!x && !y && !blur && spread > 0) ring += spread;
      }
      return ring;
    };
    const transparent = (c: string) => !c || c === "transparent" || /rgba\([^)]*,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c);
    // A box that draws something: a picture, a fill, an edge or a shadow.
    const drawn = (el: Element, cs: CSSStyleDeclaration) =>
      ["IMG", "VIDEO", "CANVAS", "IFRAME"].includes(el.tagName) ||
      !transparent(cs.backgroundColor) ||
      (parseFloat(cs.borderTopWidth) > 0 && !transparent(cs.borderTopColor)) ||
      (cs.boxShadow !== "" && cs.boxShadow !== "none");
    const shown = (el: Element, r: DOMRect) =>
      r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== "hidden";
    const describe = (el: Element) => {
      const label = el.getAttribute("aria-label") ?? el.getAttribute("data-part") ?? "";
      const text = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 28);
      return `${el.tagName.toLowerCase()}${label ? `[${label}]` : ""} "${text}"`;
    };
    const names = ["tl", "tr", "br", "bl"] as const;
    const out: CornerFinding[] = [];
    for (const el of document.querySelectorAll("body *")) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (!shown(el, r) || !drawn(el, cs)) continue;
      const ec = corners(cs);
      const rE = Math.max(...ec);
      if (rE <= 0.5 || rE >= Math.min(r.width, r.height) / 2 - 1) continue; // square, or a pill or a circle
      // The nearest rounded container that draws something.
      let container: Element | null = el.parentElement;
      while (container && container !== document.body) {
        const ccs = getComputedStyle(container);
        if (Math.max(...corners(ccs)) > 0.5 && drawn(container, ccs) && shown(container, container.getBoundingClientRect())) break;
        container = container.parentElement;
      }
      if (!container || container === document.body) continue;
      const ac = corners(getComputedStyle(container));
      const aR = container.getBoundingClientRect();
      // Each corner against the container's same corner.
      const gaps = [
        [r.left - aR.left, r.top - aR.top],
        [aR.right - r.right, r.top - aR.top],
        [aR.right - r.right, aR.bottom - r.bottom],
        [r.left - aR.left, aR.bottom - r.bottom],
      ];
      gaps.forEach(([dx, dy], i) => {
        if (dx < -0.5 || dy < -0.5) return; // not inside there
        if (Math.max(dx, dy) > 2 * (ac[i] + ec[i])) return; // too far to read against it
        // As round as a box in that corner at the nearer side's gap would be
        // concentric (0.188.5): a tile in a card's top row, a header above
        // it, is as round as the card's tiles at its sides, the corner's
        // other gap only taking it further inside the card's curve.
        const gap = Math.min(dx, dy);
        const max = Math.max(ac[i] - gap, floor + ringOf(cs));
        if (ec[i] > max + 0.75) {
          out.push({
            el: describe(el),
            container: describe(container),
            corner: names[i],
            radius: +ec[i].toFixed(1),
            containerRadius: +ac[i].toFixed(1),
            gap: +gap.toFixed(1),
            max: +max.toFixed(1),
          });
        }
      });
    }
    // One per element and container.
    const seen = new Set<string>();
    return out.filter((f) => !seen.has(`${f.el}|${f.container}`) && !!seen.add(`${f.el}|${f.container}`));
  });
}

/**
 * Rounded boxes whose ring — their border, an inset ring shadow (no offset
 * or blur) and an inset outline — is as wide as their corner or wider, so the
 * ring's inner edge is square (0.149.0, the user: "Is it possible to round the
 * inner corners too?", then "Do this all over where this was a problem": a lit
 * thermostat tile's 0.25rem ring on a 0.25rem corner was). Rings under 2px
 * (a hairline border) are left out. Each one found is described for the
 * test's message; none is the expectation.
 */
export function squareInsideRings(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const transparent = (c: string) => !c || c === "transparent" || /rgba\([^)]*,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c);
    const out = new Set<string>();
    for (const el of document.querySelectorAll("body *")) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || cs.visibility === "hidden") continue;
      const sides = ["Top", "Right", "Bottom", "Left"] as const;
      const border = Math.max(
        ...sides.map((side) =>
          cs.getPropertyValue(`border-${side.toLowerCase()}-style`) !== "none" &&
          !transparent(cs.getPropertyValue(`border-${side.toLowerCase()}-color`))
            ? parseFloat(cs.getPropertyValue(`border-${side.toLowerCase()}-width`)) || 0
            : 0,
        ),
      );
      let spread = 0;
      for (const shadow of cs.boxShadow.split(/,(?![^(]*\))/)) {
        if (!/\binset\b/.test(shadow)) continue;
        const [x, y, blur, sp] = (shadow.replace(/\([^)]*\)/g, "").match(/-?[\d.]+px/g) ?? []).map(parseFloat);
        if (!x && !y && !blur && sp > 0) spread += sp;
      }
      const outlineWidth = parseFloat(cs.outlineWidth) || 0;
      const outline =
        cs.outlineStyle !== "none" && outlineWidth > 0 && !transparent(cs.outlineColor) && parseFloat(cs.outlineOffset) <= -outlineWidth
          ? outlineWidth
          : 0;
      const ring = border + spread + outline;
      if (ring < 2) continue;
      const rounded = [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius]
        .map((v) => parseFloat(v) || 0)
        .filter((v) => v > 0.5);
      if (!rounded.length || Math.min(...rounded) - ring >= 1) continue;
      const label = el.getAttribute("aria-label") ?? el.getAttribute("data-part") ?? "";
      const text = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 28);
      out.add(`${el.tagName.toLowerCase()}${label ? `[${label}]` : ""} "${text}": a ${ring.toFixed(1)}px ring on a ${Math.min(...rounded).toFixed(1)}px corner`);
    }
    return [...out];
  });
}

/**
 * The number a dial shows — ClimateControls', FanControls' and LightControls'
 * `[data-dial-reading]` (0.149.0): a NumberFlow, which draws its digits in a
 * shadow root and names itself ("72°", role img) through ElementInternals, as
 * a screen reader hears it. Playwright's getByText and getByRole see neither,
 * so this reads that name. Poll it: the reading rolls to a new number.
 */
export function dialReading(scope: Locator): Promise<string | null> {
  return scope
    .locator("[data-dial-reading] number-flow-react")
    .evaluate((el) => (el as HTMLElement & { _internals?: ElementInternals })._internals?.ariaLabel ?? null);
}

/** A point on the screen, in CSS pixels. */
export type Point = [x: number, y: number];

/**
 * Real fingers, over Chrome's debugging protocol (Playwright's touchscreen
 * only taps): the browser scrolls, cancels and makes its mouse events as it
 * does for a hand. A finger is its place in the list. `up` lifts them all —
 * to lift one of two, a `touchEnd` has to name that one, which no test here
 * needs. Chromium's phone project only.
 */
export async function fingers(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", points: Point[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const down = (...points: Point[]) => send("touchStart", points);
  const move = (...points: Point[]) => send("touchMove", points);
  const up = () => send("touchEnd", []);
  /** Two places `apart` pixels from one another, on a diagonal about `centre`. */
  const pair = ([x, y]: Point, apart: number): [Point, Point] => {
    const half = apart / 2 / Math.SQRT2;
    return [
      [x - half, y - half],
      [x + half, y + half],
    ];
  };
  /** Two fingers already down, `from` apart, moved until they are `to` apart. */
  async function spread(centre: Point, from: number, to: number, steps = 10) {
    for (let i = 1; i <= steps; i++) {
      await move(...pair(centre, from + ((to - from) * i) / steps));
      await page.waitForTimeout(16);
    }
  }
  return {
    down,
    up,
    pair,
    spread,
    /** One finger, then the other, as real ones land; moved apart or together, and both lifted. */
    async pinch(centre: Point, from: number, to: number) {
      await down(pair(centre, from)[0]);
      await down(...pair(centre, from));
      await spread(centre, from, to);
      await up();
    },
    /** One finger from `from` to `to` and off. */
    async drag(from: Point, to: Point, steps = 10) {
      await down(from);
      for (let i = 1; i <= steps; i++) {
        await move([from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]);
        await page.waitForTimeout(16);
      }
      await up();
    },
    async tap(at: Point) {
      await down(at);
      await page.waitForTimeout(30);
      await up();
    },
  };
}

/**
 * A PinchZoom as it is drawn: `zoom` is its box (`[data-pinch-zoom]`). The
 * `scale` of the picture's content, where it lies in the box (`x`, `y`,
 * `width`, `height`, as seen), the box's own size, and how far the page it is
 * on has scrolled.
 */
export function zoomOf(zoom: Locator) {
  return zoom.evaluate((box) => {
    const content = box.querySelector<HTMLElement>(".react-transform-component")!;
    const b = box.getBoundingClientRect();
    const c = content.getBoundingClientRect();
    let page = box.parentElement;
    while (page && !(page.scrollHeight > page.clientHeight && /auto|scroll/.test(getComputedStyle(page).overflowY))) {
      page = page.parentElement;
    }
    return {
      scale: c.width / content.offsetWidth,
      x: c.left - b.left,
      y: c.top - b.top,
      width: c.width,
      height: c.height,
      boxWidth: b.width,
      boxHeight: b.height,
      scrolled: page?.scrollTop ?? document.scrollingElement!.scrollTop,
    };
  });
}
