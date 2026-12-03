// vacuum-rooms.js: a vacuum's rooms as Home Assistant's clean_area knows
// them — the areas its entity settings match to its segments, on its maps.
import { describe, expect, it } from "vitest";
import { resolveVacuumRooms } from "../../vacuum-rooms.js";

const AREAS = [
  { area_id: "kitchen", name: "Kitchen" },
  { area_id: "living_room", name: "Living Room" },
  { area_id: "dining_room", name: "Dining Room" },
  { area_id: "kids_bedroom", name: "Kids bedroom" },
  { area_id: "main_bedroom", name: "Main Bedroom" },
];

// As Roborock reports them: `<map flag>_<segment>`, the map's name its group.
const SEGMENTS = [
  { id: "1_20", name: "Room", group: "Second Floor" },
  { id: "0_16", name: "Room", group: "First Floor" },
  { id: "0_17", name: "Room", group: "First Floor" },
  { id: "0_18", name: "Room", group: "First Floor" },
  { id: "1_21", name: "Room", group: "Second Floor" },
];

const vacuum = (vacuumOptions) => ({
  entity_id: "vacuum.roborock_q5_pro",
  options: vacuumOptions === undefined ? { conversation: { should_expose: true } } : { vacuum: vacuumOptions },
});

describe("resolveVacuumRooms", () => {
  it("names each matched area, on the map its segments are on, the maps in the order HA saw them", () => {
    const rooms = resolveVacuumRooms(
      [
        vacuum({
          area_mapping: { living_room: ["0_17"], kitchen: ["0_16", "0_18"], kids_bedroom: ["1_21"], main_bedroom: ["1_20"] },
          last_seen_segments: SEGMENTS,
        }),
      ],
      AREAS,
    );
    expect(rooms).toEqual({
      "vacuum.roborock_q5_pro": [
        // Second Floor's segment came first in HA's list.
        { id: "kids_bedroom", name: "Kids bedroom", map: "Second Floor" },
        { id: "main_bedroom", name: "Main Bedroom", map: "Second Floor" },
        { id: "kitchen", name: "Kitchen", map: "First Floor" },
        { id: "living_room", name: "Living Room", map: "First Floor" },
      ],
    });
  });

  it("has none before any area is matched — options without the vacuum's, or no mapping", () => {
    expect(resolveVacuumRooms([vacuum(undefined)], AREAS)).toEqual({ "vacuum.roborock_q5_pro": [] });
    expect(resolveVacuumRooms([vacuum({ last_seen_segments: SEGMENTS })], AREAS)).toEqual({ "vacuum.roborock_q5_pro": [] });
    expect(resolveVacuumRooms([{ entity_id: "vacuum.x" }], AREAS)).toEqual({ "vacuum.x": [] });
  });

  it("leaves out an area mapped to no segment and one the registry no longer has", () => {
    const rooms = resolveVacuumRooms(
      [vacuum({ area_mapping: { kitchen: [], gone: ["0_16"], dining_room: ["0_18"] }, last_seen_segments: SEGMENTS })],
      AREAS,
    );
    expect(rooms["vacuum.roborock_q5_pro"]).toEqual([{ id: "dining_room", name: "Dining Room", map: "First Floor" }]);
  });

  it("puts a room on no map where the integration has none, or a segment HA didn't list, after the maps", () => {
    const rooms = resolveVacuumRooms(
      [
        vacuum({
          area_mapping: { kitchen: ["7"], living_room: ["0_17"], dining_room: ["9"] },
          last_seen_segments: [
            { id: "0_17", name: "Room", group: "First Floor" },
            { id: "7", name: "Kitchen" },
            { id: "8", name: "Unnamed map", group: "  " },
          ],
        }),
      ],
      AREAS,
    );
    expect(rooms["vacuum.roborock_q5_pro"]).toEqual([
      { id: "living_room", name: "Living Room", map: "First Floor" },
      { id: "dining_room", name: "Dining Room", map: null },
      { id: "kitchen", name: "Kitchen", map: null },
    ]);
  });

  it("takes nothing from what isn't an entry", () => {
    expect(resolveVacuumRooms([null, { options: {} }], AREAS)).toEqual({});
    expect(resolveVacuumRooms(undefined, undefined)).toEqual({});
  });
});
