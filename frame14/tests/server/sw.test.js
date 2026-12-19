import fs from "node:fs";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";

// The service worker itself (public/sw.js), run as it is against a stand-in
// for what a browser gives one: Cache Storage as maps, a server the test
// answers for, and the events dispatched by hand. A browser test can't see
// inside it — whether a page came from the cache or the network looks the
// same from the page — and since 0.186.0 it decides what every launch opens.
const SOURCE = fs.readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8");
const ORIGIN = "https://frame.example";

const pageOf = (script) =>
  `<!doctype html><link rel="stylesheet" href="/assets/index-${script}.css"><script type="module" src="/assets/index-${script}.js"></script>`;
const DEV_PAGE = `<!doctype html><script type="module" src="/src/main.tsx"></script>`;

/** A redirect as a worker sees one it was told not to follow. */
const redirect = () => ({ type: "opaqueredirect", ok: false, status: 0, clone() { return this; } });

class FakeRequest {
  constructor(input, init = {}) {
    this.url = new URL(typeof input === "string" ? input : input.url, ORIGIN).href;
    this.method = init.method ?? "GET";
    this.mode = init.mode ?? "cors";
    this.redirect = init.redirect;
    this.cache = init.cache;
  }
}
const pathOf = (req) => {
  const url = new URL(typeof req === "string" ? req : req.url, ORIGIN);
  return url.pathname + url.search;
};

/**
 * A worker, with a server that answers `serve(path, request)` — a Response,
 * a redirect(), or a throw for no network. `routes: false` is a browser with
 * no static routes.
 */
function worker(serve, { routes = true } = {}) {
  const listeners = {};
  const stores = new Map();
  const asked = [];
  const log = [];
  const store = (name) => stores.get(name) ?? stores.set(name, new Map()).get(name);
  const fetch = async (input, init) => {
    const path = pathOf(input);
    asked.push(path);
    return serve(path, typeof input === "string" ? new FakeRequest(input, init) : input);
  };
  const cacheOf = (name) => ({
    async match(req) {
      return store(name).get(pathOf(req))?.clone();
    },
    async put(req, res) {
      log.push(`put ${pathOf(req)}`);
      store(name).set(pathOf(req), res);
    },
    async add(req) {
      const res = await fetch(req);
      if (!res.ok) throw new TypeError(`${pathOf(req)} answered ${res.status}`);
      await this.put(req, res);
    },
    async addAll(reqs) {
      await Promise.all(reqs.map((req) => this.add(req)));
    },
    async keys() {
      return [...store(name).keys()].map((path) => ({ url: ORIGIN + path }));
    },
    async delete(req) {
      log.push(`delete ${pathOf(req)}`);
      return store(name).delete(pathOf(req));
    },
  });
  const caches = {
    open: async (name) => cacheOf(name),
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    match: async (req) => {
      for (const map of stores.values()) if (map.has(pathOf(req))) return map.get(pathOf(req)).clone();
    },
  };
  const self = {
    addEventListener: (type, fn) => (listeners[type] = fn),
    location: { origin: ORIGIN },
    skipWaiting: async () => {},
    clients: { claim: async () => {}, matchAll: async () => [] },
  };
  vm.runInContext(SOURCE, vm.createContext({ self, caches, fetch, Request: FakeRequest, Response, URL, Promise, Date }));

  const waits = (e) => Promise.all(e.waiting);
  return {
    stores,
    asked,
    log,
    /** The kept files' paths, in the worker's one cache. */
    kept: () => [...(stores.get("frame14-v6") ?? new Map()).keys()].sort(),
    keptPage: async (key = "/") => (await cacheOf("frame14-v6").match(key))?.text(),
    async install() {
      const e = { waiting: [], waitUntil(p) { this.waiting.push(p); }, routes: null };
      if (routes) e.addRoutes = vi.fn(async (list) => void (e.routes = list));
      listeners.install(e);
      await waits(e);
      return e;
    },
    async activate() {
      const e = { waiting: [], waitUntil(p) { this.waiting.push(p); } };
      listeners.activate(e);
      await waits(e);
    },
    /** A GET for `path`; `mode: "navigate"` for a page load. Resolves with the event. */
    get(path, { mode = "no-cors", method = "GET" } = {}) {
      const e = {
        request: new FakeRequest(path, { mode, method, redirect: mode === "navigate" ? "manual" : "follow" }),
        waiting: [],
        waitUntil(p) { this.waiting.push(p); },
        respondWith(p) { this.response = Promise.resolve(p); },
        settled: () => waits(e),
      };
      listeners.fetch(e);
      return e;
    },
    /** A message from the page, with a port to answer on: what the port got. */
    async message(data) {
      const port = { postMessage: vi.fn() };
      const e = { data, ports: [port], waiting: [], waitUntil(p) { this.waiting.push(p); } };
      listeners.message(e);
      await waits(e);
      return port.postMessage.mock.calls.map((call) => call[0]);
    },
    /** The page's question (lib/shell): the check's answer, as the port got it. */
    async ask() {
      return (await this.message({ type: "revalidate" }))[0]?.state;
    },
  };
}

