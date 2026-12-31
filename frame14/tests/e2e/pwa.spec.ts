import { expect, test } from "@playwright/test";

// What makes the site installable (0.118): the manifest, its icons, the
// credentialed manifest link, the service worker; and how the build's files
// are served (0.107): precompressed and immutable.
test.skip(({ isMobile }) => isMobile, "the files are the same for every device");

test("the web app manifest and its icons are served", async ({ request }) => {
  const res = await request.get("/manifest.json");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/json/);
  const manifest = await res.json();
  expect(manifest).toMatchObject({ name: "Frame14", start_url: "/", display: "standalone" });
  const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  // One set drawn as it is, one for the system to cut its shape from (0.194.1).
  const purposes = manifest.icons.map((i: { purpose: string }) => i.purpose);
  expect(purposes).toEqual(expect.arrayContaining(["any", "maskable"]));
  const shortcutIcons = manifest.shortcuts.flatMap((s: { icons: { src: string }[] }) => s.icons);
  for (const icon of [...manifest.icons, ...shortcutIcons]) {
    const img = await request.get(icon.src);
    expect(img.status(), icon.src).toBe(200);
    expect(img.headers()["content-type"], icon.src).toBe("image/png");
  }
});

test("the page links the manifest with credentials and registers a service worker", async ({ request }) => {
  const html = await (await request.get("/")).text();
  expect(html).toMatch(/<link rel="manifest" href="\/manifest.json" crossorigin="use-credentials"/);
  const sw = await request.get("/sw.js");
  expect(sw.status()).toBe(200);
  expect(sw.headers()["content-type"]).toMatch(/javascript/);
  expect(sw.headers()["cache-control"]).toBe("no-cache");
});

// Added to a home screen (0.182.1): an iPhone names the icon by
// apple-mobile-web-app-title, everything else by the manifest's short_name —
// the same word, Frame14 (an iPhone said "Dashboard"); and a browser other
// than Safari is told the page runs as an app in its own word,
// mobile-web-app-capable, as well as Apple's.
test("the page names itself Frame14 on a home screen and says it can run as an app", async ({ page, request }) => {
  const manifest = await (await request.get("/manifest.json")).json();
  expect(manifest.short_name).toBe("Frame14");
  await page.goto("/");
  await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute("content", manifest.short_name);
  await expect(page.locator('meta[name="mobile-web-app-capable"]')).toHaveAttribute("content", "yes");
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute("content", "yes");
});

test("the bundle is sent precompressed and immutable", async ({ request }) => {
  const html = await (await request.get("/")).text();
  const script = html.match(/src="(\/assets\/[^"]+\.js)"/)?.[1];
  expect(script).toBeTruthy();
  const res = await request.get(script!, { headers: { "accept-encoding": "br" } });
  expect(res.status()).toBe(200);
  expect(res.headers()["content-encoding"]).toBe("br");
  expect(res.headers()["cache-control"]).toBe("public, max-age=31536000, immutable");
  const plain = await request.get(script!, { headers: { "accept-encoding": "identity" } });
  expect(plain.headers()["content-encoding"]).toBeUndefined();
});

test("an unknown path is the app, not a 404", async ({ request }) => {
  const res = await request.get("/some/deep/link");
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("<title>Frame14</title>");
});

// 0.187.3: a browser's own stored copy of the page answered /fresh with an
// old build after an update, and a page in a missing script's place was kept
// by the worker as the script (routes/page.js).
test("the page is never kept by the browser itself, at any address", async ({ request }) => {
  for (const address of ["/", "/home", "/fresh/lights?step=1&why=version", "/some/deep/link"]) {
    const res = await request.get(address);
    expect(res.status(), address).toBe(200);
    expect(res.headers()["cache-control"], address).toBe("no-store");
    expect(res.headers()["etag"], address).toBeUndefined();
    expect(res.headers()["last-modified"], address).toBeUndefined();
  }
});

test("a bundle file that isn't there is a 404, not the page", async ({ request }) => {
  const res = await request.get("/assets/index-DIHn1xYc.js");
  expect(res.status()).toBe(404);
  expect(await res.text()).not.toContain("<title>Frame14</title>");
});
