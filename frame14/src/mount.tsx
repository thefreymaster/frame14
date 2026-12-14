// Mounts the app: everything but the little a launch needs first, which is main.tsx's
// (0.186.0) — the entry, which asks for this chunk.
import { StrictMode, startTransition } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { queryClient } from "./lib/queryClient";
import { persistQueries, restoreQueries } from "./lib/persistedQueries";
import { blursModalBackdrop } from "./lib/deviceMode";
import { watchHapticTriggers } from "./lib/haptics";
import { watchPresses } from "./lib/press";
import { watchNavPlace } from "./lib/navPlace";
// Keeps the screen for the next launch to open on, and — from the moment it
// is imported, which is before anything is rendered — what Emotion writes.
import { keptScreenUp, watchKeptScreen } from "./lib/keptScreen";
// An iPhone's launch image, drawn where an icon can be added to its Home Screen.
import { watchLaunchImage } from "./lib/launchImage";
import { appLoaded } from "./lib/shell";
// Applies the saved theme mode before the first paint.
import "./lib/themeMode";
// Watches for the add-on updating under this page.
import "./lib/appVersion";
// The socket's connection as the page comes and goes; it joins from App.
import "./lib/socketWake";
// The server's view on the first connect, listened for before anything renders.
import "./lib/arrivalView";
import { Provider } from "./components/ui/provider";
import { Toaster } from "./components/ui/toaster";

// The app's height (`--app-height`: Layout's scroll Box, the navs' place):
// window.innerHeight, the layout viewport, which iOS keeps whole while the
// keyboard or a system sheet shrinks the visual one (and a pinch would, but
// zoom is off since 0.114). It followed visualViewport.height until 0.114,
// and a resize the page never saw the end of — a sheet over a home-screen
// app — left the bar two thirds of the way down the screen with black under
// it until the next real resize. Not documentElement.clientHeight (0.114.0
// to 0.115.1): in an iPhone home-screen app that is the area below the
// status bar, and the bar sat that much above the screen's bottom. Re-read
// whenever the page comes back into view as well, in case a size change
// happened out of sight.
function updateAppHeight() {
  const h = window.innerHeight;
  document.documentElement.style.setProperty("--app-height", `${h}px`);
}
// Safari on an iPhone, not the home-screen app (0.117): there the document
// scrolls (index.css, Layout), as every site's does, so Safari shrinks its
// bar as the page moves and the content runs on under it.
if (
  /iPhone|iPod/.test(navigator.userAgent) &&
  !(navigator as { standalone?: boolean }).standalone
) {
  document.documentElement.dataset.safariBar = "";
}
// The modals' backdrop blur (components/Modal): everywhere but Android
// (0.150.0; Safari's engine alone in 0.149.0), never the frame.
if (blursModalBackdrop()) document.documentElement.dataset.backdropBlur = "";
// The nav's place — the bar or the rail — by the window's shape and the
// screen's own turn (lib/navPlace): html's data-nav-place.
watchNavPlace();
// A press shows under the finger and a tap ticks (lib/press, lib/haptics).
watchPresses();
watchHapticTriggers();
updateAppHeight();
requestAnimationFrame(updateAppHeight);
window.addEventListener("resize", updateAppHeight);
window.addEventListener("orientationchange", updateAppHeight);
window.addEventListener("pageshow", updateAppHeight);
window.addEventListener("load", updateAppHeight);
window.addEventListener("focus", updateAppHeight);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") updateAppHeight();
});
setTimeout(updateAppHeight, 100);
setTimeout(updateAppHeight, 300);
setTimeout(updateAppHeight, 600);
setTimeout(updateAppHeight, 1200);

// The last launch's data, so the cards draw at once while the live answers
// come in (lib/persistedQueries).
restoreQueries(queryClient);
persistQueries(queryClient);
watchKeptScreen();
watchLaunchImage();

// With a kept screen up (lib/keptScreen), the first render is a transition
// (0.186.0): in slices, with the page's other work let in between them. A
// light tapped on the kept screen has its request made by a listener that
// would otherwise wait for the whole render — a third of a second in which
// the tap seemed to do nothing. Nothing changes under the render as it goes:
// the socket joins only once it has been committed (App), and the queries
// ask only once their components have mounted. Without a kept screen there
// is nothing to tap, and the render is whole, as it always was.
const root = createRoot(document.getElementById("root")!);
const app = (
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Provider>
        <App />
        <Toaster />
      </Provider>
    </QueryClientProvider>
  </StrictMode>
);
if (keptScreenUp()) startTransition(() => root.render(app));
else root.render(app);

// Running: a script that can't be had later may be asked of the server again
// (lib/shell's one retry).
appLoaded();
