/**
 * The address the app starts on, put right before the router exists (main.tsx
 * imports this module ahead of everything that makes one), in place: nothing
 * is added to the history, and whatever followed the path is kept.
 *
 * - **"/" is /home** (0.185.1). A home-screen app opens at the manifest's
 *   start_url, "/", which the router answers with a redirect to /home — and a
 *   redirect is a render: the shell alone first, then the page in a second
 *   pass.
 * - **A path under /fresh is that path** (0.186.0): the prefix a navigation wears to be
 *   answered by the server and not from the service worker's kept page
 *   (lib/shell, public/sw.js). It has done its work by the time the page runs.
 * - **A /fresh address's `step` and `why` are read and taken off** (0.187.3):
 *   the app's own reload says in the address how many it has made running and
 *   why (lib/shell's `reloadFresh`), so that the count survives the
 *   navigation — the backstop against a reload loop (an iPhone and a Mac
 *   reloaded themselves thousands of times after an update: index.html's
 *   listener answering for a third party's script, 0.188.1). `arrival` is
 *   what this page was reached with.
 *
 * The router keeps its own redirect, for a "/" met any other way.
 */
export function startPathFor(pathname: string): string | null {
  const fresh = /^\/fresh(\/.*)?$/.exec(pathname);
  // One leading slash: with two, what follows would be read as a host, and
  // the address refused.
  const path = fresh ? (fresh[1] || "/").replace(/^\/+/, "/") : pathname;
  const start = path === "/" ? "/home" : path;
  return start === pathname ? null : start;
}

/** How a page was reached by the app's own reload: its step in a run of them, and why. */
export type Arrival = { step: number; why: string | null };

const STEP = "step";
const WHY = "why";

/** A /fresh address's step and reason; none for any other. */
export function arrivalOf(pathname: string, search: string): Arrival {
  if (!/^\/fresh(\/|$)/.test(pathname)) return { step: 0, why: null };
  const params = new URLSearchParams(search);
  const step = Number.parseInt(params.get(STEP) ?? "", 10);
  return {
    step: Number.isFinite(step) && step > 0 ? step : 0,
    why: params.get(WHY),
  };
}

/** The query without a /fresh address's step and reason, "" when nothing is left. */
export function searchWithoutArrival(pathname: string, search: string): string {
  if (!/^\/fresh(\/|$)/.test(pathname)) return search;
  const params = new URLSearchParams(search);
  params.delete(STEP);
  params.delete(WHY);
  const rest = params.toString();
  return rest ? `?${rest}` : "";
}

/** The step and reason this page was reached with ({ step: 0 } for any launch of the user's). */
export let arrival: Arrival = { step: 0, why: null };

if (typeof window !== "undefined") {
  const { pathname, search, hash } = window.location;
  arrival = arrivalOf(pathname, search);
  const start = startPathFor(pathname);
  const rest = searchWithoutArrival(pathname, search);
  if (start || rest !== search)
    window.history.replaceState(
      window.history.state,
      "",
      `${start ?? pathname}${rest}${hash}`,
    );
}