/**
 * A server with one build: its files and the icon, a 404 for any other file,
 * and its page for every other address, as index.js's fallback answers.
 */
function build(name) {
  return (path) => {
    if (path.startsWith(`/assets/index-${name}.`) || path === "/favicon-96x96.png") return new Response(`file ${path}`, { status: 200 });
    if (path.startsWith("/assets/")) return new Response("gone", { status: 404 });
    return new Response(pageOf(name), { status: 200 });
  };
}

describe("installing", () => {
  it("keeps the page under the start URL and /home, with its files and the header's icon", async () => {
    const sw = worker(build("a"));
    await sw.install();
    expect(sw.kept()).toEqual(["/", "/assets/index-a.css", "/assets/index-a.js", "/favicon-96x96.png", "/home"]);
    expect(await sw.keptPage("/")).toBe(pageOf("a"));
    expect(await sw.keptPage("/home")).toBe(pageOf("a"));
  });

  it("has the browser answer a launch itself where it can: the page, its files and the icon from the cache, the data from the network", async () => {
    const sw = worker(build("a"));
    const { routes } = await sw.install();
    const from = (pathname, mode) =>
      routes.find((r) => r.condition.urlPattern.pathname === pathname && r.condition.requestMode === mode)?.source;
    expect(from("/", "navigate")).toEqual({ cacheName: "frame14-v6" });
    expect(from("/home", "navigate")).toEqual({ cacheName: "frame14-v6" });
    expect(from("/assets/*")).toEqual({ cacheName: "frame14-v6" });
    expect(from("/favicon-96x96.png")).toEqual({ cacheName: "frame14-v6" });
    // The health check ("/api", which every launch asks) with the rest.
    expect(from("/api")).toBe("network");
    expect(from("/api/*")).toBe("network");
    expect(from("/socket.io/*")).toBe("network");
    // Nothing else: a deep link or /fresh comes to the fetch handler.
    expect(routes).toHaveLength(7);
  });

  it("installs where there are no static routes, or they are refused", async () => {
    const plain = worker(build("a"), { routes: false });
    await plain.install();
    expect(plain.kept()).toContain("/");

    const refusing = worker(build("a"));
    const e = { waiting: [], waitUntil(p) { this.waiting.push(p); }, addRoutes: vi.fn(async () => { throw new TypeError("no"); }) };
    refusing.stores.clear();
    // Dispatched by hand: the stand-in's install() gives a working addRoutes.
    const listeners = {};
    vm.runInContext(SOURCE, vm.createContext({
      self: { addEventListener: (t, fn) => (listeners[t] = fn), location: { origin: ORIGIN }, skipWaiting: async () => {}, clients: { claim: async () => {} } },
      caches: { open: async () => ({ match: async () => undefined, put: async () => {}, add: async () => {}, keys: async () => [], delete: async () => true }) },
      fetch: async () => new Response(pageOf("a"), { status: 200 }),
      Request: FakeRequest, Response, URL, Promise, Date,
    }));
    listeners.install(e);
    await expect(Promise.all(e.waiting)).resolves.toBeDefined();
    expect(e.addRoutes).toHaveBeenCalledTimes(1);
  });

  it("keeps no page from a dev server, and routes nothing: there the page is the server's each time", async () => {
    const sw = worker(() => new Response(DEV_PAGE, { status: 200 }));
    const e = await sw.install();
    expect(sw.kept()).toEqual([]);
    expect(e.addRoutes).not.toHaveBeenCalled();
    const nav = sw.get("/home", { mode: "navigate" });
    expect(await (await nav.response).text()).toBe(DEV_PAGE);
    expect(sw.asked.filter((p) => p === "/home")).toHaveLength(1);
  });

  it("keeps no page that came by a redirect: a browser refuses a navigation such an answer", async () => {
    // The server sends the page's address somewhere else (a sign-in): the
    // install doesn't follow, and has no page.
    const asked = [];
    const elsewhere = worker((path, request) => {
      asked.push([path, request.redirect]);
      return path === "/" ? redirect() : build("a")(path);
    });
    const e = await elsewhere.install();
    expect(asked[0]).toEqual(["/", "manual"]);
    expect(elsewhere.kept()).toEqual([]);
    expect(e.addRoutes).not.toHaveBeenCalled();

    // And should one be followed all the same, what it led to isn't kept.
    const followed = () => Object.defineProperty(new Response(pageOf("a"), { status: 200 }), "redirected", { value: true });
    const sw = worker((path) => (path === "/" ? followed() : build("a")(path)));
    const again = await sw.install();
    expect(sw.kept()).toEqual([]);
    expect(again.addRoutes).not.toHaveBeenCalled();
  });

  it("installs with no server to ask, and drops an older version's cache as it takes over", async () => {
    const sw = worker(() => { throw new TypeError("no network"); });
    await expect(sw.install()).resolves.toBeDefined();
    sw.stores.set("frame14-v4", new Map([["/", new Response("old")]]));
    // v5, 0.186.0 to 0.187.2's: possibly holding a page under a script's
    // name (0.187.3).
    sw.stores.set("frame14-v5", new Map([["/assets/index-a.js", new Response(pageOf("a"), { headers: { "content-type": "text/html" } })]]));
    await sw.activate();
    expect([...sw.stores.keys()]).not.toContain("frame14-v4");
    expect([...sw.stores.keys()]).not.toContain("frame14-v5");
  });
});

