import { randomBytes } from "node:crypto";
import type { Socket } from "node:net";
import { expect, test, type Page } from "@playwright/test";
import WebSocket from "ws";
import { lightTile, resetStub, splashGone } from "./helpers";
import { APP_URL, STUB_URL } from "./ports";

// The live connection (0.182.2). Measured on the house's add-on, a phone
// opening /home received about 200 messages, 77 KB, as it opened: every
// state twice, since a launch's subscribes went out twice (socket.io-client
// sends what was emitted while it was down as it connects, and the connect
// handler sent them all again), and none of it compressed. Now each live
// state, the Stocks page's watch and a frame's photo are asked for or said
// once, and the server deflates every message, the small ones too.

/** The frames the page sends on its socket, from before it loads. */
function sentFrames(page: Page) {
  const sent: string[] = [];
  page.on("websocket", (ws) => {
    if (ws.url().includes("/socket.io/")) ws.on("framesent", (f) => sent.push(String(f.payload)));
  });
  return sent;
}

/** The arguments of each `name` event among Socket.IO frames ("42", an ack id, the JSON array). */
function events(frames: string[], name: string): unknown[][] {
  return frames.flatMap((frame) => {
    const json = /^42\d*(\[.*)$/s.exec(frame)?.[1];
    if (!json) return [];
    const [event, ...args] = JSON.parse(json) as [string, ...unknown[]];
    return event === name ? [args] : [];
  });
}

/** What is in `list` more than once (the second and later of each). */
const repeated = (list: unknown[]) => list.filter((item, i) => list.indexOf(item) !== i);

test("a page asks for each live state once as it opens, on a compressed socket", async ({ page }) => {
  // The handshake's answer, as the browser got it: the extension agreed on.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  const extensions: string[] = [];
  cdp.on("Network.webSocketHandshakeResponseReceived", ({ response }) => {
    const header = Object.entries(response.headers).find(([name]) => name.toLowerCase() === "sec-websocket-extensions");
    extensions.push(String(header?.[1] ?? ""));
  });
  const sent = sentFrames(page);
  await page.goto("/home");
  // The splash waits on every subscribe's answer: they have all gone out.
  await splashGone(page);
  const ids = events(sent, "entity:subscribe").map(([id]) => id);
  expect(ids.length).toBeGreaterThan(10);
  expect(repeated(ids)).toEqual([]);
  await expect.poll(() => extensions.length).toBeGreaterThan(0);
  for (const agreed of extensions) expect(agreed).toContain("permessage-deflate");
});

// A launch's connection (0.185.1). The page's first `pageshow`, right after
// `load`, was taken for a return from the background: it found the socket
// still connecting, dropped it and began another — every launch made its
// handshake twice, and through Cloudflare on a phone's mobile data that put
// the socket a third of a second later.
test("a launch connects once", async ({ page }) => {
  const opened: string[] = [];
  page.on("websocket", (ws) => {
    if (ws.url().includes("/socket.io/")) opened.push(ws.url());
  });
  await page.goto("/home");
  await splashGone(page);
  // Well past `load` and its `pageshow`, where the second one was made.
  await page.waitForLoadState("load");
  await page.waitForTimeout(500);
  expect(opened).toHaveLength(1);
});

// Back from the background (0.185.1). A phone cuts a sleeping page's socket
// without telling it: the page comes back believing it is connected. A light
// tapped then was written into the dead socket and never sent again — the
// tile span for three seconds, then "No answer from the server". Here the
// socket runs through a relay the test cuts without closing, and the page is
// told it was out of sight a moment.
test("a light tapped as the page comes back to a cut socket is still switched", async ({ page, request }) => {
  await resetStub(request);
  await page.addInitScript(() => {
    let state: DocumentVisibilityState = "visible";
    Object.defineProperty(Document.prototype, "visibilityState", { get: () => state, configurable: true });
    Object.defineProperty(Document.prototype, "hidden", { get: () => state !== "visible", configurable: true });
    (window as unknown as { setVisibility: (to: DocumentVisibilityState) => void }).setVisibility = (to) => {
      state = to;
      document.dispatchEvent(new Event("visibilitychange"));
    };
  });
  const links: { cut: boolean }[] = [];
  await page.routeWebSocket(/\/socket\.io\//, (ws) => {
    const link = { cut: false };
    links.push(link);
    const server = ws.connectToServer();
    ws.onMessage((message) => {
      if (!link.cut) server.send(message);
    });
    server.onMessage((message) => {
      if (!link.cut) ws.send(message);
    });
  });
  const setVisibility = (to: DocumentVisibilityState) =>
    page.evaluate((v) => (window as unknown as { setVisibility: (to: DocumentVisibilityState) => void }).setVisibility(v), to);

  await page.goto("/lights");
  await splashGone(page);
  const tile = lightTile(page, "Kitchen Main");
  // Live: the tile is there once the socket has brought the light's state.
  await expect(tile).toHaveAttribute("aria-label", "Kitchen Main: Off");
  const before = links.length;
  expect(before).toBeGreaterThan(0);

  for (const link of links) link.cut = true;
  await setVisibility("hidden");
  await page.waitForTimeout(300);
  await setVisibility("visible");
  await tile.click();

  const calls = async () =>
    (await (await request.get(`${STUB_URL}/_stub/calls`)).json()) as { domain: string; service: string; data: { entity_id?: string } }[];
  await expect
    .poll(calls, { timeout: 6_000 })
    .toContainEqual(expect.objectContaining({ domain: "light", service: "turn_on", data: expect.objectContaining({ entity_id: "light.kitchen_main_lights" }) }));
  // On a connection made anew, and nothing for the user to read about it.
  expect(links.length).toBeGreaterThan(before);
  await expect(tile).not.toHaveAttribute("aria-label", "Kitchen Main: Off");
  await expect(page.getByText("Couldn't turn on Kitchen Main")).toHaveCount(0);
});

