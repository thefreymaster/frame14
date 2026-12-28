import compression from "compression";
import express from "express";
import fs from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { constants as zlib } from "node:zlib";
import { Server } from "socket.io";

process.on("uncaughtException", (err) => {
  console.error("[fatal] uncaughtException:", err.message, err.stack);
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  console.error(
    "[fatal] unhandledRejection:",
    reason instanceof Error ? reason.stack : reason,
  );
  process.exit(1);
});

import { INGRESS_PORT, PORT, REPO_URL, VERSION, WEATHER_ALERTS } from "./config.js";
import { allowSocket, refuseCrossSite } from "./origin-guard.js";
import { lightsConfig, refreshLightAreas, scheduleLightAreasRefresh, vacuumAreaIds } from "./ha-areas.js";
import {
  startHaSocket,
  turnSwitch,
  publishMqtt,
  watchEntity,
  getState,
  setLastRoute,
  callService,
  isHaConnected,
  TRANSIENT_VIEWS,
} from "./ha-socket.js";
import { startScreen } from "./screen.js";
import { startTheme } from "./theme.js";
import { startPush } from "./push.js";
import { startSeen } from "./seen.js";
import { startPhotos } from "./photos.js";
import { startAccess } from "./access.js";
import { calledBy, startPeople } from "./people.js";
import { startTablets } from "./tablet.js";
import { ENTITIES } from "./entities.js";
import { STOCKS_ENABLED, STOCKS_ROOM, startStocks } from "./stocks.js";
import { startWeatherAlerts } from "./weather-alerts.js";
import healthRouter from "./routes/health.js";
import docsRouter from "./routes/docs.js";
import weatherRouter from "./routes/weather.js";
import weatherAlertsRouter from "./routes/weather-alerts.js";
import iconsRouter from "./routes/icons.js";
import photosRouter from "./routes/photos.js";
import viewsRouter, { changeView } from "./routes/views.js";
import screenRouter from "./routes/screen.js";
import energyRouter from "./routes/energy.js";
import circuitsRouter from "./routes/circuits.js";
import homeRouter from "./routes/home.js";
import entitiesRouter from "./routes/entities.js";
import connectionRouter from "./routes/connection.js";
import speedtestRouter from "./routes/speedtest.js";
import softwareRouter from "./routes/software.js";
import climateRouter from "./routes/climate.js";
import vacuumRouter from "./routes/vacuum.js";
import fanRouter from "./routes/fan.js";
import marqueeRouter from "./routes/marquee.js";
import cameraRouter from "./routes/camera.js";
import printerRouter from "./routes/printer.js";
import assistRouter, { attachAssistSocket } from "./routes/assist.js";
import ingressRouter from "./routes/ingress.js";
import pushRouter from "./routes/push.js";
import seenRouter from "./routes/seen.js";
import accountRouter from "./routes/account.js";
import stocksRouter from "./routes/stocks.js";
import callRouter from "./routes/call.js";
import pageRouter from "./routes/page.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = createServer(app);

const clientBuildDir =
  [path.join(__dirname, "dist"), path.join(__dirname, "build")].find((dir) =>
    fs.existsSync(path.join(dir, "index.html")),
  ) ?? path.join(__dirname, "dist");

// Pages from this server alone (0.151.0, origin-guard.js): the socket had
// `cors: { origin: "*" }`, and a WebSocket isn't held by CORS anyway, so any
// page a browser on the network opened could connect and switch things.
//
// Compressed (0.182.2): every message, the small ones too — engine.io leaves
// out anything under 1 KB by default, and a state is a few hundred bytes (the
// median message a page received on the house's /home was 457), so its
// default compressed almost nothing. Each is deflated against the
// connection's earlier ones, so the next state of a light costs tens of
// bytes: the burst a phone receives as /home opens on the house went from
// 40 KB to 10 KB, what counts on mobile data through Cloudflare. A deflate
// context a connection, for a handful of devices.
const io = new Server(httpServer, {
  allowRequest: allowSocket,
  perMessageDeflate: { threshold: 0 },
});