// 0.187.3: until then the server answered a bundle file it didn't have —
// the one an older kept page names — with the page itself, 200 and
// text/html, and the worker kept that under the script's name.
describe("a page where a file should be", () => {
  const asPage = (name) => new Response(pageOf(name), { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });

  it("is never kept as the file, and the page naming it isn't kept either", async () => {
    let now = "a";
    const sw = worker((path) => {
      // A server that answers a file it hasn't got with its page.
      if (now === "b" && path === "/assets/index-b.js") return asPage("b");
      return build(now)(path);
    });
    await sw.install();
    now = "b";
    expect(await sw.ask()).toBe("offline");
    expect(sw.kept()).not.toContain("/assets/index-b.js");
    // The launch still has the page it can run.
    expect(await sw.keptPage()).toBe(pageOf("a"));
    expect(sw.kept()).toContain("/assets/index-a.js");
  });

  it("is passed on for a file asked for, but not kept, and one kept that way is asked for again", async () => {
    let poisoned = true;
    const sw = worker((path) => {
      if (path === "/assets/hls-x.js") return poisoned ? asPage("a") : new Response("hls", { status: 200 });
      return build("a")(path);
    });
    await sw.install();
    const first = sw.get("/assets/hls-x.js");
    expect((await first.response).status).toBe(200);
    await first.settled();
    expect(sw.kept()).not.toContain("/assets/hls-x.js");

    // One an older worker kept under the cache's name: a miss, replaced by the file.
    sw.stores.get("frame14-v6").set("/assets/hls-x.js", asPage("a"));
    poisoned = false;
    const again = sw.get("/assets/hls-x.js");
    expect(await (await again.response).text()).toBe("hls");
    await again.settled();
    expect(await (await sw.stores.get("frame14-v6").get("/assets/hls-x.js").clone()).text()).toBe("hls");
  });
});

