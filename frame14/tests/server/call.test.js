import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Home Assistant's side of a call, as the test sets it: what callService
// answers (false for a call it won't pass on), and whether HA is there.
const ha = vi.hoisted(() => ({ connected: true, answer: null, calls: [] }));

vi.mock("../../ha-socket.js", () => ({
  isHaConnected: () => ha.connected,
  callService: (payload) => {
    ha.calls.push(payload);
    return ha.answer;
  },
}));

import callRouter from "../../routes/call.js";

function app(locals = {}) {
  const a = express();
  Object.assign(a.locals, locals);
  a.use(express.json());
  a.use("/api/call", callRouter);
  return a;
}

const LIGHT_ON = { domain: "light", service: "turn_on", entity_id: "light.kitchen" };

// A command by HTTP (0.186.0): the socket's entity:call, for the screen a
// launch shows before the app — and its socket — are up.
describe("POST /api/call", () => {
  let log;
  let warn;
  beforeEach(() => {
    ha.connected = true;
    ha.answer = Promise.resolve({ ok: true });
    ha.calls.length = 0;
    log = vi.spyOn(console, "log").mockImplementation(() => {});
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    log.mockRestore();
    warn.mockRestore();
  });

  it("passes the call to callService whole, and answers as the socket's ack does", async () => {
    const call = { ...LIGHT_ON, brightness_pct: 40 };
    const res = await request(app()).post("/api/call").send(call);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(ha.calls).toEqual([call]);
  });

  it("refuses a call the server doesn't pass on", async () => {
    ha.answer = false;
    const res = await request(app()).post("/api/call").send({ domain: "lock", service: "unlock", entity_id: "lock.front" });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ ok: false, error: "The server doesn't pass that call on" });
  });

  it("says Home Assistant isn't connected when that is why", async () => {
    ha.connected = false;
    ha.answer = false;
    const res = await request(app()).post("/api/call").send(LIGHT_ON);
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ ok: false, error: "Home Assistant isn't connected" });
  });

  it("passes Home Assistant's refusal on, in its words", async () => {
    ha.answer = Promise.resolve({ ok: false, error: "The bulb isn't answering" });
    const res = await request(app()).post("/api/call").send(LIGHT_ON);
    expect(res.status).toBe(502);
    expect(res.body).toEqual({ ok: false, error: "The bulb isn't answering" });
  });

  it("takes only a call for a body", async () => {
    for (const body of [[LIGHT_ON], "light.kitchen", null]) {
      const res = await request(app())
        .post("/api/call")
        .set("Content-Type", "application/json")
        .send(JSON.stringify(body));
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect((await request(app()).post("/api/call")).status).toBe(400);
    expect(ha.calls).toEqual([]);
  });

  it("logs who sent it when Cloudflare Access names them, as the socket's calls are logged", async () => {
    const access = { enabled: true, identify: vi.fn(async () => ({ email: "someone@example.com" })) };
    await request(app({ access })).post("/api/call").send(LIGHT_ON);
    expect(log).toHaveBeenCalledWith("[entity:call] sent", LIGHT_ON, "by someone@example.com");
    // Nobody named (the house's own network), or no team set: still sent.
    access.identify.mockResolvedValue(null);
    await request(app({ access })).post("/api/call").send(LIGHT_ON);
    await request(app({ access: { enabled: false } })).post("/api/call").send(LIGHT_ON);
    expect(log).toHaveBeenLastCalledWith("[entity:call] sent", LIGHT_ON);
    expect(ha.calls).toHaveLength(3);
  });
});
