// SKYNET's scan lines, on whole device pixels: a line of 0.07rem in a pitch
// of 0.18rem (2px in 5px on the wall tablet) rounded to what the screen can
// draw. Left as a fraction of a pixel, as on a phone's 16px root, the lines
// beat into moiré.

/** The line's width and the lines' pitch, in CSS pixels, for a screen. */
export function scanLines(ratio: number, rootPx: number): { line: string; pitch: string } {
  const line = Math.max(1, Math.round(0.07 * rootPx * ratio));
  const pitch = Math.max(line + 1, Math.round(0.18 * rootPx * ratio));
  const px = (device: number) => `${Number((device / ratio).toFixed(4))}px`;
  return { line: px(line), pitch: px(pitch) };
}

/** The same for this window now, as one string (a store's snapshot). */
export function scanLinesNow(): string {
  const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const { line, pitch } = scanLines(window.devicePixelRatio || 1, root);
  return `${line} ${pitch}`;
}

/**
 * Call back when the screen's pixels or the window change: the type's size
 * goes by the window, and a window moved to another screen changes its ratio.
 */
export function watchScanLines(changed: () => void): () => void {
  const ratio = window.matchMedia?.(`(resolution: ${window.devicePixelRatio}dppx)`);
  ratio?.addEventListener?.("change", changed);
  window.addEventListener("resize", changed);
  return () => {
    ratio?.removeEventListener?.("change", changed);
    window.removeEventListener("resize", changed);
  };
}