// Make io available to route handlers via app.locals
app.locals.io = io;
// The frames' screen: the state last asked for and the hours it is on. With
// screen_entity set (0.185.0) — the Fully Kiosk integration's Screen switch —
// a command goes through it too, since Fully pauses the page with its screen
// off and the page's own call may never run; and the switch's state is the
// state shown.
const screen = startScreen(io, {
  power: (state) => {
    if (!ENTITIES.screen) return;
    const sent = turnSwitch(ENTITIES.screen, state);
    if (!sent) {
      console.warn(`[screen] ${ENTITIES.screen} not there or unavailable: the page alone was told ${state}`);
      return;
    }
    void sent.then((result) => {
      if (!result.ok) console.warn(`[screen] ${ENTITIES.screen} refused ${state}: ${result.error}`);
    });
  },
});
app.locals.screen = screen;
if (ENTITIES.screen) watchEntity(ENTITIES.screen, (s) => screen.follow(s?.state));
// The phones' notifications (push.js): their subscriptions and the VAPID keys.
const push = startPush();
app.locals.push = push;
// What a camera saw when a notification went out (seen.js, 0.178.0).
const seen = startSeen();
app.locals.seen = seen;
// The frames' photos (photos.js): Immich albums through Home Assistant, and
// the one the frames play.
app.locals.photos = startPhotos();
// Who is signed in (0.168.0): Cloudflare Access names the people who come
// through it (access.js), and each one's open pages are their presence
// (people.js). The pages of the people it named hear the list again as
// someone comes or goes; a page it didn't name — the house's own network,
// the frame — is told nothing of it.
const SIGNED_IN = "signed-in";
const access = startAccess();
app.locals.access = access;
const people = startPeople({
  onChange: () => io.to(SIGNED_IN).emit("people", people.list()),
});
app.locals.people = people;
// The wall tablet's battery, handed on to Home Assistant (tablet.js, 0.191.0).
const tablets = startTablets({ publish: publishMqtt, version: VERSION, repoUrl: REPO_URL });
// The Stocks page's prices (stocks.js, 0.179.0): Finnhub's, while a page is
// on /stocks; none without a key and a ticker.
const stocks = STOCKS_ENABLED ? startStocks({ io, tickers: ENTITIES.stocks }) : null;
app.locals.stocks = stocks;
// Severe weather alerts (weather-alerts.js, 0.192.0): none unless turned on.
const weatherAlerts = WEATHER_ALERTS ? startWeatherAlerts({ io }) : null;
app.locals.weatherAlerts = weatherAlerts;
io.currentView = "clock";
// The panels' theme and palette, kept across restarts (theme.js).
const theme = startTheme();
io.navVisible = true;
// The photo each frame's slideshow is on (socket id → asset id), for the
// remotes' photo grid to highlight.
io.photosShown = new Map();

function photosShown() {
  return [...new Set(io.photosShown.values())];
}

