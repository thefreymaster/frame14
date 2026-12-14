import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { resetStub, stub } from "./helpers";
import { STUB_PORT, STUB_URL } from "./ports";

// The REST API through the real server against the stub: once, not per device.
test.skip(({ isMobile }) => isMobile, "the API has no device");

test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

test("GET /api is up, at config.yaml's version", async ({ request }) => {
  const version = readFileSync(new URL("../../config.yaml", import.meta.url), "utf-8").match(/^version:\s*"([^"]+)"/m)?.[1];
  const body = await (await request.get("/api")).json();
  expect(body).toMatchObject({ ok: true, version });
  expect(body).not.toHaveProperty("screenType");
});

test("GET /api/entities resolves the lights by room", async ({ request }) => {
  const body = await (await request.get("/api/entities")).json();
  // The room added the Floor Lamp; the plug indicator (a config entity) stayed out.
  expect(body.lights).toContain("light.living_room_floor_lamp");
  expect(body.lights).not.toContain("light.kitchen_plug_indicator");
  expect(body.rooms.map((r: { id: string }) => r.id)).toEqual([
    "living_room", "kitchen", "outside", "aidens_room", "basement", "evans_office", "primary_bedroom",
  ]);
  expect(body.rooms[0]).toEqual({
    id: "living_room",
    name: "Living Room",
    lights: ["light.living_room", "light.living_room_fireplace", "light.lady_lamp", "light.living_room_floor_lamp"],
    cameras: [],
  });
  expect(body.rooms[2].lights).toEqual(["light.backyard", "light.front_yard", "light.front_porch"]);
  // The porch camera is outside with them (0.144); the RTSP one is in no area.
  expect(body.rooms[2].cameras).toEqual(["camera.front_porch_high"]);
  expect(body.rooms.flatMap((r: { cameras: string[] }) => r.cameras)).toEqual(["camera.front_porch_high"]);
});

test("GET /api/home/climate names the thermostats by climate_names", async ({ request }) => {
  const body = await (await request.get("/api/home/climate")).json();
  expect(body.map((u: { name: string }) => u.name)).toEqual(["1st Floor AC", "2nd Floor AC", "3rd Floor AC", "Master Room AC"]);
  expect(body[0]).toMatchObject({ state: "heat", hvacAction: "heating", currentTemp: 64, targetTemp: 70, currentHumidity: 46 });
});

test("GET /api/circuits sorts the circuits by draw", async ({ request }) => {
  const body = await (await request.get("/api/circuits")).json();
  expect(body.totalWatts).toBe(1220.07);
  expect(body.balanceWatts).toBe(384.99);
  expect(body.circuits.map((c: { name: string }) => c.name)).toEqual([
    "Heat Pump 1", "Fridge", "Workshop/Basement", "Living Room", "Kitchen", "Heat Pump 2",
  ]);
  expect(body.circuits[0]).toEqual({ name: "Heat Pump 1", watts: 412, kwhToday: 3.2 });
});

test("GET /api/software finds the add-on's update entity", async ({ request }) => {
  const body = await (await request.get("/api/software")).json();
  expect(body.update).toMatchObject({ entityId: "update.frame14_update", available: false, latest: "0.0.0" });
  expect(typeof body.installed).toBe("string");
});

test("GET /api/connection reports the Home Assistant link", async ({ request }) => {
  const body = await (await request.get("/api/connection")).json();
  expect(body.homeAssistant).toEqual({ host: `127.0.0.1:${STUB_PORT}`, connected: true });
  expect(body.client.address).toBe("127.0.0.1");
});

test("GET /api/home/weather carries the hourly and daily forecasts", async ({ request }) => {
  const body = await (await request.get("/api/home/weather")).json();
  expect(body).toMatchObject({ state: "cloudy", temperature: 74, temperatureUnit: "°F", humidity: 65 });
  expect(body.forecastHours).toHaveLength(24);
  expect(body.forecastDaily).toHaveLength(10);
  expect(body.forecast).toHaveLength(8);
});

test("GET /api/home/calendar lists today's events from every calendar", async ({ request }) => {
  const body = await (await request.get("/api/home/calendar")).json();
  expect(body.entities).toEqual(["calendar.family", "calendar.evan"]);
  expect(body.today.map((e: { summary: string }) => e.summary)).toEqual(
    expect.arrayContaining(["School pickup", "Team standup"]),
  );
});