test("the Stocks page watches the prices once as it opens", async ({ page }) => {
  const sent = sentFrames(page);
  await page.goto("/stocks");
  await expect(page.locator("[data-stocks] [data-stock]").first()).toBeVisible();
  await splashGone(page);
  expect(events(sent, "stocks:watch")).toHaveLength(1);
});

test("a frame's slideshow tells the remotes each photo once", async ({ page, isMobile }) => {
  test.skip(isMobile, "a remote's Photos is the album grid, and says nothing");
  const sent = sentFrames(page);
  await page.goto("/photos");
  const up = page.locator('[data-photo-slide][data-visible="true"]');
  await expect(up).toHaveCount(1);
  const photo = await up.getAttribute("data-photo-slide");
  await expect.poll(() => events(sent, "photo_shown").at(-1)?.[0]).toBe(photo);
  // Said again only when it changes (none, then the first photo).
  const shown = events(sent, "photo_shown").map(([id]) => id);
  expect(shown.filter((id, i) => i > 0 && id === shown[i - 1])).toEqual([]);
});

test("the server compresses every message on the socket, the small ones too", async ({ request, isMobile }) => {
  test.skip(isMobile, "the server's, not a device's");
  const { lights } = (await (await request.get("/api/entities")).json()) as { lights: string[] };

  // A bare Socket.IO client over `ws`, which offers permessage-deflate as a
  // browser does, counting the bytes its TCP socket reads.
  const ws = new WebSocket(`${APP_URL.replace(/^http/, "ws")}/socket.io/?EIO=4&transport=websocket`);
  let tcp: Socket | undefined;
  ws.on("upgrade", (res) => (tcp = res.socket));
  const received: string[] = [];
  let lastAt = Date.now();
  ws.on("message", (data) => {
    const text = String(data);
    received.push(text);
    lastAt = Date.now();
    if (text.startsWith("0{")) ws.send("40"); // engine.io open → join the namespace
    if (text === "2") ws.send("3"); // ping → pong
  });
  try {
    await expect.poll(() => received.some((m) => m.startsWith("40{"))).toBe(true);
    // What the server says as a socket joins (the view, the screen, the theme) has all come.
    await expect.poll(() => Date.now() - lastAt, { intervals: [100] }).toBeGreaterThan(300);
    expect(ws.extensions).toContain("permessage-deflate");

    const start = received.length;
    const before = tcp!.bytesRead;
    lights.forEach((id, i) => ws.send(`42${i}${JSON.stringify(["entity:subscribe", id])}`));
    await expect.poll(() => received.slice(start).filter((m) => /^43\d+/.test(m)).length).toBe(lights.length);
    const messages = received.slice(start);
    const states = messages.filter((m) => m.startsWith('42["light.') || m.startsWith('42["switch.'));
    expect(states.length).toBeGreaterThan(5);
    // Each under 1 KB, engine.io's default threshold, under which nothing was compressed.
    for (const state of states) expect(Buffer.byteLength(state)).toBeLessThan(1024);

    const payload = messages.reduce((sum, m) => sum + Buffer.byteLength(m), 0);
    const wire = tcp!.bytesRead - before;
    // Uncompressed the wire is the payload and a frame's header each, more
    // than the payload; deflated against each other the states are a fraction.
    expect(wire).toBeLessThan(payload / 2);
  } finally {
    ws.close();
  }
});

// The wall tablet's battery (0.191.0): the app says it on its own socket, and
// Home Assistant is told over MQTT with its own publish action.
test("a tablet's battery report reaches Home Assistant over MQTT", async ({ request, isMobile }) => {
  test.skip(isMobile, "the server's, not a device's");
  // New each run: a server that has announced a tablet doesn't again.
  const id = randomBytes(8).toString("hex");
  const report = { id, level: 78, charging: false, plugged: true, maker: "TCL", model: "9491G", version: "0.2.0" };
  const ws = new WebSocket(`${APP_URL.replace(/^http/, "ws")}/socket.io/?EIO=4&transport=websocket`);
  ws.on("message", (data) => {
    const text = String(data);
    if (text.startsWith("0{")) ws.send("40");
    if (text === "2") ws.send("3");
    if (text.startsWith("40{")) ws.send(`42${JSON.stringify(["battery_report", report])}`);
  });
  const published = async () => {
    const calls = (await (await request.get(`${STUB_URL}/_stub/calls`)).json()) as {
      domain: string;
      service: string;
      data: { topic?: string; payload?: string; retain?: boolean };
    }[];
    return calls.filter((c) => c.domain === "mqtt" && c.data.topic?.includes(id)).map((c) => c.data);
  };
  try {
    await expect.poll(async () => (await published()).length).toBeGreaterThanOrEqual(2);
    const [config, state] = await published();
    expect(config).toMatchObject({ topic: `homeassistant/device/frame14_${id}/config`, retain: true });
    expect(state).toMatchObject({ topic: `frame14/${id}/battery`, retain: false });
    expect(JSON.parse(state.payload!)).toEqual({ level: 78, charging: false, plugged: true });
  } finally {
    ws.close();
  }
});