io.on("connection", (socket) => {
  socket.emit("current_view", io.currentView);
  socket.emit("current_theme_mode", theme.state().mode);
  socket.emit("current_theme_palette", theme.state().palette);
  socket.emit("nav_visibility", io.navVisible);
  socket.emit("photos_shown", photosShown());
  socket.emit("screen_state", screen.state());
  // A page that was away catches up on the alerts it missed.
  if (weatherAlerts) socket.emit("weather_alerts", weatherAlerts.snapshot());

  // Who this is, when Access signed them in — read off the handshake without
  // holding it up (the first token of a start fetches the team's keys). The
  // page says what kind of device it is as it connects (`auth.device`).
  if (access.enabled) {
    void access.identify(socket.handshake.headers).then((user) => {
      if (!user || socket.disconnected) return;
      socket.data.user = user;
      socket.join(SIGNED_IN);
      people.arrive(socket.id, user.email, socket.handshake.auth?.device);
    });
  }

  // A frame says what its screen's brightness is as it arrives
  // (ScreenListener): the level while none has been set here (0.131).
  socket.on("brightness_report", (level) => screen.report(level));
  // A frame's reading of the room's light (ScreenListener, every ten
  // seconds): with "Adjust to the room" on, the brightness follows it (0.137).
  socket.on("lux_report", (lux) => screen.reportLux(lux));
  // The wall tablet's app says how its battery is (0.191.0).
  socket.on("battery_report", (report) => tablets.report(report));

  socket.on("change", (view) => {
    console.log({ io: "change", view });
    io.currentView = view;
    socket.broadcast.emit("change_view", view);
    if (!TRANSIENT_VIEWS.has(view)) setLastRoute(view);
  });

  socket.on("next_photo", () => {
    console.log({ io: "next_photo" });
    socket.broadcast.emit("next_photo");
  });

  // A frame's slideshow reports the photo it's on, and null when it leaves.
  socket.on("photo_shown", (assetId) => {
    if (assetId !== null && typeof assetId !== "string") return;
    if (assetId) io.photosShown.set(socket.id, assetId);
    else io.photosShown.delete(socket.id);
    io.emit("photos_shown", photosShown());
  });

  // A page on /stocks: the prices as they are, then each change (at most one
  // a second) until it leaves. It names nothing — the tickers are the add-on's.
  socket.on("stocks:watch", () => {
    if (!stocks) return;
    socket.join(STOCKS_ROOM);
    stocks.watch(socket.id);
    socket.emit("stocks", stocks.snapshot());
  });
  socket.on("stocks:unwatch", () => {
    socket.leave(STOCKS_ROOM);
    stocks?.unwatch(socket.id);
  });

  socket.on("disconnect", () => {
    stocks?.unwatch(socket.id);
    people.leave(socket.id);
    if (io.photosShown.delete(socket.id)) {
      io.emit("photos_shown", photosShown());
    }
  });

  // A remote picked a photo in its grid: the frames show it and go on from
  // there.
  socket.on("show_photo", (pick) => {
    const { albumId, assetId } = pick ?? {};
    if (typeof albumId !== "string" || typeof assetId !== "string") return;
    console.log({ io: "show_photo", albumId, assetId });
    socket.broadcast.emit("show_photo", { albumId, assetId });
  });

  socket.on("refresh", () => {
    console.log({ io: "refresh" });
    socket.broadcast.emit("reload");
  });

  socket.on("theme_mode", (pref) => {
    if (!theme.setMode(pref)) return;
    console.log({ io: "theme_mode", pref });
    socket.broadcast.emit("theme_mode", pref);
  });

  socket.on("theme_palette", (palette) => {
    if (!theme.setPalette(palette)) return;
    console.log({ io: "theme_palette", palette });
    socket.broadcast.emit("theme_palette", palette);
  });

  socket.on("nav_visibility", (v) => {
    if (typeof v !== "boolean") return;
    console.log({ io: "nav_visibility", v });
    io.navVisible = v;
    socket.broadcast.emit("nav_visibility", v);
  });

  socket.on("entity:subscribe", (entityId, ack) => {
    if (typeof entityId !== "string" || !entityId) return;
    socket.join(`entity:${entityId}`);
    const cached = getState(entityId);
    if (cached) socket.emit(entityId, cached);
    // Answered after the state, and also when there is none, so the client
    // can tell when it has everything there is (the launch splash waits on it).
    if (typeof ack === "function") ack();
  });

  socket.on("entity:unsubscribe", (entityId) => {
    if (typeof entityId !== "string" || !entityId) return;
    socket.leave(`entity:${entityId}`);
  });

  // Acked (0.125) once Home Assistant answers the call: `{ ok: true }`, or
  // `{ ok: false, error }` when it rejects it, doesn't answer in time, isn't
  // connected, or the call isn't one the server passes on — the light tile
  // shows the error. A client that sends no ack callback just gets the log.
  socket.on("entity:call", async (payload, ack) => {
    if (!payload || typeof payload !== "object") return;
    const reply = (result) => {
      if (typeof ack === "function") ack(result);
    };
    const sent = callService(payload);
    if (!sent) {
      console.warn("[entity:call] rejected", payload, ...calledBy(socket.data.user));
      reply({
        ok: false,
        error: isHaConnected()
          ? "The server doesn't pass that call on"
          : "Home Assistant isn't connected",
      });
      return;
    }
    // Named when Access knows who it is (0.168.0): "… by someone@example.com".
    console.log("[entity:call] sent", payload, ...calledBy(socket.data.user));
    const result = await sent;
    if (!result.ok) {
      console.warn("[entity:call] failed", payload, result.error, ...calledBy(socket.data.user));
    }
    reply(result);
  });

  // The connection menu's round-trip check: answered at once.
  socket.on("echo", (ack) => {
    if (typeof ack === "function") ack();
  });

  attachAssistSocket(socket);
});

