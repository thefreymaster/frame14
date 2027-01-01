import { describe, expect, it } from "vitest";
import type { EntitiesConfig } from "../../src/hooks/useEntitiesConfig";
import { FEATURES_UNTIL_LOADED, featuresOf } from "../../src/lib/features";

const EMPTY: EntitiesConfig = {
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

const on = (config: Partial<EntitiesConfig>) =>
  Object.entries(featuresOf({ ...EMPTY, ...config }))
    .filter(([, v]) => v)
    .map(([k]) => k)
    .sort();

describe("featuresOf", () => {
  it("has nothing for an install with nothing set up", () => {
    expect(on({})).toEqual([]);
  });

  it("counts everything but Unraid, the account, Stocks, the weather alerts and Music as set up until the config has loaded", () => {
    expect(featuresOf(undefined)).toBe(FEATURES_UNTIL_LOADED);
    expect(Object.entries(FEATURES_UNTIL_LOADED).filter(([, v]) => !v).map(([k]) => k)).toEqual(["unraid", "account", "stocks", "weatherAlerts", "music"]);
  });

  it("has Stocks with a ticker (0.179.0) — which the server sends only with a Finnhub key", () => {
    expect(on({ stocks: ["SPY"] })).toEqual(["stocks"]);
    expect(on({ stocks: [] })).toEqual([]);
    // Absent from a config restored from before it: none.
    expect(on({ stocks: undefined })).toEqual([]);
  });

  it("has the weather alerts only with the option on (0.192.0)", () => {
    expect(on({ weatherAlerts: true })).toEqual(["weatherAlerts"]);
    expect(on({ weatherAlerts: false })).toEqual([]);
    expect(on({ weatherAlerts: undefined })).toEqual([]);
  });

  it("has Music only with a player for it (0.195.0)", () => {
    expect(on({ musicPlayer: "media_player.dining_room" })).toEqual(["music"]);
    expect(on({ musicPlayer: "" })).toEqual([]);
    // Absent from a config restored from before it: none.
    expect(on({ musicPlayer: undefined })).toEqual([]);
  });

  it("needs both power-now sensors and a pair of totals for solar, and either solar or a circuit for Energy", () => {
    const live = { currentProduction: "sensor.p", currentConsumption: "sensor.c" };
    const today = { productionToday: "sensor.pt", consumptionToday: "sensor.ct" };
    const lifetime = { lifetimeProduction: "sensor.pl", lifetimeConsumption: "sensor.cl" };
    const energy = (parts: Record<string, string>) => on({ energy: { ...EMPTY.energy, ...parts } });
    expect(energy({ currentProduction: "sensor.p" })).toEqual([]);
    // The live pair alone: /api/energy answers 503 without totals.
    expect(energy(live)).toEqual([]);
    expect(energy({ ...live, ...today })).toEqual(["energy", "solar"]);
    expect(energy({ ...live, ...lifetime })).toEqual(["energy", "solar"]);
    // Half of each is no pair.
    expect(energy({ ...live, productionToday: "sensor.pt", lifetimeConsumption: "sensor.cl" })).toEqual([]);
    expect(energy({ ...live, lifetimeProduction: "sensor.pl", consumptionToday: "sensor.ct" })).toEqual([]);
    // A pair of totals without the live sensors: nothing to show now.
    expect(energy(today)).toEqual([]);
    expect(energy(lifetime)).toEqual([]);
    expect(energy({ ...today, currentProduction: "sensor.p" })).toEqual([]);
    expect(on({ circuits: { main: "sensor.main", items: [{ name: "Oven", power: "sensor.oven" }] } })).toEqual(["circuits", "energy"]);
    // A main sensor without circuits has no Circuits tab to show.
    expect(on({ circuits: { main: "sensor.main", items: [] } })).toEqual([]);
  });

  it("has lights with a light or an area, before the area's lights are found", () => {
    expect(on({ lights: ["switch.x"] })).toEqual(["lights"]);
    expect(on({ lightAreas: ["Kitchen"] })).toEqual(["lights"]);
    // The Lights page holds the scenes too (0.165.0): scenes alone keep it.
    expect(on({ scenes: ["scene.reading"] })).toEqual(["lights"]);
    expect(on({ scenes: [] })).toEqual([]);
  });

  it("has cameras with a camera, the doorbell's, the printer's or a vacuum's map", () => {
    expect(on({ cameras: ["camera.yard"] })).toEqual(["cameras"]);
    expect(on({ camera: "camera.door" })).toEqual(["cameras"]);
    expect(on({ printer: "sensor.a1_print_status" })).toEqual(["cameras", "printer"]);
    expect(on({ vacuums: ["vacuum.v"] })).toEqual(["cameras", "vacuum"]);
  });

  it("reads each of the rest from its own option", () => {
    expect(on({ weather: { current: "weather.home", forecast: "" } })).toEqual(["weather"]);
    expect(on({ climate: ["climate.a"] })).toEqual(["climate"]);
    expect(on({ fans: ["fan.f"] })).toEqual(["fans"]);
    expect(on({ teamTracker: ["sensor.tt"] })).toEqual(["football"]);
  });

  it("keeps Photos for a config from before 0.145.0, and Unraid only with a server", () => {
    expect(on({ photos: undefined })).toEqual(["photos"]);
    expect(on({ unraid: undefined })).toEqual([]);
    expect(on({ unraid: [{} as NonNullable<EntitiesConfig["unraid"]>[number]] })).toEqual(["unraid"]);
  });

  it("has the account only where the server names people (0.168.0)", () => {
    expect(on({ account: true })).toEqual(["account"]);
    expect(on({ account: false })).toEqual([]);
    // A config restored from before it: nobody is named.
    expect(on({ account: undefined })).toEqual([]);
  });
});
