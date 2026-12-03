// The rooms a vacuum can be sent to (0.182.0), as Home Assistant's own
// "Clean area" action (`vacuum.clean_area`, 2026.3) knows them. A vacuum's
// integration reports its segments — Roborock's are its rooms, each on one of
// its maps, `{ id: "<map flag>_<segment>", name, group: "<map name>" }` — and
// the user matches each to a Home Assistant area in the vacuum's entity
// settings. HA keeps that in the entity's registry options:
//
//   options.vacuum.area_mapping:       { <area_id>: [<segment id>, …] }
//   options.vacuum.last_seen_segments: [{ id, name, group }, …]
//
// so a room here is an area that mapping names, called what the area is
// called, on the map ("floor") its segments are on — `group` of the first of
// them HA saw when the mapping was saved, null where the integration has no
// maps or the map no name. clean_area takes the areas; the server holds a
// page to the ones listed here (ha-socket.js's `hooks.vacuumAreas`).
//
// Nothing is mapped until the user maps it, and then a vacuum has no rooms
// and the page offers none: the dropdown is left out, as a feature without its
// entities is.

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

/**
 * `{ <vacuum entity id>: [{ id, name, map }] }` for the vacuums given:
 * `entries` are their entity registry entries as `config/entity_registry/get`
 * answers (the list doesn't carry options), `areas` the area registry. Each
 * vacuum's rooms are in map order — the maps in the order HA saw their
 * segments, a room on none last — then by name. An area the registry no
 * longer has, or one mapped to no segment, is left out.
 */
export function resolveVacuumRooms(entries, areas) {
  const areaName = new Map((areas ?? []).map((a) => [a.area_id, a.name]));
  const out = {};
  for (const entry of entries ?? []) {
    if (!entry || typeof entry.entity_id !== "string") continue;
    const options = entry.options?.vacuum ?? {};
    const mapping = options.area_mapping;
    if (!mapping || typeof mapping !== "object") {
      out[entry.entity_id] = [];
      continue;
    }
    const seen = Array.isArray(options.last_seen_segments) ? options.last_seen_segments : [];
    const groupOf = new Map(seen.map((s) => [s?.id, typeof s?.group === "string" && s.group.trim() ? s.group : null]));
    // The maps in the order HA saw their segments (Roborock's: by map flag).
    const mapOrder = [...new Set(seen.map((s) => groupOf.get(s?.id)).filter(Boolean))];
    const rank = (map) => (map == null ? mapOrder.length : mapOrder.indexOf(map));

    const rooms = [];
    for (const [areaId, segments] of Object.entries(mapping)) {
      if (!Array.isArray(segments) || segments.length === 0) continue;
      if (!areaName.has(areaId)) continue;
      const map = segments.map((id) => groupOf.get(id)).find(Boolean) ?? null;
      rooms.push({ id: areaId, name: areaName.get(areaId), map });
    }
    rooms.sort((a, b) => rank(a.map) - rank(b.map) || collator.compare(a.name, b.name));
    out[entry.entity_id] = rooms;
  }
  return out;
}
