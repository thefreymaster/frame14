import { io } from "socket.io-client";
import { deviceName } from "./deviceName";

const SERVER_URL =
  import.meta.env.VITE_SERVER_URL ?? window.location.origin;

export const socket = io(SERVER_URL, {
  // A launch's connection in two halves (0.185.1). The transport is opened
  // below, as this module loads; the socket itself joins once the app has
  // mounted (lib/socketWake's startSocket, from App's effect).
  autoConnect: false,
  reconnection: true,
  reconnectionDelay: 2000,
  // A WebSocket straight away — the handshake and the first subscribes in
  // one round trip — rather than long-polling first and upgrading a few
  // round trips later (a start-up cost on every launch, since 0.105).
  // Polling is still tried when the WebSocket can't connect.
  transports: ["websocket", "polling"],
  tryAllTransports: true,
  // What kind of device this is, for the list of who is signed in (0.168.0):
  // the server knows who from Cloudflare Access, and only the page can say
  // an iPad from a Mac.
  auth: { device: deviceName() },
});

// The transport — TCP, TLS and the WebSocket upgrade, three round trips, each
// through Cloudflare for a phone — opens now, as the entry imports it
// (main.tsx, a script of its own since 0.186.0), so it is made while the
// app's chunk is fetched and evaluated and the page rendered. Joining takes one round trip more, and is left until the app
// has mounted: the server says the frames' view, theme, screen and nav as a
// socket joins, and whoever listens for those from an effect has to be
// listening by then. (Until 0.185.1 the socket was made and joined in one go
// once the whole bundle had been evaluated, and the page's first `pageshow`
// then dropped that handshake and began another — lib/socketWake.)
if (!import.meta.env.VITEST) socket.io.open();
