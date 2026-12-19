/**
 * The page's own copy (0.186.0). The service worker answers a launch with the
 * page it has kept (public/sw.js), at once, where it used to ask the server
 * first; so the page that opens may be a version old, or may open on a session
 * that has run out. Two things follow, both here:
 *
 * - **The /fresh path.** A navigation to /fresh/<path> is always the server's: the
 *   worker passes it to the network, redirects and all, and keeps what comes
 *   back. `reloadFresh` goes there — every reload the app makes of itself
 *   (lib/appVersion's, the server's `ready`, a remote's "Refresh displays"),
 *   since a plain reload would be answered with the kept page again. The
 *   prefix is taken off before the router exists (lib/startPath).
 * - **The check.** As the app starts, and as the page comes back into view,
 *   the worker is asked whether the kept page is the server's (`checkShell`).
 *   "updated": a new build's page has just been kept — lib/appVersion is told
 *   to look, and reloads through /fresh when the server's version isn't this
 *   page's. "signin": the server answered with a redirect or a refusal, as
 *   Cloudflare Access does once its session has run out — the cached page
 *   opened, and nothing it asks for will be answered; /fresh lets Access put
 *   its sign-in up. Once a minute at most, so a sign-in that keeps failing
 *   doesn't loop. Asked at once, not when the launch has settled: the worker
 *   began the check with the navigation, and a session that has run out
 *   should show its sign-in, not a page that answers nothing for a while.
 * - **A script that can't be had.** Should the kept page name a file that is
 *   gone, the app can't run to put it right: index.html's own listener (the
 *   entry) and `retryFromServer` (the app's chunk, asked for by the entry)
 *   go to /fresh, once — `appLoaded` lets a later failure try again.
 * - **No more than MAX_STEPS in a row** (0.187.3). On 2026-12-18, after an
 *   update, an iPhone reloaded itself through /fresh/home and a Mac through
 *   /fresh/lights for minutes on end, a dozen times a second (Cloudflare's
 *   log), the iPhone stuck on the logo. The cause, found in 0.188.1, was
 *   index.html's listener answering for a third party's script — Cloudflare's
 *   Web Analytics beacon, refused by the house's DNS — its `shell-retried`
 *   guard cleared by `appLoaded` each time the app had mounted; it answers for
 *   the app's own script alone now. The count in the address stays as the
 *   backstop: the app's own reload carries it — `step`, with `why` for the
 *   server's log (routes/page.js) — and lib/startPath reads it back: an
 *   automatic reload past MAX_STEPS in a row is refused, and the page stays
 *   as it is (an old build's shows its "New version" toast). A page that has
 *   been up for RUN_MS starts a new run. A tap is never refused.
 *
 * Without a service worker (the frame's http address, a first visit) there is
 * nothing kept and nothing to check: /fresh is then an ordinary reload.
 */

import { arrival, type Arrival } from "./startPath";

export type ShellState = "current" | "updated" | "signin" | "offline";

/**
 * Why the app reloads itself, for the server's log: a version newer than this
 * page's, a session run out, a script that couldn't be had, the server
 * restarted, another device's Refresh, or a tap.
 */
export type ReloadReason =
  | "version"
  | "signin"
  | "chunk"
  | "restart"
  | "refresh"
  | "tap";

/** How many of the app's own reloads in a row before it stops reloading itself. */
export const MAX_STEPS = 3;
/** A page up this long starts a new run: its own reload is step 1. */
export const RUN_MS = 60_000;

/** This page's address under /fresh, with the step and the reason when given. */
export function freshUrl(
  at: Pick<Location, "pathname" | "search" | "hash"> = window.location,
  { step, why }: { step?: number; why?: string } = {},
): string {
  const params = new URLSearchParams(at.search);
  if (step) params.set("step", String(step));
  if (why) params.set("why", why);
  const search = params.toString();
  return `/fresh${at.pathname === "/" ? "" : at.pathname}${search ? `?${search}` : ""}${at.hash}`;
}