test("GET /api/home/vacuum and /api/home/fan read the devices", async ({ request }) => {
  const vacuums = await (await request.get("/api/home/vacuum")).json();
  expect(vacuums[0]).toMatchObject({ entity_id: "vacuum.roborock_q5_pro", state: "cleaning" });
  const fans = await (await request.get("/api/home/fan")).json();
  expect(fans.map((f: { entity_id: string }) => f.entity_id)).toEqual(["fan.living_room_ceiling_fan", "fan.aidens_fan"]);
});

test("GET /api/energy and /api/energy/today answer from the stub's statistics", async ({ request }) => {
  const energy = await (await request.get("/api/energy")).json();
  expect(energy).toEqual(expect.any(Object));
  const today = await request.get("/api/energy/today");
  expect(today.status()).toBe(200);
});

test("GET /api/docs/openapi.json is the API's own description", async ({ request }) => {
  const doc = await (await request.get("/api/docs/openapi.json")).json();
  expect(doc.openapi).toMatch(/^3\./);
  expect(Object.keys(doc.paths)).toEqual(expect.arrayContaining(["/api/entities", "/api/software", "/api/home/climate"]));
});

test("the speed test's routes move their bytes as they are: counted, never compressed or cached (0.167.0)", async ({ request }) => {
  expect((await request.get("/api/speedtest/ping")).status()).toBe(204);
  // Past the 1 KB the server compresses a live response from.
  const down = await request.get("/api/speedtest/download?bytes=50000", { headers: { "Accept-Encoding": "gzip, br" } });
  expect(down.status()).toBe(200);
  expect(down.headers()["content-encoding"]).toBeUndefined();
  expect(down.headers()["content-length"]).toBe("50000");
  expect(down.headers()["cache-control"]).toBe("no-store, no-transform");
  expect((await down.body()).length).toBe(50_000);
  expect((await request.get("/api/speedtest/download?bytes=0")).status()).toBe(400);
  const up = await request.post("/api/speedtest/upload", {
    data: Buffer.alloc(120_000),
    headers: { "Content-Type": "application/octet-stream" },
  });
  expect(await up.json()).toEqual({ bytes: 120_000 });
});

// 0.186.0: one command by HTTP, as the socket's entity:call sends it — for
// the screen a launch shows before the app, and its socket, are there.
test("POST /api/call sends a page's command to Home Assistant, and nothing a page may not send", async ({ request }) => {
  type Call = { domain: string; service: string; data: { entity_id?: string } };
  const calls = async () => (await (await request.get(`${STUB_URL}/_stub/calls`)).json()) as Call[];

  const sent = await request.post("/api/call", {
    data: { domain: "light", service: "turn_off", entity_id: "light.living_room" },
  });
  expect(sent.status()).toBe(200);
  expect(await sent.json()).toEqual({ ok: true });
  expect(sent.headers()["cache-control"]).toBe("no-store");
  expect(await calls()).toEqual([{ domain: "light", service: "turn_off", data: { entity_id: "light.living_room" } }]);

  // Home Assistant's own refusal, in its words.
  await stub(request, "/_stub/service", { fail: { "light.living_room": "The bulb isn't answering" } });
  const refused = await request.post("/api/call", {
    data: { domain: "light", service: "turn_on", entity_id: "light.living_room" },
  });
  expect(refused.status()).toBe(502);
  expect(await refused.json()).toMatchObject({ ok: false, error: expect.stringContaining("The bulb isn't answering") });

  // The allow-list is the socket's: a call no page makes goes nowhere.
  const before = (await calls()).length;
  for (const data of [
    { domain: "homeassistant", service: "restart" },
    { domain: "light", service: "turn_on", entity_id: "light.kitchen_plug_indicator" },
    { domain: "switch", service: "turn_off", entity_id: "switch.unraid_array" },
  ]) {
    const res = await request.post("/api/call", { data });
    expect(res.status(), JSON.stringify(data)).toBe(403);
    expect(await res.json()).toEqual({ ok: false, error: "The server doesn't pass that call on" });
  }
  expect((await request.post("/api/call", { data: [] })).status()).toBe(400);
  expect((await calls()).length).toBe(before);
});

