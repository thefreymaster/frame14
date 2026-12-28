import type { CallResult } from "./callService";
import { pageOf } from "./pagePath";

/**
 * The screen the app was left on, kept for the next launch to show at once
 * (0.186.0, the user: "Could we have the UI be cached … the Apple home app
 * loads crazy fast but then fetches in the background").
 *
 * The data was kept already (lib/persistedQueries) and so was the code
 * (public/sw.js); the screen was still built from them on every launch —
 * 1.6 MB of script evaluated, six hundred elements styled and laid out — and
 * that half-second is what was left of a launch once the network was out of
 * its way. So the built screen is kept too: Home's markup and the styles
 * that drew it, in localStorage as the page is left. index.html puts it up
 * before any of the app has loaded, in a layer over the page, and the app
 * takes its place when it is ready (lib/splash's pageReady, `takeOver` here)
 * — measured in WebKit, on screen at ~90 ms where the page took ~600.
 *
 * It is a picture that can be tapped in two places, the user's pick
 * ("Lights and the nav bar"), both index.html's listener:
 *
 * - **A light.** The tile says which light it is (`data-entity`) and whether
 *   it showed on; the tap is the opposite, as an explicit turn_on / turn_off
 *   by `POST /api/call` — a request of its own, which needs no socket and
 *   none of the page's attention while the bundle is evaluated. The light's
 *   real tiles carry it on (`adoptKeptTap`, hooks/useLightToggle): their
 *   spinner until Home Assistant reports the light, a refusal's toast, and
 *   the call sent again over the socket if the request never got out.
 * - **A nav entry.** Remembered, and clicked for real once the app is there
 *   (`takeOver`), so it does exactly what a tap on the entry does.
 *
 * Everything else on it waits for the app, a few hundred milliseconds on.
 *
 * What is kept is what was drawn, which takes care in two places:
 *
 * - **The styles are Emotion's rules as it wrote them**, recorded as they
 *   are inserted. A rule read back from the CSSOM isn't the rule that went
 *   in: one with `padding: var(--x)` and a `padding-bottom` serialises
 *   without its other three sides (a shorthand set from a variable has no
 *   longhand values to print), and the board came back without its gutters.
 *   Where the record and the sheet disagree, nothing is kept.
 * - **A rolling number is a web component** (NumberFlow) whose digits are in
 *   its shadow tree, which markup doesn't carry: it is kept as its text
 *   (`_internals.ariaLabel`) in a box of the size it had.
 *
 * Its colours are the theme's variables, so a screen kept in the dark is
 * drawn bright when the device has gone bright since. It is kept by the
 * window's width (and its height, where the board was fitted to it), for a
 * week at most, only Home's — the page a launch opens on — and only for the
 * build that kept it (`__build`): the launch after an update opens as it
 * always did, and keeps a screen of its own.
 */

const KEY = "kept-screen";
/** The page that is kept: where a launch opens. */
const KEPT_PAGE = "/home";
/** More than this isn't kept: localStorage is read whole as a page starts. */
const MAX_CHARS = 1_500_000;
/** How long after its tap a kept screen's light is still carried on by its tile. */
export const TAP_CARRIED_MS = 15_000;
/** How long after its tap a kept screen's nav entry is still followed. */
export const NAV_FOLLOWED_MS = 10_000;
/** How long after the page is ready its first keeping waits: the live states are in. */
const SETTLE_MS = 2_000;

/** A light tapped on the kept screen (index.html makes these). */
export type KeptTap = {
  entity: string;
  service: "turn_on" | "turn_off";
  at: number;
  /** The request's answer; `retry` when it never got out. */
  result: Promise<CallResult & { retry?: boolean }>;
  /** What came of it in the end, the call sent again if it had to be. */
  outcome?: Promise<CallResult>;
  /** Over: the light reached the state asked for, or the call was refused. */
  settled?: boolean;
  /** Its refusal has been said. */
  said?: boolean;
};

type Kept = {
  taps: KeptTap[];
  nav: { value: string; at: number } | null;
};

const kept = (): Kept | null =>
  (window as unknown as { __kept?: Kept | null }).__kept ?? null;

/** This build of the page, as index.html says it (vite.config.ts writes it in). */
const build = (): string =>
  (window as unknown as { __build?: string }).__build ?? "";

// ── Emotion's rules, as it wrote them ───────────────────────────────────────

const written = new WeakMap<CSSStyleSheet, string[]>();

const isEmotions = (sheet: CSSStyleSheet) =>
  (sheet.ownerNode as Element | null)?.hasAttribute?.("data-emotion") === true;

