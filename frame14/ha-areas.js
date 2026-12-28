// The lights by room (0.122). Home Assistant keeps rooms as areas, and which
// area an entity is in lives in its registries, not its state: the entity
// registry gives an entity its own area or its device, and the device registry
// the device's area. Once the socket is primed (index.js wires startHaSocket's
// `onPrimed` here) the three registries are read over it, and:
//   - every `light.*` in a configured area (`light_areas`: an area's id or its
//     name, case and punctuation aside) joins the lights after the explicit
//     `light_entities` — unless the registry disables or hides it, or it is a
//     config / diagnostic entity (a smart plug's indicator LED);
//   - every light and switch, explicit or found, is put in its room, for
//     /lights to group them: `rooms` in GET /api/entities, the configured
//     areas first in their configured order, then any other area an explicit
//     entity is in, by name. One in no area stays in `lights` and no room;
//   - every configured camera (`camera_entities`, `camera_entity`) is put in
//     its room too (`cameras` on the room, 0.144), for its full screen to
//     carry the room's lights as buttons. A camera in no room, or in a room
//     with no light, is in none — there is nothing to control from it.
// HA pushes a registry change as an event; the socket hands it to
// scheduleLightAreasRefresh, which re-reads a second later, and either way a
// changed answer goes to every page over io ("entities"), which takes it as
// its /api/entities answer. Until HA answers, or when it can't (an old core,
// a token that may not read the registries), it is the explicit list and no
// rooms, as before 0.122.
//
// The same read finds the Unraid servers (0.151.0, unraid.js): `unraid` in
// the answer, none until the registries are in. And the rooms each configured
// vacuum can be sent to (0.182.0, vacuum-rooms.js): `vacuumRooms`, read from
// each vacuum's own registry entry — the list leaves out the options its
// rooms are kept in — so a mapping changed in Home Assistant reaches the
// pages with the registry event that says so.
import { WEATHER_ALERTS } from "./config.js";
import { ENTITIES } from "./entities.js";
import { PHOTOS_ENABLED } from "./photos.js";
import { ACCESS_ENABLED } from "./access.js";
import { STOCKS_ENABLED } from "./stocks.js";
import { isHaConnected, sendCommand } from "./ha-socket.js";
import { resolveUnraid } from "./unraid.js";
import { resolveVacuumRooms } from "./vacuum-rooms.js";

let resolved = { lights: [...ENTITIES.lights], rooms: [] };
let unraid = [];
let vacuumRooms = {};

/** The lights and rooms as last resolved (GET /api/entities' `lights` / `rooms`). */
export function lightsConfig() {
  return resolved;
}

/** The areas a configured vacuum may be sent to clean (vacuum-rooms.js), by id. */
export function vacuumAreaIds(vacuumId) {
  return (vacuumRooms[vacuumId] ?? []).map((room) => room.id);
}

/**
 * What GET /api/entities answers, and what io "entities" carries; `photos`
 * (0.145.0) is whether photos are set up — `immich_album_ids` since 0.162.0 —
 * for the pages to leave Photos out,
 * `account` (0.168.0) whether Cloudflare Access names people
 * (`cloudflare_access_team`), for Settings to show its Account card,
 * `unraid` (0.151.0) the Unraid servers and their containers, `stocks`
 * (0.179.0) the Stocks page's tickers — none without a `finnhub_api_key`, so
 * the pages leave Stocks out —, `vacuumRooms` (0.182.0) each configured
 * vacuum's rooms, the areas Home Assistant has matched to its segments, and
 * `weatherAlerts` (0.192.0) whether `weather_alerts` is turned on.
 */
export function entitiesPayload() {
  return {
    ...ENTITIES,
    lights: resolved.lights,
    rooms: resolved.rooms,
    photos: PHOTOS_ENABLED,
    account: ACCESS_ENABLED,
    unraid,
    stocks: STOCKS_ENABLED ? ENTITIES.stocks : [],
    vacuumRooms,
    weatherAlerts: WEATHER_ALERTS,
  };
}

// "Living Room", "living room" and "living_room" all name the same area.
const norm = (s) =>
  String(s)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

