import { describe, expect, it } from "vitest";
import {
  fanSpeedLabel,
  HIDDEN_FAN_SPEEDS,
  roomGroups,
  roomReachable,
  VACUUM_PARTS,
  vacuumEntityIds,
  vacuumState,
  type VacuumRoom,
} from "../../src/lib/vacuum";

describe("vacuumEntityIds", () => {
  it("names Roborock's sensors after the vacuum", () => {
    const ids = vacuumEntityIds("vacuum.roborock_q5_pro");
    expect(ids.battery).toBe("sensor.roborock_q5_pro_battery");
    expect(ids.charging).toBe("binary_sensor.roborock_q5_pro_charging");
    expect(ids.error).toBe("sensor.roborock_q5_pro_vacuum_error");
    expect(ids.lastClean).toBe("sensor.roborock_q5_pro_last_clean_begin");
    expect(ids.mainBrush).toBe("sensor.roborock_q5_pro_main_brush_time_left");
    // The map it is on (0.182.0).
    expect(ids.selectedMap).toBe("select.roborock_q5_pro_selected_map");
  });

  it("is empty for an id without a name", () => {
    expect(Object.values(vacuumEntityIds("nope")).every((id) => id === "")).toBe(true);
  });

  it("counts down four parts", () => {
    expect(VACUUM_PARTS.map((p) => p.key)).toEqual(["mainBrush", "sideBrush", "filter", "sensors"]);
  });
});

describe("vacuumState", () => {
  it("docked and charging says Charging", () => {
    expect(vacuumState("docked", true)).toEqual({ label: "Charging", palette: "green" });
    expect(vacuumState("docked", false)).toEqual({ label: "Docked", palette: "gray" });
  });

  it("knows the usual states and spells out the rest", () => {
    expect(vacuumState("cleaning", false)).toEqual({ label: "Cleaning", palette: "green" });
    expect(vacuumState("error", false).palette).toBe("red");
    expect(vacuumState("segment_cleaning", false)).toEqual({ label: "Segment cleaning", palette: "gray" });
  });
});

describe("fanSpeedLabel", () => {
  it("names Roborock's suction levels", () => {
    expect(fanSpeedLabel("max_plus")).toBe("Max+");
    expect(fanSpeedLabel("smart_mode")).toBe("Smart");
    expect(fanSpeedLabel("balanced")).toBe("Balanced");
    expect(fanSpeedLabel("whatever_x")).toBe("Whatever x");
  });

  it("hides the settings that aren't suction", () => {
    expect([...HIDDEN_FAN_SPEEDS].sort()).toEqual(["custom", "gentle", "off"]);
  });
});

describe("a vacuum's rooms (0.182.0)", () => {
  const ROOMS: VacuumRoom[] = [
    { id: "kitchen", name: "Kitchen", map: "First Floor" },
    { id: "living_room", name: "Living Room", map: "First Floor" },
    { id: "kids_bedroom", name: "Kids bedroom", map: "Second Floor" },
    { id: "porch", name: "Porch", map: null },
  ];

  it("reaches the rooms on the map it is on, and any where the maps aren't known", () => {
    expect(roomReachable(ROOMS[0], "First Floor")).toBe(true);
    expect(roomReachable(ROOMS[2], "First Floor")).toBe(false);
    expect(roomReachable(ROOMS[2], null)).toBe(true);
    expect(roomReachable(ROOMS[3], "First Floor")).toBe(true);
  });

  it("groups the rooms by map in the order they come, each saying whether it is reachable", () => {
    expect(roomGroups(ROOMS, "Second Floor")).toEqual([
      { map: "First Floor", reachable: false, rooms: [ROOMS[0], ROOMS[1]] },
      { map: "Second Floor", reachable: true, rooms: [ROOMS[2]] },
      { map: null, reachable: true, rooms: [ROOMS[3]] },
    ]);
    expect(roomGroups([], "First Floor")).toEqual([]);
  });
});