// The bundle's files, compressed once at build (scripts/precompress.mjs:
// brotli 11, gzip 9, a .br and a .gz beside each) and sent as they are: a
// quarter the size of the raw file, and a tenth smaller again than
// compressing it on each request at a speed fit for live responses. Vite
// names them by content, hence `immutable`.
app.get("/assets/*file", (req, res, next) => {
  const file = path.join(clientBuildDir, req.path);
  if (!file.startsWith(path.join(clientBuildDir, "assets") + path.sep)) {
    next();
    return;
  }
  const accepts = String(req.headers["accept-encoding"] ?? "");
  for (const [encoding, ext] of [
    ["br", ".br"],
    ["gzip", ".gz"],
  ]) {
    if (!accepts.includes(encoding) || !fs.existsSync(file + ext)) continue;
    res.type(path.extname(file));
    res.set({
      "Content-Encoding": encoding,
      Vary: "Accept-Encoding",
      "Cache-Control": "public, max-age=31536000, immutable",
    });
    res.sendFile(file + ext);
    return;
  }
  next();
});

// The live responses — the forecasts and the energy curves are tens of KB of
// JSON — compressed on the way out, as hard as is quick enough for that
// (gzip 9; brotli 5, past which it gets slow for little). Streams (the
// cameras' MJPEG, the assist audio, the speed test's bytes) aren't
// compressible and pass through untouched, as does anything under 1 KB.
app.use(
  compression({
    level: zlib.Z_BEST_COMPRESSION,
    brotli: { params: { [zlib.BROTLI_PARAM_QUALITY]: 5 } },
    filter: (req, res) =>
      !/^\/api\/(camera|printer\/camera|assist|speedtest)\//.test(req.path) &&
      compression.filter(req, res),
  }),
);
app.use(express.json());
app.use(
  express.static(clientBuildDir, {
    // "/" is the page like any other address: routes/page.js's, sent
    // no-store (0.187.3), not index.html as a static file with an ETag.
    index: false,
    setHeaders(res, filePath) {
      // Vite names the bundle's files by content, so a browser can keep one
      // for good; everything else (sw.js, the manifest, the icons) is
      // checked with the server each time, which the ETag makes a 304.
      res.setHeader(
        "Cache-Control",
        /[\\/]assets[\\/]/.test(filePath)
          ? "public, max-age=31536000, immutable"
          : "no-cache",
      );
    },
  }),
);