describe("a navigation", () => {
  it("is answered with the kept page at once, the server's not waited for", async () => {
    let answer;
    const waiting = new Promise((resolve) => (answer = resolve));
    let installed = false;
    const sw = worker((path) => (installed && path === "/lights" ? waiting : build("a")(path)));
    await sw.install();
    installed = true;
    const nav = sw.get("/lights", { mode: "navigate" });
    // The server hasn't said a word yet.
    expect(await (await nav.response).text()).toBe(pageOf("a"));
    answer(new Response(pageOf("a"), { status: 200 }));
    await nav.settled();
    expect(await sw.ask()).toBe("current");
  });

  it("goes to the server while nothing is kept, and keeps what it brings", async () => {
    const sw = worker(build("a"), { routes: false });
    const nav = sw.get("/home", { mode: "navigate" });
    expect(await (await nav.response).text()).toBe(pageOf("a"));
    await nav.settled();
    expect(sw.kept()).toEqual(["/", "/assets/index-a.css", "/assets/index-a.js", "/home"]);
  });

  it("is the kept page when the server can't be reached", async () => {
    let up = true;
    const sw = worker((path) => {
      if (!up) throw new TypeError("no network");
      return build("a")(path);
    });
    await sw.install();
    up = false;
    const nav = sw.get("/home", { mode: "navigate" });
    expect(await (await nav.response).text()).toBe(pageOf("a"));
    await nav.settled();
    expect(await sw.ask()).toBe("offline");
    expect(await sw.keptPage()).toBe(pageOf("a"));
  });
});

describe("a new build", () => {
  it("is found behind the kept page: its files cached first, then the page, then the old build's files go", async () => {
    let now = "a";
    const sw = worker((path) => build(now)(path));
    await sw.install();
    now = "b";
    sw.log.length = 0;
    const nav = sw.get("/home", { mode: "navigate" });
    // This launch still opens the page it had.
    expect(await (await nav.response).text()).toBe(pageOf("a"));
    await nav.settled();
    expect(await sw.ask()).toBe("updated");
    expect(sw.log).toEqual([
      "put /assets/index-b.css",
      "put /assets/index-b.js",
      "put /",
      "put /home",
      "delete /assets/index-a.css",
      "delete /assets/index-a.js",
    ]);
    // And the next one the new.
    const next = sw.get("/home", { mode: "navigate" });
    expect(await (await next.response).text()).toBe(pageOf("b"));
  });

  it("isn't kept if one of its files can't be: a kept page never names a file that isn't there", async () => {
    let now = "a";
    const sw = worker((path) => {
      if (now === "b" && path === "/assets/index-b.js") return new Response("no", { status: 502 });
      return build(now)(path);
    });
    await sw.install();
    now = "b";
    const nav = sw.get("/home", { mode: "navigate" });
    await nav.response;
    await nav.settled();
    expect(await sw.keptPage()).toBe(pageOf("a"));
    expect(sw.kept()).toContain("/assets/index-a.js");
    expect(await sw.ask()).toBe("offline");
  });
});

describe("a session that has run out", () => {
  it.each([
    ["a redirect to the sign-in", () => redirect()],
    ["a 401", () => new Response("no", { status: 401 })],
    ["a 403", () => new Response("no", { status: 403 })],
  ])("is seen by the check as %s, and the kept page left as it is", async (_name, refusal) => {
    let signedIn = true;
    const sw = worker((path) => (signedIn ? build("a")(path) : refusal()));
    await sw.install();
    signedIn = false;
    const nav = sw.get("/home", { mode: "navigate" });
    // The page still opens: the app is told, and takes itself to /fresh.
    expect(await (await nav.response).text()).toBe(pageOf("a"));
    await nav.settled();
    expect(await sw.ask()).toBe("signin");
    expect(await sw.keptPage()).toBe(pageOf("a"));
  });
});

