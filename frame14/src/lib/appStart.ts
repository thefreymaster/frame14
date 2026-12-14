/**
 * When the app's own chunk is asked for (0.186.0, src/main.tsx).
 *
 * At once, as a rule. But with a kept screen up (index.html, lib/keptScreen)
 * only once that screen has been painted: evaluating the chunk holds the page
 * for a tenth of a second and more, and asked for at once it ran before the
 * first frame — the kept screen waited behind the very thing it is there to
 * cover (on screen at 225 ms where it is at 90).
 */

/** How long a page that is given no frames (opened out of sight) waits. */
export const NO_FRAME_MS = 250;

type Frames = Pick<Window, "requestAnimationFrame" | "setTimeout" | "clearTimeout">;

/**
 * Runs `load` once: now, or with `kept` after the next frame has been drawn —
 * a task after the frame's callbacks, which run before it is painted.
 */
export function startApp(kept: boolean, load: () => void, win: Frames = window) {
  let started = false;
  const start = () => {
    if (started) return;
    started = true;
    load();
  };
  if (!kept) {
    start();
    return;
  }
  const whatever = win.setTimeout(start, NO_FRAME_MS);
  win.requestAnimationFrame(() => {
    win.clearTimeout(whatever);
    win.setTimeout(start, 0);
  });
}
