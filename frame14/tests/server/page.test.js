import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import pageRouter, { freshLine, LOG_PER_MINUTE } from "../../routes/page.js";

// The page for every address (0.187.3): routes/page.js, as index.js mounts it
// after the static files.
const PAGE = "<!doctype html><title>Frame14</title>";
let dir;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "frame14-page-"));
  fs.writeFileSync(path.join(dir, "index.html"), PAGE);
});
afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

function app({ now = () => 0 } = {}) {
  const lines = [];
  const server = express();
  server.use(pageRouter({ buildDir: dir, log: (line) => lines.push(line), now }));
  return { server, lines };
}

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1";

describe("the page", () => {
  it.each(["/", "/home", "/lights", "/fresh/lights", "/control/device"])(
    "is %s's answer, and never kept by the browser: no-store and nothing to revalidate",
    async (address) => {
      const res = await request(app().server).get(address);
      expect(res.status).toBe(200);
      expect(res.text).toBe(PAGE);
      expect(res.headers["content-type"]).toMatch(/text\/html/);
      expect(res.headers["cache-control"]).toBe("no-store");
      // A browser holding an older copy asks with its validators: with none
      // here to match, the answer is the page, never a 304.
      expect(res.headers.etag).toBeUndefined();
      expect(res.headers["last-modified"]).toBeUndefined();
    },
  );

  it("answers a browser that asks with an old copy's validators with the page itself", async () => {
    const res = await request(app().server)
      .get("/fresh/home")
      .set("If-None-Match", 'W/"459a-1a28c3616ff"')
      .set("If-Modified-Since", "Sat, 19 Dec 2026 02:51:24 GMT");
    expect(res.status).toBe(200);
    expect(res.text).toBe(PAGE);
  });

  it("is a 404 for a bundle file that isn't there — never the page, which a worker would keep as the script", async () => {
    const res = await request(app().server).get("/assets/index-DIHn1xYc.js");
    expect(res.status).toBe(404);
    expect(res.headers["content-type"]).not.toMatch(/html/);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.text).not.toContain("<title>");
  });
});

describe("a load under /fresh", () => {
  it("is logged with why the app reloaded itself, how many times running, and from what", async () => {
    const { server, lines } = app();
    await request(server).get("/fresh/home?step=2&why=version").set("User-Agent", IPHONE);
    await request(server).get("/fresh/lights").set("User-Agent", IPHONE);
    // Any other address is the page with nothing said.
    await request(server).get("/home").set("User-Agent", IPHONE);
    expect(lines).toEqual([
      "[fresh] /fresh/home for version, step 2, from an iPhone",
      "[fresh] /fresh/lights with no reason given, from an iPhone",
    ]);
  });

  it("takes LOG_PER_MINUTE lines a minute at most, and counts the rest", async () => {
    let t = 0;
    const { server, lines } = app({ now: () => t });
    for (let i = 0; i < LOG_PER_MINUTE + 5; i++) await request(server).get("/fresh/home?step=1&why=version");
    expect(lines).toHaveLength(LOG_PER_MINUTE);
    t = 60_000;
    await request(server).get("/fresh/home?step=1&why=version");
    expect(lines.slice(LOG_PER_MINUTE)).toEqual([
      "[fresh] … and 5 more not logged in the minute before",
      "[fresh] /fresh/home for version, step 1, from no user agent",
    ]);
  });

  it("keeps the reason to a word and the path to a line", () => {
    const line = freshLine({
      path: `/fresh/${"x".repeat(200)}`,
      query: { why: "y".repeat(100), step: "3" },
      headers: {},
    });
    expect(line.length).toBeLessThan(160);
    expect(line).toContain("step 3");
  });
});
