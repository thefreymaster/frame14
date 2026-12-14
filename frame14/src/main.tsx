// The entry: the little a launch needs before the app itself, in a script of
// its own (0.186.0) — a few kilobytes that run as the page is parsed, where
// everything used to be one bundle, evaluated whole before anything it held
// could act.
//
// In this order: the page's own stylesheet (imported here it stays a link in
// the document, there before the first paint); the address the app starts on,
// before anything makes the router (0.185.1); and the socket, whose transport
// opens as its module loads, while the app's chunk is fetched and evaluated.
import "./index.css";
import "./lib/startPath";
import "./lib/socket";
import { startApp } from "./lib/appStart";
import { retryFromServer } from "./lib/shell";

// Registered from here: by the time the app's chunk runs, `load` may have
// come and gone.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js");
  });
}

/**
 * The app: every component, React and the rest, a chunk of its own that
 * vite.config.ts names in the page so it is fetched beside this script (and
 * kept by the service worker). Asked for at once — or, with a kept screen
 * up, once that screen has been painted (lib/appStart).
 *
 * A chunk that can't be had — the page the service worker kept names a file
 * that is gone — is asked of the server once more, page and all (lib/shell).
 */
startApp(Boolean((window as unknown as { __kept?: unknown }).__kept), () => {
  import("./mount").catch((error: unknown) => {
    console.error(error);
    retryFromServer();
  });
});
