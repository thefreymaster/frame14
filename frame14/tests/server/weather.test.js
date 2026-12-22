// The weather routes with no weather entity configured — the add-on's
// default since its options start empty (1.0.0): they say so, as the energy,
// camera and circuit routes do, and ask Home Assistant nothing. Until then
// they asked for `/api/states/` and a forecast of no entity.
import express from "express";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../config.js", async (orig) => ({
  ...(await orig()),
  HA_URL: "http://ha.test",
  HA_TOKEN: "test-token",
}));
vi.mock("../../entities.js", () => ({
  ENTITIES: {
    calendarExclude: [],
    weather: { current: "", forecast: "", temperature: "" },
  },
}));

import weatherRouter from "../../routes/weather.js";
import homeRouter from "../../routes/home.js";

const app = express();
app.use("/api/home", homeRouter);
app.use("/api/weather", weatherRouter);

afterEach(() => vi.unstubAllGlobals());

describe("no weather entity", () => {
  it.each(["/api/weather", "/api/home/weather"])("%s is a 503 and asks Home Assistant nothing", async (path) => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => [] }));
    vi.stubGlobal("fetch", fetch);
    const res = await request(app).get(path);
    expect(res.status).toBe(503);
    expect(res.body.error).toMatch(/weather/i);
    expect(fetch).not.toHaveBeenCalled();
  });
});