if (typeof CSSStyleSheet !== "undefined") {
  const insertRule = CSSStyleSheet.prototype.insertRule;
  CSSStyleSheet.prototype.insertRule = function (rule: string, index?: number) {
    const at = insertRule.call(this, rule, index);
    if (isEmotions(this)) {
      let rules = written.get(this);
      if (!rules) written.set(this, (rules = []));
      rules.splice(at, 0, rule);
    }
    return at;
  };
}

/**
 * The stylesheet Emotion has made, in the document's order; null when it
 * can't be said exactly — a sheet whose rules weren't all seen going in.
 */
export function madeCss(doc: Document = document): string | null {
  const parts: string[] = [];
  for (const sheet of Array.from(doc.styleSheets)) {
    if (!isEmotions(sheet)) continue;
    // A dev build's Emotion writes each rule as the tag's text.
    const text = (sheet.ownerNode as Element).textContent;
    if (text) {
      parts.push(text);
      continue;
    }
    const rules = written.get(sheet);
    let count: number;
    try {
      count = sheet.cssRules.length;
    } catch {
      return null;
    }
    if (count === 0) continue;
    if (!rules || rules.length !== count) return null;
    parts.push(rules.join("\n"));
  }
  return parts.length > 0 ? parts.join("\n") : null;
}

// ── The markup ──────────────────────────────────────────────────────────────

const escapeText = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * `root`'s markup, with each rolling number as plain text in a box of the
 * size it had (its digits are in a shadow tree, which markup leaves out).
 */
export function keptHtml(root: Element): string {
  const numbers = Array.from(
    root.querySelectorAll<HTMLElement>("number-flow-react"),
  ).map((el) => {
    const box = el.getBoundingClientRect();
    const text =
      (el as HTMLElement & { _internals?: ElementInternals })._internals
        ?.ariaLabel ?? "";
    return { width: box.width, height: box.height, text };
  });
  let i = 0;
  return root.innerHTML.replace(
    /<number-flow-react([^>]*)><\/number-flow-react>/g,
    (whole, attrs: string) => {
      const n = numbers[i++];
      if (!n) return whole;
      const own = /\sstyle="([^"]*)"/.exec(attrs)?.[1] ?? "";
      const rest = attrs.replace(/\sstyle="[^"]*"/, "");
      const box = `display:inline-block;width:${n.width}px;height:${n.height}px;line-height:${n.height}px;text-align:center;white-space:nowrap;font-variant-numeric:tabular-nums`;
      return `<span${rest} data-kept-number style="${own ? `${own};` : ""}${box}">${escapeText(n.text)}</span>`;
    },
  );
}

// ── Keeping ─────────────────────────────────────────────────────────────────

/**
 * Whether the page is one to keep right now: Home, drawn, with nothing over
 * it and nothing half done — a drawer open, the board being arranged, a tile
 * waiting on its light, or the launch's own layers still up would all be
 * kept as they are, and shown so at the next launch. Nor with a weather alert
 * on it: an old warning is worse than none.
 */
function keepable(root: HTMLElement): boolean {
  const html = document.documentElement;
  return (
    pageOf(window.location.pathname) === KEPT_PAGE &&
    root.childElementCount > 0 &&
    html.dataset.splash === undefined &&
    !document.getElementById("kept-screen")?.childElementCount &&
    root.querySelector(".home-card") != null &&
    root.querySelector("[data-weather-alert]") == null &&
    root.querySelector('[aria-busy="true"]') == null &&
    root.querySelector(".home-board[data-editing]") == null &&
    document.querySelector('[data-scope="dialog"][data-state="open"]') == null
  );
}

/** Keeps the screen as it is, if it is one to keep. Says whether it did. */
export function saveKeptScreen(): boolean {
  try {
    const root = document.getElementById("root");
    if (!root || !keepable(root)) return false;
    const css = madeCss();
    if (css == null) return false;
    const html = document.documentElement;
    const screen = JSON.stringify({
      at: Date.now(),
      // Put up only by the build that kept it: another's index.html may read
      // the markup differently.
      build: build(),
      path: KEPT_PAGE,
      w: window.innerWidth,
      h: window.innerHeight,
      // A board fitted to the window is the window's height's; one that
      // scrolls is any height's.
      fits: root.querySelector(".home-board[data-fits]") != null,
      data: {
        navPlace: html.dataset.navPlace ?? null,
        safariBar: "safariBar" in html.dataset ? "" : null,
        backdropBlur: "backdropBlur" in html.dataset ? "" : null,
      },
      css,
      html: keptHtml(root),
    });
    if (screen.length > MAX_CHARS) {
      localStorage.removeItem(KEY);
      return false;
    }
    localStorage.setItem(KEY, screen);
    return true;
  } catch {
    // No room, or no storage: the next launch is as it was before 0.186.0.
    try {
      localStorage.removeItem(KEY);
    } catch {
      // Nothing to take away either.
    }
    return false;
  }
}

