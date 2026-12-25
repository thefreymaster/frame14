// healthcheck.js, run as Docker runs it: a process of its own, with the port
// in its environment, against stand-in servers. The Dockerfile's HEALTHCHECK
// gives it 10 seconds (--timeout); the script's own wait must end sooner.
import { spawn } from "node:child_process";
import http from "node:http";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const DOCKER_TIMEOUT_MS = 10_000;

const servers = [];
const sockets = new Set();

/** A stand-in server on a free port; `seen` collects the requests it gets. */
async function listen(handler) {
  const seen = [];
  const server = http.createServer((req, res) => {
    seen.push({ method: req.method, url: req.url, headers: req.headers });
    handler(req, res);
  });
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  servers.push(server);
  return { port: server.address().port, seen, server };
}

function run(port) {
  const started = Date.now();
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["healthcheck.js"], {
      cwd: ROOT,
      env: { ...process.env, PORT: String(port), NODE_ENV: "test" },
    });
    let stderr = "";
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("close", (code) => resolve({ code, stderr, ms: Date.now() - started }));
  });
}

afterEach(async () => {
  for (const socket of sockets) socket.destroy();
  await Promise.all(servers.splice(0).map((s) => new Promise((resolve) => s.close(resolve))));
});

describe("the image's health check", () => {
  it("exits 0 on a 200 from GET /api", async () => {
    const { port, seen } = await listen((_req, res) => res.writeHead(200).end('{"ok":true}'));
    const result = await run(port);
    expect(result.code).toBe(0);
    expect(seen).toHaveLength(1);
    expect(seen[0].method).toBe("GET");
    expect(seen[0].url).toBe("/api");
    // Not a browser's request: origin-guard refuses by these.
    expect(Object.keys(seen[0].headers).filter((h) => h.startsWith("sec-fetch"))).toEqual([]);
  });

  it("exits 1, saying so, on any other status", async () => {
    const { port } = await listen((_req, res) => res.writeHead(503).end("{}"));
    const result = await run(port);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("503");
  });

  it("exits 1 when nobody is listening", async () => {
    const { port, server } = await listen(() => {});
    await new Promise((resolve) => server.close(resolve));
    const result = await run(port);
    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/healthcheck/);
  });

  it("exits 1, inside Docker's own timeout, when the request is taken and never answered", async () => {
    const { port, seen } = await listen(() => {});
    const result = await run(port);
    expect(seen).toHaveLength(1);
    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(/within 5 seconds/);
    expect(result.ms).toBeLessThan(DOCKER_TIMEOUT_MS);
  }, 15_000);
});
