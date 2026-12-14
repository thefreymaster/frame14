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
 *
 * Without a service worker (the frame's http address, a first visit) there is
 * nothing kept and nothing to check: /fresh is then an ordinary reload.
 */

export type ShellState = "current" | "updated" | "signin" | "offline";

/** This page's address under /fresh. */
export function freshUrl(
  at: Pick<Location, "pathname" | "search" | "hash"> = window.location,
): string {
  return `/fresh${at.pathname === "/" ? "" : at.pathname}${at.search}${at.hash}`;
}

/** The navigation itself, apart so a test can stand in for it. */
export const leave = {
  to(url: string) {
    window.location.replace(url);
  },
};

/** Load this page again, from the server. */
export function reloadFresh() {
  leave.to(freshUrl());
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
  reloadFresh();
  return true;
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
  reloadFresh();
  return true;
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
