import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The configured lights and rooms, and a Home Assistant that answers the
// three registry reads with whatever the test sets.
const mocks = vi.hoisted(() => ({
  entities: {
    lights: ["light.living_room", "switch.plug", "light.front_porch"],
    lightAreas: ["Living Room", "kitchen", "Nowhere"],
    climate: ["climate.x"],
    camera: "camera.front_porch_high",
    cameras: ["camera.front_porch_high", "camera.front_porch_rtsp", "camera.basement"],
  },
  connected: true,
  registries: { areas: [], devices: [], entities: [] },
  sendCommand: vi.fn(),
}));

vi.mock("../../entities.js", () => ({ ENTITIES: mocks.entities }));
vi.mock("../../ha-socket.js", () => ({
  isHaConnected: () => mocks.connected,
  sendCommand: mocks.sendCommand,
}));

const REGISTRIES = {
  areas: [
    { area_id: "living_room", name: "Living Room" },
    { area_id: "kitchen", name: "Kitchen" },
    { area_id: "outside", name: "Outside" },
  ],
  devices: [{ id: "dev_porch", area_id: "outside" }],
  entities: [
    { entity_id: "light.living_room", area_id: "living_room" },
    { entity_id: "light.living_room_floor_lamp", area_id: "living_room" },
    { entity_id: "light.lady_lamp", area_id: "living_room", disabled_by: "user" },
    { entity_id: "light.kitchen_main_lights", area_id: "kitchen" },
    { entity_id: "light.kitchen_plug_indicator", area_id: "kitchen", entity_category: "config" },
    { entity_id: "light.kitchen_hidden", area_id: "kitchen", hidden_by: "user" },
    { entity_id: "switch.plug", area_id: "kitchen" },
    { entity_id: "light.front_porch", area_id: null, device_id: "dev_porch" },
    { entity_id: "light.basement", area_id: "basement" },
    // The cameras (0.144): the porch's through its device, the RTSP one in
    // no area, the basement's in an area with no configured light.
    { entity_id: "camera.front_porch_high", area_id: null, device_id: "dev_porch" },
    { entity_id: "camera.front_porch_rtsp", area_id: null },
    { entity_id: "camera.basement", area_id: "basement" },
  ],
};

/** A fresh copy of the module: its resolved lights are module state. */
async function fresh() {
  vi.resetModules();
  return import("../../ha-areas.js");
}

const io = () => ({ emit: vi.fn() });