/** Keeps the screen as the page is left, and once shortly after it is ready. */
export function watchKeptScreen() {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") saveKeptScreen();
  });
  window.addEventListener("pagehide", () => void saveKeptScreen());
}

/**
 * The page is ready: its first keeping, once the live states have landed —
 * and once more a little later if it couldn't be kept then (a first launch's
 * splash is still handing over at that point).
 */
export function keepSoon() {
  setTimeout(() => {
    if (!saveKeptScreen()) setTimeout(saveKeptScreen, SETTLE_MS * 2);
  }, SETTLE_MS);
}

// ── Taking over ─────────────────────────────────────────────────────────────

let over = false;
const waiting = new Set<() => void>();

/** Whether a kept screen is up, over the page. */
export function keptScreenUp(): boolean {
  return (document.getElementById("kept-screen")?.childElementCount ?? 0) > 0;
}

/**
 * The app takes the kept screen's place (lib/splash, as it shows the page):
 * the layer and its styles go, the page is scrolled to where the kept screen
 * had been, the tiles are told — one may have a tap to carry on — and a nav
 * entry tapped meanwhile is clicked.
 */
export function takeOver() {
  if (over) return;
  over = true;
  const layer = document.getElementById("kept-screen");
  if (layer && layer.childElementCount > 0) {
    const scrolled = layer.querySelector("[data-page-room]")?.scrollTop ?? 0;
    layer.replaceChildren();
    const room = document.querySelector("#root [data-page-room]");
    if (room && scrolled > 0) room.scrollTop = scrolled;
  }
  document.getElementById("kept-screen-css")?.remove();
  waiting.forEach((fn) => fn());
  waiting.clear();
  followNav();
}

/** A nav entry tapped on the kept screen, clicked now that there is one to click. */
function followNav() {
  const nav = kept()?.nav;
  if (!nav || Date.now() - nav.at > NAV_FOLLOWED_MS) return;
  const entries = Array.from(
    document.querySelectorAll<HTMLElement>('#root [data-nav] [role="tab"]'),
  ).filter((entry) => entry.getAttribute("data-value") === nav.value);
  // The bar and the rail are both in the page; the one in sight is the one.
  (entries.find((entry) => entry.offsetParent != null) ?? entries[0])?.click();
}

/** The newest tap the kept screen took for a light that a tile would still carry on. */
function carried(entityId: string): KeptTap | undefined {
  return kept()
    ?.taps.filter(
      (t) =>
        t.entity === entityId &&
        !t.settled &&
        Date.now() - t.at < TAP_CARRIED_MS,
    )
    .at(-1);
}

const targetOf = (tap: KeptTap) => (tap.service === "turn_on" ? "on" : "off");

/**
 * A light's tile asks whether the kept screen took a tap for it. `adopt` is
 * called with the tap — now if the app has taken over, else when it does (a
 * tap can land on the kept screen after the tile has mounted under it).
 * Every tile of the light is handed it, the two on the Lights page too: what
 * is done once a tap (the call sent again, the refusal said) is the tap's
 * own, below. Returns the way to stop waiting.
 */
export function adoptKeptTap(
  entityId: string,
  adopt: (tap: KeptTap) => void,
): () => void {
  const look = () => {
    const tap = carried(entityId);
    if (tap) adopt(tap);
  };
  if (over || !keptScreenUp()) {
    look();
    return () => {};
  }
  waiting.add(look);
  return () => {
    waiting.delete(look);
  };
}

/** The state a kept tap is on its way to, for a tile's first render. */
export function keptTapTarget(entityId: string): "on" | "off" | null {
  const tap = carried(entityId);
  return tap ? targetOf(tap) : null;
}

/**
 * What came of a kept tap: its request's answer, or — the request never got
 * out — `resend`'s. Worked out once a tap, whichever tile asks first; a
 * refusal settles it.
 */
export function keptTapOutcome(
  tap: KeptTap,
  resend: () => Promise<CallResult>,
): Promise<CallResult> {
  tap.outcome ??= tap.result
    .then((result) => (result.retry ? resend() : result))
    .then((answer) => {
      if (!answer.ok) tap.settled = true;
      return answer;
    });
  return tap.outcome;
}

/** True the first time it is asked of a tap: one tile says the refusal. */
export function sayKeptTapOnce(tap: KeptTap): boolean {
  if (tap.said) return false;
  tap.said = true;
  return true;
}

/**
 * A light is in `state`: a kept tap that asked for it is over, and a tile
 * that mounts from now on (another page's, a moment later) has nothing to
 * wait for.
 */
export function keptTapReached(entityId: string, state: string | undefined) {
  kept()?.taps.forEach((tap) => {
    if (tap.entity === entityId && targetOf(tap) === state) tap.settled = true;
  });
}
