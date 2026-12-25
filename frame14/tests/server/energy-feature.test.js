// The client's `solar` feature (src/lib/features.ts) and GET /api/energy
// (routes/energy.js) decide separately whether an install has solar, and the
// first has to say yes exactly when the second can answer: a card shown for a
// route that answers 503 reads 0% and 0 kWh. This runs every combination of
// the live pair, the today pair and the lifetime pair — each none, production
// only or both — through both, so neither can drift from the other.
import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { featuresOf } from "../../src/lib/features";

vi.mock("../../config.js", async (orig) => ({
  ...(await orig()),
  HA_URL: "http://ha.test",
  HA_TOKEN: "test-token",
}));

const state = vi.hoisted(() => ({ config: {} }));
vi.mock("../../entities.js", () => ({
  get ENTITIES() {
    return state.config;
  },
}));
vi.mock("../../ha-socket.js", () => ({
  // One closed row for yesterday per statistic id; today's reading is higher.
  sendCommand: vi.fn(async (_type, payload) => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - 1);
    return Object.fromEntries(payload.statistic_ids.map((id) => [id, [{ start: start.toISOString(), state: 100 }]]));
  }),
  getState: vi.fn(() => ({ state: "105", attributes: { unit_of_measurement: "kWh" } })),
}));

const EMPTY = {
  lights: [],
  lightAreas: [],
  weather: { current: "", forecast: "" },
  climate: [],
  energy: { currentProduction: "", currentConsumption: "", productionToday: "", consumptionToday: "" },
  circuits: { main: "", balance: "", items: [] },
  vacuums: [],
  fans: [],
  mediaPlayer: "",
  printer: "",
  teamTracker: [],
  person: "",
  camera: "",
  cameras: [],
  photos: false,
  unraid: [],
};

const SHAPES = ["none", "production", "both"];
const pair = (shape, production, consumption) => ({
  ...(shape !== "none" && { [production]: `sensor.${production}` }),
  ...(shape === "both" && { [consumption]: `sensor.${consumption}` }),
});

const combinations = [];
for (const live of SHAPES)
  for (const today of SHAPES)
    for (const lifetime of SHAPES) combinations.push({ live, today, lifetime });

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ state: "1500", attributes: { unit_of_measurement: "W" } }) })),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("the solar feature and /api/energy", () => {
  it("covers every combination", () => {
    expect(combinations).toHaveLength(27);
  });

  it.each(combinations)("agree for live $live, today $today, lifetime $lifetime", async ({ live, today, lifetime }) => {
    const energy = {
      ...EMPTY.energy,
      ...pair(live, "currentProduction", "currentConsumption"),
      ...pair(today, "productionToday", "consumptionToday"),
      ...pair(lifetime, "lifetimeProduction", "lifetimeConsumption"),
    };
    state.config = { energy, weather: { current: "", forecast: "", temperature: "" } };
    vi.resetModules();
    const { default: router } = await import("../../routes/energy.js");
    const app = express();
    app.use(router);

    const solar = featuresOf({ ...EMPTY, energy }).solar;
    const res = await request(app).get("/");
    expect(res.status, JSON.stringify(res.body)).toBe(solar ? 200 : 503);
  });
});
