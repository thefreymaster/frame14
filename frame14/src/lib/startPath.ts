/**
 * The address the app starts on (0.185.1). A home-screen app opens at the
 * manifest's start_url, "/", which the router answers with a redirect to
 * /home — and a redirect is a render: the shell alone first, then the page
 * in a second pass. Put right before the router exists (main.tsx imports this
 * module ahead of everything that makes one), "/" is /home from the first
 * render, in place: nothing is added to the history, and whatever followed
 * the path is kept.
 *
 * The router keeps its own redirect, for a "/" met any other way.
 */
export function startPathFor(pathname: string): string | null {
  return pathname === "/" ? "/home" : null;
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
