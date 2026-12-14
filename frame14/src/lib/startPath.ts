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

if (typeof window !== "undefined") {
  const start = startPathFor(window.location.pathname);
  if (start)
    window.history.replaceState(
      window.history.state,
      "",
      `${start}${window.location.search}${window.location.hash}`,
    );
}