// API routes. A browser's request from another site is refused first
// (origin-guard.js, 0.151.0): some act on a plain GET, which a page can send.
app.use("/api", refuseCrossSite);
app.use("/api", healthRouter);
app.use("/api/docs", docsRouter);
app.use("/api/weather/alerts", weatherAlertsRouter);
app.use("/api/weather", weatherRouter);
app.use("/api/icon", iconsRouter);
app.use("/api/photos", photosRouter);
app.use("/api", viewsRouter);
app.use("/api", screenRouter);
app.use("/api/energy", energyRouter);
app.use("/api/circuits", circuitsRouter);
app.use("/api/entities", entitiesRouter);
app.use("/api/connection", connectionRouter);
app.use("/api/speedtest", speedtestRouter);
app.use("/api/software", softwareRouter);
app.use("/api/home/climate", climateRouter);
app.use("/api/home/vacuum", vacuumRouter);
app.use("/api/home/fan", fanRouter);
app.use("/api/marquee", marqueeRouter);
app.use("/api/camera", cameraRouter);
app.use("/api/printer", printerRouter);
app.use("/api/assist", assistRouter);
app.use("/api/push", pushRouter);
app.use("/api/seen", seenRouter);
app.use("/api/account", accountRouter);
app.use("/api/stocks", stocksRouter);
app.use("/api/call", callRouter);
app.use("/api/home", homeRouter);

// The page, for every other address (routes/page.js): never stored by the
// browser, a 404 for a bundle file that isn't there, a line in the log for
// each load the app asks for under /fresh.
app.use(pageRouter({ buildDir: clientBuildDir }));

// Global Express error handler
app.use((err, _req, res, _next) => {
  console.error("[error] unhandled route error:", err.message, err.stack);
  if (!res.headersSent) res.status(500).json({ error: "Internal server error" });
});

httpServer.listen(PORT, () => {
  console.log(`Frame14 server running on port ${PORT}`);
  io.emit("ready");
  startHaSocket(io, {
    // The lights by room (ha-areas.js): read HA's registries once the cache is
    // primed, and again a moment after any of them changes. A Home Assistant
    // that has just connected is told about the tablet again too.
    onPrimed: () => {
      void refreshLightAreas(io);
      tablets.announce();
    },
    onRegistryChanged: () => scheduleLightAreasRefresh(io),
    // The lights a page may call: the ones the pages show, rooms and all.
    lights: () => lightsConfig().lights,
    // The areas a vacuum may be sent to clean: those Home Assistant has
    // matched to its rooms.
    vacuumAreas: vacuumAreaIds,
    // An automation's `frame14_notify`: to every phone that turned them on.
    // One that names a `camera` opens the camera's still from that moment
    // (seen.js), taken before it goes.
    onNotify: (data) => {
      void seen
        .notification(data)
        .then((sent) => push.notify(sent))
        .then((result) => {
          if (!result) console.warn("[push] frame14_notify with no title or message");
          else console.log(`[push] notification sent to ${result.sent} of ${result.sent + result.failed}`);
        })
        .catch((err) => console.error("[push] frame14_notify failed:", err.message));
    },
    // A script's `frame14_view` (Jetson's): the frames to that page, as
    // GET /api/change/:view sends them.
    onView: (view) => changeView(io, view),
    // The automation's clip for that moment, once it has recorded it.
    onClip: (data) => {
      void seen
        .attachClip(data)
        .then((moment) => {
          if (moment) console.log(`[seen] clip kept for ${moment.id}`);
        })
        .catch((err) => console.error("[seen] frame14_clip failed:", err.message));
    },
  });
});

// Home Assistant's ingress (the add-on's Open Web UI button and sidebar
// entry) gets its own port, which only sends the browser on to web_ui_url.
// Failing to bind it must not take the dashboard down with it.
if (INGRESS_PORT) {
  const ingressApp = express();
  ingressApp.use(ingressRouter);
  createServer(ingressApp)
    .on("error", (err) => {
      console.error(`[ingress] can't listen on port ${INGRESS_PORT}:`, err.message);
    })
    .listen(INGRESS_PORT, () => {
      console.log(`Ingress page listening on port ${INGRESS_PORT}`);
    });
}
