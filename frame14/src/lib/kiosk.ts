/**
 * Whether this page is in Fully Kiosk Browser or the Frame14 app — the
 * wall's frame — by the JavaScript interface both give a page
 * (`window.fully`). A link out of the
 * app is no good there: the kiosk has no tabs, and a tap would take the wall
 * away from the dashboard with nothing on screen to bring it back. Read as
 * something is drawn, not as the module loads.
 */
export function isKiosk(): boolean {
  return typeof window !== "undefined" && window.fully != null;
}

/**
 * Whether the app the page is in listens for the wake word itself (the
 * Frame14 app; Fully has no such call): it holds the microphone then, and
 * the page only shows the turn.
 */
export function appListens(): boolean {
  return typeof window !== "undefined" && typeof window.fully?.listenForWakeWord === "function";
}