describe("/fresh", () => {
  it("is always the server's, and what comes back is kept", async () => {
    let now = "a";
    const sw = worker((path) => build(now)(path));
    await sw.install();
    now = "b";
    const nav = sw.get("/fresh/lights", { mode: "navigate" });
    expect(await (await nav.response).text()).toBe(pageOf("b"));
    await nav.settled();
    expect(await sw.keptPage()).toBe(pageOf("b"));
    expect(sw.asked).toContain("/fresh/lights");
  });

  it("passes the server's redirect on untouched, for the browser to follow to the sign-in", async () => {
    let signedIn = true;
    const sent = redirect();
    const sw = worker((path) => (signedIn ? build("a")(path) : sent));
    await sw.install();
    signedIn = false;
    const nav = sw.get("/fresh", { mode: "navigate" });
    expect(await nav.response).toBe(sent);
    await nav.settled();
    expect(await sw.keptPage()).toBe(pageOf("a"));
  });

  it("is the kept page after all when the server can't be reached", async () => {
    let up = true;
    const sw = worker((path) => {
      if (!up) throw new TypeError("no network");
      return build("a")(path);
    });
    await sw.install();
    up = false;
    const nav = sw.get("/fresh/home", { mode: "navigate" });
    expect(await (await nav.response).text()).toBe(pageOf("a"));
  });
});

describe("the check the page asks for", () => {
  it("asks the server once for a launch's navigation and the page's question after it", async () => {
    const sw = worker(build("a"));
    await sw.install();
    sw.asked.length = 0;
    const nav = sw.get("/home", { mode: "navigate" });
    await nav.response;
    await nav.settled();
    expect(await sw.ask()).toBe("current");
    expect(await sw.ask()).toBe("current");
    expect(sw.asked).toEqual(["/home"]);
  });

  it("asks the server itself when no navigation did — a launch the browser answered from the cache", async () => {
    let now = "a";
    const sw = worker((path) => build(now)(path));
    await sw.install();
    now = "b";
    sw.asked.length = 0;
    expect(await sw.ask()).toBe("updated");
    expect(sw.asked[0]).toBe("/");
    expect(await sw.keptPage("/home")).toBe(pageOf("b"));
  });

  it("takes no other message for a question", async () => {
    const sw = worker(build("a"));
    await sw.install();
    sw.asked.length = 0;
    expect(await sw.message({ type: "something-else" })).toEqual([]);
    expect(await sw.message(null)).toEqual([]);
    expect(sw.asked).toEqual([]);
  });
});

describe("everything else", () => {
  it("serves the bundle's files from the cache, and fetches and keeps one that isn't there", async () => {
    const sw = worker((path) => (path === "/assets/hls-x.js" ? new Response("hls", { status: 200 }) : build("a")(path)));
    await sw.install();
    sw.asked.length = 0;
    const hit = sw.get("/assets/index-a.js");
    expect(await (await hit.response).text()).toBe("file /assets/index-a.js");
    expect(sw.asked).toEqual([]);
    const miss = sw.get("/assets/hls-x.js");
    expect(await (await miss.response).text()).toBe("hls");
    await miss.settled();
    expect(sw.kept()).toContain("/assets/hls-x.js");
  });

  it("leaves the data, the socket and anything that isn't a GET to the browser", async () => {
    const sw = worker(build("a"));
    await sw.install();
    expect(sw.get("/api/entities").response).toBeUndefined();
    expect(sw.get("/api").response).toBeUndefined();
    expect(sw.get("/socket.io/?EIO=4&transport=polling").response).toBeUndefined();
    expect(sw.get("/api/call", { method: "POST" }).response).toBeUndefined();
    expect(sw.get("/home", { mode: "navigate", method: "POST" }).response).toBeUndefined();
  });
});