/** The navigation itself, apart so a test can stand in for it. */
export const leave = {
  to(url: string) {
    window.location.replace(url);
  },
};

/**
 * How long this page has been up, by the wall's clock: performance.now() stands
 * still while a phone sleeps, and a page left in the background for hours
 * would still be a moment old.
 */
function pageAge(): number {
  return Date.now() - performance.timeOrigin;
}

/** The step this page's next reload of itself is: one on from how it was reached, unless it has been up a while. */
export function nextStep(from: Arrival = arrival, upFor = pageAge()): number {
  return upFor < RUN_MS ? from.step + 1 : 1;
}

/**
 * Load this page again, from the server. Says whether it went: an automatic
 * reload (any reason but a tap) is refused past MAX_STEPS in a row.
 */
export function reloadFresh(
  why: ReloadReason = "tap",
  from: Arrival = arrival,
  upFor = pageAge(),
): boolean {
  const step = nextStep(from, upFor);
  if (why !== "tap" && step > MAX_STEPS) {
    console.warn(
      `[shell] not reloading for ${why}: this page came after ${from.step} reloads of the app's own in a row`,
    );
    return false;
  }
  leave.to(freshUrl(window.location, { step, why }));
  return true;
}

const SIGNIN_KEY = "shell-signin-at";
/** How long before a sign-in is asked for again. */
export const SIGNIN_AGAIN_MS = 60_000;
/** How long the worker has to answer the check. */
const ANSWER_MS = 15_000;
/** index.html's listener keeps the same key: one try between them. */
const RETRIED_KEY = "shell-retried";

/**
 * The app's script couldn't be had: to the server's own page, unless that
 * was tried already. Says whether it went.
 */
export function retryFromServer(): boolean {
  try {
    if (sessionStorage.getItem(RETRIED_KEY)) return false;
    sessionStorage.setItem(RETRIED_KEY, "1");
  } catch {
    return false; // Without the guard, don't risk the loop.
  }
  return reloadFresh("chunk");
}

/** The app is running: a script that fails later may be tried for again. */
export function appLoaded() {
  try {
    sessionStorage.removeItem(RETRIED_KEY);
  } catch {
    // Nothing kept, nothing to clear.
  }
}

/** To the sign-in, unless that was just tried. */
function signIn(now = Date.now()): boolean {
  try {
    const last = Number(sessionStorage.getItem(SIGNIN_KEY) ?? 0);
    if (now - last < SIGNIN_AGAIN_MS) return false;
    sessionStorage.setItem(SIGNIN_KEY, String(now));
  } catch {
    return false; // Without the guard, don't risk the loop.
  }
  return reloadFresh("signin");
}

type Asked = {
  postMessage(message: unknown, transfer: Transferable[]): void;
};

/** Asks the worker for its check's answer; null when none comes. */
function ask(worker: Asked): Promise<ShellState | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const giveUp = setTimeout(() => resolve(null), ANSWER_MS);
    channel.port1.onmessage = (e: MessageEvent<{ state?: ShellState }>) => {
      clearTimeout(giveUp);
      resolve(e.data?.state ?? null);
    };
    worker.postMessage({ type: "revalidate" }, [channel.port2]);
  });
}

/**
 * Is the kept page the server's? Acts on the answer — `onUpdated` for a new
 * build's page, the sign-in for a session that has run out — and returns it.
 */
export async function checkShell(
  onUpdated: () => void,
  worker: Asked | null | undefined = navigator.serviceWorker?.controller,
): Promise<ShellState | null> {
  if (!worker) return null;
  const state = await ask(worker);
  if (state === "updated") onUpdated();
  else if (state === "signin") signIn();
  return state;
}

/** Checks now — the app is starting — and each time the page comes back into view. */
export function watchShell(onUpdated: () => void) {
  if (!("serviceWorker" in navigator)) return;
  const check = () => void checkShell(onUpdated);
  check();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") check();
  });
}
