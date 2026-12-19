// The service worker: the page and its bundle from the cache on every launch,
// so a start needs the network only for the data (the API and the socket,
// which always go to the server).
//
// Vite names the bundle's files by content (/assets/index-<hash>.js), so a
// cached one is never stale: they are served cache first, and cached as they
// are first fetched. At install the current page's files are fetched ahead of
// time.
//
// **The page itself comes from the cache too** (0.186.0): what the last check
// with the server left there, at once, and the server's own is fetched behind
// it for the next launch. Until then the page went to the network first, and
// every launch waited a round trip — through Cloudflare, for a phone — before
// anything else could begin; on a network that was slow to answer, as long as
// that took. What follows from serving a page that may be a version old:
//
// - **A new build.** The check finds the server's page differs: its files are
//   cached first, then the page in the old one's place. The app, which learns
//   the installed version over its socket (lib/appVersion), reloads itself
//   through /fresh, below.
// - **A session that has run out.** Behind Cloudflare Access the cached page
//   opens but nothing it asks for is answered. The check sees it — the
//   server's page comes back as a redirect to the sign-in — and says so to
//   the page that asks (lib/shell), which goes to /fresh.
// - **/fresh/<path>** is always the server's: a navigation there is passed to
//   the network, redirects and all, and what comes back is kept. The app
//   takes the prefix off before its router sees it (lib/startPath).
//
// A dev server's page names no hashed files and is never kept: there the
// page is the server's each time, as it always was.
//
// v6 (0.187.3): a clean cache. Until then the server answered a bundle file
// it didn't have with the page — 200, text/html — and a worker could keep that
// under the script's name, where the browser never runs it. The server says
// 404 now, and nothing that is HTML is kept as a file (`isFile`).
const CACHE = "frame14-v6";
const ASSET = /^\/assets\/[^?]+$/;
// What the page is kept under: the start URL, and the page it opens on.
const SHELL = "/";
const SHELL_KEYS = ["/", "/home"];
// A navigation the server always answers.
const FRESH = /^\/fresh(\/|$)/;
// The header's own icon: on every page, so kept with the page.
const ICON = "/favicon-96x96.png";
// A check this recent is the answer to the next one asked for.
const CHECK_KEPT_MS = 10_000;

/** A bundle file as the server sends one: never a page in its place. */
function isFile(res) {
  return (
    res.ok && !/text\/html/i.test(res.headers?.get?.("content-type") ?? "")
  );
}