function resolve(areas, devices, entities) {
  const areaById = new Map(
    areas.map((a) => [a.area_id, { id: a.area_id, name: a.name }]),
  );
  // The configured areas, as area ids, in their configured order.
  const wanted = [];
  for (const entry of ENTITIES.lightAreas) {
    const key = norm(entry);
    const area =
      areas.find((a) => a.area_id === entry) ??
      areas.find((a) => norm(a.area_id) === key || norm(a.name) === key);
    if (!area) {
      console.warn(`[ha-areas] no area "${entry}" in Home Assistant`);
      continue;
    }
    if (!wanted.includes(area.area_id)) wanted.push(area.area_id);
  }

  const deviceArea = new Map(devices.map((d) => [d.id, d.area_id ?? null]));
  const areaOf = new Map(); // entity_id -> area_id
  const found = [];
  for (const e of entities) {
    const areaId =
      e.area_id ?? (e.device_id ? deviceArea.get(e.device_id) : null) ?? null;
    if (areaId) areaOf.set(e.entity_id, areaId);
    if (!e.entity_id.startsWith("light.")) continue;
    if (!areaId || !wanted.includes(areaId)) continue;
    if (e.disabled_by || e.hidden_by || e.entity_category) continue;
    found.push(e.entity_id);
  }
  found.sort();

  const lights = [...ENTITIES.lights];
  for (const id of found) if (!lights.includes(id)) lights.push(id);

  const rooms = new Map(
    wanted.map((id) => [id, { ...areaById.get(id), lights: [], cameras: [] }]),
  );
  for (const id of lights) {
    const areaId = areaOf.get(id);
    if (!areaId || !areaById.has(areaId)) continue;
    if (!rooms.has(areaId))
      rooms.set(areaId, { ...areaById.get(areaId), lights: [], cameras: [] });
    rooms.get(areaId).lights.push(id);
  }
  // The cameras, into the rooms the lights made: a camera's area is its own,
  // else its device's, as a light's.
  const cameras = [...new Set([...(ENTITIES.cameras ?? []), ENTITIES.camera])];
  for (const id of cameras) {
    const room = id && rooms.get(areaOf.get(id));
    if (room) room.cameras.push(id);
  }
  const collator = new Intl.Collator(undefined, {
    sensitivity: "base",
    numeric: true,
  });
  const rank = (room) => {
    const i = wanted.indexOf(room.id);
    return i === -1 ? wanted.length : i;
  };
  const ordered = [...rooms.values()]
    .filter((room) => room.lights.length > 0)
    .sort((a, b) => rank(a) - rank(b) || collator.compare(a.name, b.name));
  return { lights, rooms: ordered };
}

let refreshing = null;
let timer = null;

/**
 * Read HA's registries and resolve the lights and rooms; a changed answer is
 * sent to every page. One read at a time; nothing without the socket.
 */
export function refreshLightAreas(io) {
  if (!isHaConnected()) return Promise.resolve();
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const [areas, devices, entities] = await Promise.all([
        sendCommand("config/area_registry/list", {}),
        sendCommand("config/device_registry/list", {}),
        sendCommand("config/entity_registry/list", {}),
      ]);
      if (![areas, devices, entities].every(Array.isArray))
        throw new Error("the registries didn't come back as lists");
      const vacuums = await vacuumEntries(entities);
      const before = JSON.stringify(entitiesPayload());
      const next = resolve(areas, devices, entities);
      resolved = next;
      unraid = resolveUnraid(devices, entities);
      vacuumRooms = resolveVacuumRooms(vacuums, areas);
      const changed = JSON.stringify(entitiesPayload()) !== before;
      console.log(
        `[ha-areas] ${next.lights.length} lights and switches in ${next.rooms.length} rooms (${ENTITIES.lightAreas.length} areas configured)`,
      );
      for (const [id, rooms] of Object.entries(vacuumRooms))
        if (rooms.length > 0)
          console.log(`[ha-areas] ${id}: ${rooms.length} rooms to clean (${rooms.map((r) => r.name).join(", ")})`);
      if (unraid.length > 0)
        console.log(
          `[ha-areas] Unraid: ${unraid.map((s) => `${s.name} (${s.containers.length} containers)`).join(", ")}`,
        );
      if (changed) io.emit("entities", entitiesPayload());
    } catch (e) {
      console.warn("[ha-areas] couldn't read the registries:", e.message);
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/**
 * The configured vacuums' own registry entries, options and all. One the
 * registry doesn't list (a vacuum with no unique id) or that can't be read has
 * no rooms; it doesn't keep the lights from being resolved.
 */
async function vacuumEntries(entities) {
  const listed = new Set(entities.map((e) => e.entity_id));
  const ids = (ENTITIES.vacuums ?? []).filter((id) => listed.has(id));
  const read = await Promise.allSettled(
    ids.map((entity_id) => sendCommand("config/entity_registry/get", { entity_id })),
  );
  return read.flatMap((r, i) => {
    if (r.status === "fulfilled") return [r.value];
    console.warn(`[ha-areas] couldn't read ${ids[i]}'s registry entry:`, r.reason?.message);
    return [];
  });
}

/** A registry changed: re-read once it has settled (a rename touches several). */
export function scheduleLightAreasRefresh(io, delayMs = 1000) {
  clearTimeout(timer);
  timer = setTimeout(() => void refreshLightAreas(io), delayMs);
}
