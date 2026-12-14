import { expect, test } from "@playwright/test";
import { resetStub } from "./helpers";
import { APP_URL, STUB_URL } from "./ports";

// Another site can't drive the add-on through a browser (0.151.0,
// origin-guard.js). A page on the stub's origin — the same host, another
// port: "same-site" to the browser, as another app under the same domain
// behind Cloudflare Access would be — tries the socket and a GET route that
// acts, and gets neither.

test.beforeEach(async ({ request }) => {
  await resetStub(request);
  await request.get("/api/screen/on");
});

// The server keeps the frames' screen for every later page: a remote's power
// button says "on" while the screen is off (header.spec read it so, after
// the rest_command test below had left it off, once a second worker changed
// which specs ran after this one).
test.afterEach(async ({ request }) => {
  await request.get("/api/screen/on");
});

test("another site's page can't open the socket or turn the frames' screen off", async ({ page, request }) => {
  await page.goto(`${STUB_URL}/api/`);
  const result = await page.evaluate(async (app) => {
    const socket = await new Promise<string>((resolve) => {
      const ws = new WebSocket(`${app.replace("http", "ws")}/socket.io/?EIO=4&transport=websocket`);
      ws.onopen = () => {
        ws.close();
        resolve("open");
      };
      ws.onerror = () => resolve("refused");
    });
    // An <img> or a no-cors fetch: the page can't read the answer, but the
    // route would still have run.
    await fetch(`${app}/api/screen/off`, { mode: "no-cors" }).catch(() => {});
    return socket;
  }, APP_URL);
  expect.soft(result, "the socket").toBe("refused");
  expect.soft((await (await request.get("/api/screen")).json()).state, "the screen").toBe("on");
});

// 0.186.0: /api/call sends a command by HTTP, where only the socket did.
// It is behind the same guard.
test("another site's page can't send a command by HTTP", async ({ page, request }) => {
  const lightCalls = async () =>
    ((await (await request.get(`${STUB_URL}/_stub/calls`)).json()) as { domain: string }[]).filter((c) => c.domain === "light");
  const command = { domain: "light", service: "turn_off", entity_id: "light.living_room" };

  // From a page on another origin: what a form or a no-cors fetch can send.
  await page.goto(`${STUB_URL}/api/`);
  await page.evaluate(
    async ([app, body]) => {
      await fetch(`${app}/api/call`, { method: "POST", mode: "no-cors", body }).catch(() => {});
      await fetch(`${app}/api/call`, { method: "POST", headers: { "Content-Type": "application/json" }, body }).catch(() => {});
    },
    [APP_URL, JSON.stringify(command)],
  );
  expect(await lightCalls()).toEqual([]);

  // And the very request the app's own page makes, wearing another site's headers.
  const elsewhere: Record<string, string>[] = [
    { "Sec-Fetch-Site": "cross-site" },
    { "Sec-Fetch-Site": "same-site" },
    { Origin: "https://elsewhere.example" },
  ];
  for (const headers of elsewhere) {
    const res = await request.post("/api/call", { data: command, headers });
    expect(res.status(), JSON.stringify(headers)).toBe(403);
  }
  expect(await lightCalls()).toEqual([]);

  // The app's own page may.
  await page.goto("/unraid");
  const own = await page.evaluate(async (body) => {
    const res = await fetch("/api/call", { method: "POST", headers: { "Content-Type": "application/json" }, body });
    return res.status;
  }, JSON.stringify(command));
  expect(own).toBe(200);
  expect(await lightCalls()).toHaveLength(1);
});

test("the page's own socket and routes still work, and so does a rest_command", async ({ page, request }) => {
  // The live states come over the page's own socket.
  await page.goto("/unraid");
  await expect(page.getByText("4 of 6 running")).toBeVisible();
  const status = await page.evaluate(async () => (await fetch("/api/screen")).status);
  expect(status).toBe(200);
  // Home Assistant's rest_command sends no browser headers.
  expect((await request.get("/api/screen/off")).ok()).toBe(true);
  expect((await (await request.get("/api/screen")).json()).state).toBe("off");
});