beforeEach(() => {
  mocks.connected = true;
  mocks.registries = structuredClone(REGISTRIES);
  mocks.sendCommand.mockReset();
  mocks.sendCommand.mockImplementation(async (type, args) => {
    if (type === "config/area_registry/list") return mocks.registries.areas;
    if (type === "config/device_registry/list") return mocks.registries.devices;
    if (type === "config/entity_registry/list") return mocks.registries.entities;
    if (type === "config/entity_registry/get") {
      const entry = mocks.registries.entries?.[args?.entity_id];
      if (!entry) throw new Error("Entity not found");
      return entry;
    }
    throw new Error(`unexpected ${type}`);
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("before the registries are read", () => {
  it("the lights are the explicit list and there are no rooms", async () => {
    const { lightsConfig, entitiesPayload } = await fresh();
    expect(lightsConfig()).toEqual({ lights: mocks.entities.lights, rooms: [] });
    expect(entitiesPayload()).toMatchObject({ climate: ["climate.x"], lights: mocks.entities.lights, rooms: [] });
    // Whether Immich is set up (0.145.0), for the pages to leave Photos out.
    expect(typeof entitiesPayload().photos).toBe("boolean");
    // No Unraid server (0.151.0) until the registries are in.
    expect(entitiesPayload().unraid).toEqual([]);
  });

  it("says whether people are named (0.168.0), for Settings to show its Account card", async () => {
    expect((await fresh()).entitiesPayload().account).toBe(false);
    process.env.CLOUDFLARE_ACCESS_TEAM = "e2e";
    try {
      expect((await fresh()).entitiesPayload().account).toBe(true);
    } finally {
      delete process.env.CLOUDFLARE_ACCESS_TEAM;
    }
  });

  it("sends the Stocks page's tickers only with a Finnhub key (0.179.0), for the pages to leave Stocks out", async () => {
    mocks.entities.stocks = ["SPY", "QQQ"];
    // Set, if empty: a developer's .env can't fill it in.
    process.env.FINNHUB_API_KEY = "";
    try {
      expect((await fresh()).entitiesPayload().stocks).toEqual([]);
      process.env.FINNHUB_API_KEY = "a-key";
      expect((await fresh()).entitiesPayload().stocks).toEqual(["SPY", "QQQ"]);
      // A key and no tickers: none.
      mocks.entities.stocks = [];
      expect((await fresh()).entitiesPayload().stocks).toEqual([]);
    } finally {
      delete process.env.FINNHUB_API_KEY;
      delete mocks.entities.stocks;
    }
  });

  it("does nothing without the socket", async () => {
    mocks.connected = false;
    const { refreshLightAreas, lightsConfig } = await fresh();
    const socket = io();
    await refreshLightAreas(socket);
    expect(mocks.sendCommand).not.toHaveBeenCalled();
    expect(socket.emit).not.toHaveBeenCalled();
    expect(lightsConfig().rooms).toEqual([]);
  });
});

describe("a vacuum's rooms (0.182.0)", () => {
  const MAPPED = {
    entity_id: "vacuum.robot",
    options: {
      vacuum: {
        area_mapping: { kitchen: ["0_16"], living_room: ["0_17"] },
        last_seen_segments: [
          { id: "0_16", name: "Room", group: "First Floor" },
          { id: "0_17", name: "Room", group: "First Floor" },
        ],
      },
    },
  };

  beforeEach(() => {
    mocks.entities.vacuums = ["vacuum.robot", "vacuum.yaml_one"];
    // The list carries no options, as Home Assistant's doesn't; the YAML
    // vacuum has no registry entry at all.
    mocks.registries.entities.push({ entity_id: "vacuum.robot", area_id: null });
    mocks.registries.entries = { "vacuum.robot": MAPPED };
  });
  afterEach(() => {
    delete mocks.entities.vacuums;
  });

  it("reads each listed vacuum's own entry and sends its rooms with the config", async () => {
    const { refreshLightAreas, entitiesPayload, vacuumAreaIds } = await fresh();
    expect(entitiesPayload().vacuumRooms).toEqual({});
    expect(vacuumAreaIds("vacuum.robot")).toEqual([]);
    const socket = io();
    await refreshLightAreas(socket);
    const rooms = [
      { id: "kitchen", name: "Kitchen", map: "First Floor" },
      { id: "living_room", name: "Living Room", map: "First Floor" },
    ];
    expect(entitiesPayload().vacuumRooms).toEqual({ "vacuum.robot": rooms });
    expect(socket.emit).toHaveBeenCalledWith("entities", expect.objectContaining({ vacuumRooms: { "vacuum.robot": rooms } }));
    expect(vacuumAreaIds("vacuum.robot")).toEqual(["kitchen", "living_room"]);
    expect(vacuumAreaIds("vacuum.yaml_one")).toEqual([]);
    // Not asked for one the registry doesn't list.
    expect(mocks.sendCommand).toHaveBeenCalledWith("config/entity_registry/get", { entity_id: "vacuum.robot" });
    expect(mocks.sendCommand).not.toHaveBeenCalledWith("config/entity_registry/get", { entity_id: "vacuum.yaml_one" });
  });

  it("follows a mapping changed in Home Assistant, and an entry it can't read has no rooms but keeps the lights", async () => {
    const { refreshLightAreas, entitiesPayload, lightsConfig } = await fresh();
    await refreshLightAreas(io());
    expect(entitiesPayload().vacuumRooms["vacuum.robot"]).toHaveLength(2);

    mocks.registries.entries["vacuum.robot"] = { entity_id: "vacuum.robot", options: {} };
    const socket = io();
    await refreshLightAreas(socket);
    expect(entitiesPayload().vacuumRooms).toEqual({ "vacuum.robot": [] });
    expect(socket.emit).toHaveBeenCalledWith("entities", expect.objectContaining({ vacuumRooms: { "vacuum.robot": [] } }));

    mocks.registries.entries = {};
    await refreshLightAreas(io());
    expect(entitiesPayload().vacuumRooms).toEqual({});
    expect(lightsConfig().rooms.map((r) => r.id)).toEqual(["living_room", "kitchen", "outside"]);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("vacuum.robot's registry entry"), "Entity not found");
  });
});

describe("refreshLightAreas", () => {
  it("adds the configured rooms' lights and groups every light by room", async () => {
    const { refreshLightAreas, lightsConfig } = await fresh();
    const socket = io();
    await refreshLightAreas(socket);

    const { lights, rooms } = lightsConfig();
    // The explicit lights first, then the found ones in id order; nothing
    // disabled, hidden or a config entity, and no switches imported.
    expect(lights).toEqual([
      "light.living_room",
      "switch.plug",
      "light.front_porch",
      "light.kitchen_main_lights",
      "light.living_room_floor_lamp",
    ]);
    // The configured areas first in their order, then the porch's area,
    // reached through its device; only rooms with something in them. The
    // porch camera is in its room (through its device too); the RTSP one is
    // in no area, and the basement's area has no light, so no room.
    expect(rooms).toEqual([
      { id: "living_room", name: "Living Room", lights: ["light.living_room", "light.living_room_floor_lamp"], cameras: [] },
      { id: "kitchen", name: "Kitchen", lights: ["switch.plug", "light.kitchen_main_lights"], cameras: [] },
      { id: "outside", name: "Outside", lights: ["light.front_porch"], cameras: ["camera.front_porch_high"] },
    ]);
    expect(socket.emit).toHaveBeenCalledWith("entities", expect.objectContaining({ lights, rooms, climate: ["climate.x"] }));
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('no area "Nowhere"'));
  });

  it("matches an area by id, by name, case and punctuation aside", async () => {
    mocks.entities.lightAreas = ["LIVING-ROOM", "kitchen"];
    const { refreshLightAreas, lightsConfig } = await fresh();
    await refreshLightAreas(io());
    expect(lightsConfig().rooms.map((r) => r.id)).toEqual(["living_room", "kitchen", "outside"]);
    mocks.entities.lightAreas = ["Living Room", "kitchen", "Nowhere"];
  });

  it("tells the pages only when the answer changed", async () => {
    const { refreshLightAreas } = await fresh();
    const socket = io();
    await refreshLightAreas(socket);
    await refreshLightAreas(socket);
    expect(socket.emit).toHaveBeenCalledTimes(1);
    mocks.registries.entities.push({ entity_id: "light.kitchen_new", area_id: "kitchen" });
    await refreshLightAreas(socket);
    expect(socket.emit).toHaveBeenCalledTimes(2);
    expect(socket.emit.mock.calls[1][1].lights).toContain("light.kitchen_new");
  });

  it("finds the Unraid servers in the same read, and tells the pages when only they change (0.151.0)", async () => {
    const { refreshLightAreas, entitiesPayload } = await fresh();
    const socket = io();
    await refreshLightAreas(socket);
    expect(entitiesPayload().unraid).toEqual([]);
    mocks.registries.devices.push({ id: "dev_unserver", name: "UnServer" });
    mocks.registries.entities.push(
      { entity_id: "sensor.unserver_cpu_usage", unique_id: "uuid_cpu_usage", platform: "unraid", config_entry_id: "e1", device_id: "dev_unserver" },
      { entity_id: "switch.unserver_container_plex", unique_id: "uuid_container_switch_Plex", platform: "unraid", config_entry_id: "e1", device_id: "dev_unserver" },
    );
    await refreshLightAreas(socket);
    expect(mocks.sendCommand).toHaveBeenCalledTimes(6);
    const [server] = entitiesPayload().unraid;
    expect(server).toMatchObject({ name: "UnServer", cpu: "sensor.unserver_cpu_usage" });
    expect(server.containers.map((c) => c.switch)).toEqual(["switch.unserver_container_plex"]);
    expect(socket.emit).toHaveBeenCalledTimes(2);
    expect(socket.emit.mock.calls[1][1].unraid).toEqual(entitiesPayload().unraid);
  });

  it("keeps what it had when Home Assistant can't answer", async () => {
    const { refreshLightAreas, lightsConfig } = await fresh();
    const socket = io();
    await refreshLightAreas(socket);
    const before = lightsConfig();
    mocks.sendCommand.mockRejectedValue(new Error("not allowed"));
    await refreshLightAreas(socket);
    expect(lightsConfig()).toBe(before);
    expect(console.warn).toHaveBeenCalledWith("[ha-areas] couldn't read the registries:", "not allowed");
    mocks.sendCommand.mockResolvedValue({ not: "a list" });
    await refreshLightAreas(socket);
    expect(lightsConfig()).toBe(before);
    expect(socket.emit).toHaveBeenCalledTimes(1);
  });

  it("reads once at a time", async () => {
    const { refreshLightAreas } = await fresh();
    const socket = io();
    await Promise.all([refreshLightAreas(socket), refreshLightAreas(socket)]);
    expect(mocks.sendCommand).toHaveBeenCalledTimes(3);
  });
});

describe("scheduleLightAreasRefresh", () => {
  it("re-reads a second after the last registry change", async () => {
    vi.useFakeTimers();
    const { scheduleLightAreasRefresh } = await fresh();
    const socket = io();
    scheduleLightAreasRefresh(socket);
    scheduleLightAreasRefresh(socket);
    await vi.advanceTimersByTimeAsync(999);
    expect(mocks.sendCommand).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(mocks.sendCommand).toHaveBeenCalledTimes(3);
  });
});