/** The hashed files a page names. */
function assetsOf(html) {
  return [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(
    (m) => m[1],
  );
}

async function prune(cache, html) {
  const keep = new Set(assetsOf(html));
  for (const req of await cache.keys()) {
    const path = new URL(req.url).pathname;
    if (ASSET.test(path) && !keep.has(path)) await cache.delete(req);
  }
}

/**
 * Puts the server's page in the cache: its files first, so a kept page never
 * names one that isn't there, then the page, then the files of older builds
 * go. False for a page that names none (a dev server's), which isn't kept.
 */
async function keep(cache, res) {
  // Nor one that came by a redirect: a kept page answers navigations, and a
  // browser refuses a navigation an answer that was redirected.
  if (res.redirected) return false;
  const html = await res.clone().text();
  const files = assetsOf(html);
  if (files.length === 0) return false;
  await Promise.all(
    files.map(async (file) => {
      const held = await cache.match(file);
      if (held && isFile(held)) return;
      const got = await fetch(file);
      // One the server can't send as a file (gone, refused, a page in its
      // place) and the page isn't kept: it would name a file it can't run.
      if (!isFile(got)) throw new TypeError(`${file}: ${got.status}`);
      await cache.put(file, got);
    }),
  );
  for (const key of SHELL_KEYS) await cache.put(key, res.clone());
  await prune(cache, html);
  return true;
}

// The check with the server: one at a time, and its answer kept a moment —
// a launch's navigation starts one, and the page asks for one as it settles.
let checking = null;
let checked = null;

/**
 * Is the kept page the server's? "current", "updated" (it wasn't: the new
 * one is kept now), "signin" (the server answers with a redirect or a
 * refusal: the session has run out) or "offline" (no answer worth reading).
 * `request` is the navigation's own where there is one.
 */
function revalidate(request) {
  if (checking) return checking;
  if (checked && Date.now() - checked.at < CHECK_KEPT_MS)
    return Promise.resolve(checked.state);
  checking = (async () => {
    let state = "offline";
    try {
      const res = await fetch(
        request ??
          new Request(SHELL, {
            cache: "no-store",
            redirect: "manual",
            credentials: "same-origin",
          }),
      );
      if (
        res.type === "opaqueredirect" ||
        res.status === 401 ||
        res.status === 403
      ) {
        state = "signin";
      } else if (res.ok) {
        const cache = await caches.open(CACHE);
        const held = await cache.match(SHELL);
        const [now, before] = await Promise.all([
          res.clone().text(),
          held ? held.text() : null,
        ]);
        if (now === before) state = "current";
        else state = (await keep(cache, res)) ? "updated" : "current";
      }
    } catch {
      // No network, or the cache wouldn't take it: nothing learned.
    }
    checked = { state, at: Date.now() };
    checking = null;
    return state;
  })();
  return checking;
}

/** The server's page, kept as it passes; the kept one if the server can't be reached. */
async function fromServer(e, cache) {
  try {
    const res = await fetch(e.request);
    if (res.ok) e.waitUntil(keep(cache, res.clone()).catch(() => {}));
    return res;
  } catch {
    return (await cache.match(SHELL)) ?? Response.error();
  }
}

/** A navigation's answer: the kept page at once, checked behind it; else the server's. */
async function page(e, url) {
  const cache = await caches.open(CACHE);
  const held = FRESH.test(url.pathname) ? undefined : await cache.match(SHELL);
  if (!held) return fromServer(e, cache);
  e.waitUntil(revalidate(e.request));
  return held;
}

/**
 * Static routes (Chrome 123, Safari 27): what a launch asks for is answered
 * by the browser itself, from the cache or the network, without starting
 * this worker — whose start is otherwise the first thing a launch waits for.
 * The start URL and the page it opens on, the bundle's files and the header's
 * icon from the cache (a miss goes to the network); the data straight to the
 * network, as the fetch handler leaves it. Any other navigation — a deep
 * link, /fresh — comes to the handler. Where there are no static routes, or
 * no kept page, the handler answers everything.
 */
async function route(e) {
  if (typeof e.addRoutes !== "function") return;
  const fromCache = { cacheName: CACHE };
  try {
    await e.addRoutes([
      ...SHELL_KEYS.map((pathname) => ({
        condition: { requestMode: "navigate", urlPattern: { pathname } },
        source: fromCache,
      })),
      { condition: { urlPattern: { pathname: "/assets/*" } }, source: fromCache },
      { condition: { urlPattern: { pathname: ICON } }, source: fromCache },
      // "/api" itself too — the health check, which every launch asks.
      { condition: { urlPattern: { pathname: "/api" } }, source: "network" },
      { condition: { urlPattern: { pathname: "/api/*" } }, source: "network" },
      { condition: { urlPattern: { pathname: "/socket.io/*" } }, source: "network" },
    ]);
  } catch {
    // A browser that takes none of these: the handler does it all.
  }
}

self.addEventListener("install", (e) => {
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      let kept = false;
      try {
        // The page itself, not wherever a redirect leads (a sign-in).
        const res = await fetch(SHELL, { cache: "no-cache", redirect: "manual" });
        if (res.ok) kept = await keep(cache, res);
        if (kept) await cache.add(ICON).catch(() => {});
      } catch {
        // No server right now: the files are cached as they are fetched.
      }
      if (kept) await route(e);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || e.request.method !== "GET") return;
  // Data, the socket and the videos: always the server.
  if (
    url.pathname === "/api" ||
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/socket.io/") ||
    url.pathname.startsWith("/videos/")
  ) {
    return;
  }

  if (e.request.mode === "navigate") {
    e.respondWith(page(e, url));
    return;
  }

  if (ASSET.test(url.pathname)) {
    e.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(e.request);
        if (hit && isFile(hit)) return hit;
        const res = await fetch(e.request);
        if (isFile(res)) e.waitUntil(cache.put(e.request, res.clone()));
        return res;
      })(),
    );
    return;
  }

  // Icons, the manifest and the rest: the server, else whatever is cached.
  e.respondWith(
    fetch(e.request).catch(
      async () => (await caches.match(e.request)) ?? Response.error(),
    ),
  );
});

// The page asks whether its own copy is the server's (lib/shell), as it
// settles after a launch and as it comes back into view: the answer goes back
// on the port it sent.
self.addEventListener("message", (e) => {
  if (e.data?.type !== "revalidate") return;
  const port = e.ports?.[0];
  e.waitUntil(revalidate().then((state) => port?.postMessage({ state })));
});

// Notifications (0.160.0): push.js sends { title, body, tag, url } — a Home
// Assistant automation's `frame14_notify` — to the devices that turned them
// on in Settings. A later one with the same tag replaces it. A tap opens the
// app on its page: the window already open, else a new one.
self.addEventListener("push", (e) => {
  let data = {};
  try {
    data = e.data?.json() ?? {};
  } catch {
    data = { body: e.data?.text() ?? "" };
  }
  e.waitUntil(
    self.registration.showNotification(data.title || "Frame14", {
      body: data.body || "",
      tag: data.tag || undefined,
      icon: "/web-app-manifest-192x192.png",
      badge: "/favicon-96x96.png",
      data: { url: data.url || "/home" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/home", self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const open = windows.find(
        (w) => new URL(w.url).origin === self.location.origin,
      );
      if (open) {
        await open.focus();
        await open.navigate?.(url.href).catch(() => {});
        return;
      }
      await self.clients.openWindow(url.href);
    })(),
  );
});
