// First, and in this order (0.185.1): the address the app starts on, before
// anything makes the router; then the socket, whose transport opens as its
// module loads — while the rest of what is below is evaluated.
import "./lib/startPath";
import "./lib/socket";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import App from "./App";
import { queryClient } from "./lib/queryClient";
import { persistQueries, restoreQueries } from "./lib/persistedQueries";
import "./index.css";
import { blursModalBackdrop } from "./lib/deviceMode";
import { watchHapticTriggers } from "./lib/haptics";
import { watchPresses } from "./lib/press";
import { watchNavPlace } from "./lib/navPlace";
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

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js");
  });
}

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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Provider>
        <App />
        <Toaster />
      </Provider>
    </QueryClientProvider>
  </StrictMode>,
);
