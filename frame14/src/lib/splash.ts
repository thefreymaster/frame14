/**
 * The launch splash and its hand-off to the page.
 *
 * index.html draws the splash — the app icon drawing itself in on the page's
 * black / white — on the very first frame, before the bundle has loaded, and
 * marks `<html data-splash="up">`. The page says when it is ready
 * (hooks/useReleaseSplash): /home once every card has its first data, any
 * other page once it has mounted, and either only after its live entity
 * states are in. Then, once the logo has finished drawing in, this flips the
 * attribute to "out": the logo lifts away, the page fades up behind it and
 * /home's cards rise into place in reading order. When that has played, the
 * splash is removed and the attribute cleared. The CSS for all of it is in
 * index.html.
 *
 * The logo is only for a launch that needs the time (since 0.106). Each
 * launch records how long it took to have its data (`launch-ready-ms`,
 * pageReady); when the last one was quick, index.html marks "pending"
 * instead of "up" — the page hidden, no logo — and gives this one a grace to
 * be as quick: with its data within it, the page is shown whole at once,
 * with nothing to play; past it, the logo comes up and the launch goes as
 * above. A launch with a kept screen (0.186.0) has no grace: it stays
 * "pending" until the page is ready or, at the deadline, is shown still with
 * what it has.
 */

import { keepSoon, takeOver } from "./keptScreen";

// Never hold a page longer than this after the app starts, whatever it is
// waiting for: with Home Assistant unreachable, /home shows its placeholders.
// (From the app's start, not the page's: on a slow link the bundle alone can
// take longer than this.)
const MAX_WAIT_MS = 3000;
// Don't wait on the hand-off's animations past this; a hidden tab doesn't
// run them.
const ANIMATION_CAP_MS = 2500;
// A card further down than this many doesn't wait any longer to rise.
const MAX_ENTER_ORDER = 8;

const root = document.documentElement;
const splash = document.getElementById("splash");
const appStart = performance.now();
// index.html leaves it down on /blank.
let released =
  (root.dataset.splash !== "up" && root.dataset.splash !== "pending") ||
  splash == null;
if (released) splash?.remove();

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

/** These animations' ends. The glint loops for as long as the splash is up,
 *  so it never counts. */
function ended(animations: Animation[]) {
  return Promise.all(
    animations
      .filter((a) => a.effect?.getTiming().iterations !== Infinity)
      .map((a) => a.finished.catch(() => undefined)),
  );
}

/** Number /home's cards top to bottom, then left to right, for the stagger. */
function orderCards(cards: HTMLElement[]) {
  cards
    .map((el) => ({ el, box: el.getBoundingClientRect() }))
    // A card with nothing to show right now is display: none.
    .filter(({ box }) => box.height > 0)
    .sort((a, b) => a.box.top - b.box.top || a.box.left - b.box.left)
    .forEach(({ el }, i) =>
      el.style.setProperty("--enter-order", String(Math.min(i, MAX_ENTER_ORDER))),
    );
}

/**
 * Hand the screen to the page once the logo has drawn in (or at the
 * deadline). Only the first call counts.
 */
export async function releaseSplash() {
  if (released || !splash) return;
  released = true;
  // Still waiting without the logo at the deadline — a kept screen up and
  // the page's data not in (a slow link): the page is shown as pageReady
  // shows it, still, with its placeholders — never the logo lifting and the
  // cards rising straight off a still picture of Home (0.187.1).
  if (root.dataset.splash === "pending") {
    revealStill(splash);
    return;
  }
  await Promise.race([
    ended(splash.getAnimations({ subtree: true })),
    sleep(appStart + MAX_WAIT_MS - performance.now()),
  ]);

  const cards = [...document.querySelectorAll<HTMLElement>(".home-card")];
  orderCards(cards);
  // A kept screen still up at the deadline (0.186.0) gives way with the
  // splash: what the page has by now is what there is to show.
  takeOver();
  root.dataset.splash = "out";
  await Promise.race([
    ended([
      ...splash.getAnimations({ subtree: true }),
      ...cards.flatMap((card) => card.getAnimations()),
    ]),
    sleep(ANIMATION_CAP_MS),
  ]);

  splash.remove();
  delete root.dataset.splash;
  cards.forEach((card) => card.style.removeProperty("--enter-order"));
}

setTimeout(() => void releaseSplash(), MAX_WAIT_MS);

let noted = false;

/**
 * The page could be shown now: it has its data (on /home every card's first
 * data, elsewhere the page has mounted). Records how long that took, from
 * the navigation's start, as the next launch's say on whether the logo is
 * needed at all (index.html); and on a "pending" launch — the logo held back
 * — shows the page at once, whole, with nothing to play: the live states that
 * follow update it as they would at any other time. On an "up" launch the
 * hand-off is releaseSplash's, which the page calls once its entity
 * subscribes are answered too, so nothing re-packs under the cards' rise.
 */
export function pageReady() {
  if (noted) return;
  noted = true;
  try {
    localStorage.setItem(
      "launch-ready-ms",
      String(Math.round(performance.now())),
    );
  } catch {
    // No storage: every launch shows the logo, as before.
  }
  // This screen is the next launch's first (lib/keptScreen), once the live
  // states that follow have landed on it.
  keepSoon();
  if (released || !splash || root.dataset.splash !== "pending") return;
  released = true;
  revealStill(splash);
}

/**
 * A "pending" launch's page shown whole, at once, with nothing to play. The
 * screen the launch has been showing meanwhile, if it had one kept
 * (0.186.0), goes in the same breath as the page appears.
 */
function revealStill(splash: HTMLElement) {
  takeOver();
  delete root.dataset.splash;
  splash.remove();
}
