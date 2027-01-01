#!/usr/bin/env node
// A stand-in Home Assistant for the tests: its REST API and WebSocket on one
// port, with a house's worth of states (a snapshot of the real one, plus a
// running printer and a cleaning vacuum so every card has something to show),
// the area / device / entity registries for the lights by room, forecasts,
// calendars, history and statistics. Service calls change the states and are
// pushed back as state_changed events, as Home Assistant does.
//
// As a module: `const stub = await createStub({ port })` — `stub.setState`,
// `stub.pushEvent`, `stub.calls()`, `stub.reset()`, `stub.close()`. As a command (Playwright's
// webServer, `npm run stub`): `STUB_PORT=8310 node tests/stub/stub-ha.mjs`.
//
// Test-only endpoints, for a test to steer it:
//   POST /_stub/state    {"entity_id", "state", "attributes"} — set a state
//   POST /_stub/service  {"delay_ms", "fail": {"light.x": "why"}, "silent": [ids],
//                        "plain_release_notes"}
//                        — slow, refuse, or swallow service calls; and answer
//                        update/release_notes the way Home Assistant did up to
//                        2026.11 (the bare text) instead of 2026.12's
//                        { release_notes, messages }
//   POST /_stub/registry {"entity_id", "area_id", "options"} — move an entity
//                        to an area, or give it options (a vacuum's rooms:
//                        `{ vacuum: { area_mapping, last_seen_segments } }`)
//   GET  /_stub/calls    — the service calls made since the last reset, as
//                        { domain, service, data } (0.182.0)
//   POST /_stub/event    {"event_type", "data"} — fire an event, as an
//                        automation's `event:` action does (frame14_notify,
//                        frame14_clip — whose `media` the /media/local/ view
//                        answers with a GIF)
//   POST /_stub/push/:id — a stand-in push service (0.160.0): what the add-on
//                        sends a subscription with this endpoint is kept
//   GET  /_stub/pushes   — what it kept: { id, headers, body (base64) }
//   GET  /_stub/access/certs — a stand-in Cloudflare Access team's signing
//                        keys (0.168.0; FRAME14_ACCESS_CERTS_URL names it)
//   POST /_stub/access/token {"email", "expires_in"} — a token as Access
//                        issues one for that person, signed with that key
//
// A stand-in Finnhub (0.179.0; FRAME14_FINNHUB_URL / FRAME14_FINNHUB_WS_URL
// name it, FINNHUB_API_KEY is STUB.stocks.key), answering with what the real
// one sent (finnhub-samples.json):
//   GET  /_stub/finnhub/api/v1/quote?symbol= and …/stock/market-status
//   GET  …/stock/profile2, …/stock/metric, …/stock/recommendation and
//        …/company-news ?symbol= — a ticker's detail (0.180.0), the same
//                        answers all run long (the server keeps them, and a
//                        reset doesn't reach its memory): AAPL every part,
//                        SPY as an ETF — no profile, no analysts —, any
//                        other ticker nothing; a headline `agoMinutes` old
//   WS   /_stub/finnhub/ws?token= — subscribe / unsubscribe, and the trades
//   POST /_stub/finnhub/trade {"symbol", "price", "conditions", "volume"} — a
//                        trade to the sockets subscribed to it, stamped in the
//                        regular session after the quotes' moment whatever
//                        the hour; answers { delivered }, how many got it
//   POST /_stub/finnhub/quote {"symbol", "c", "d", "dp", …} — a ticker's
//                        quote changed, newer than every trade so far
//   POST /_stub/finnhub/session {"session", "isOpen", "holiday"} — the market
//   POST /_stub/finnhub/refuse {"rest", "socket"} — refuse the key (401) on
//                        REST, on the socket's handshake, or both; a refused
//                        socket's clients are dropped
//   POST /_stub/assist   {"delay_ms", "fail", "forget"} — the voice
//                        pipeline's text runs (0.183.0, the chat): the time
//                        between the reply's pieces, a failure's words (null
//                        for none), and every conversation forgotten, as Home
//                        Assistant forgets one after a quiet while
//   GET  /_stub/assist   — the runs asked for since the last reset, as
//                        { id, pipeline, conversation_id, text, start_stage,
//                        end_stage, cancelled }; a wake word's (0.184.0) with
//                        its `input`, `timeout`, `handler` and the audio it
//                        was sent, `audio_bytes` (and `audio_ended`)
//   POST /_stub/assist/wake {"text"} — the wake word heard on the newest
//                        listening run (0.184.0): the turn goes on from it —
//                        "<text>" heard, the lights turned on (a local
//                        intent: the server's success chime, no speech) —
//                        at the text runs' pace; 404 with nobody listening
// The home's location (GET /api/config) and a stand-in National Weather
// Service (0.192.0; FRAME14_WEATHER_ALERTS_URL names it), with no alerts
// until a test sets some:
//   GET  /_stub/nws/alerts/active?point= — a FeatureCollection of them (400
//                        without a point, as NWS refuses a bad one)
//   POST /_stub/nws      {"alerts": [properties]} — set them
//                        (nws-samples.json has some of real shape)
//   POST /_stub/reset    — every state, registry and behaviour as at start
//                        (the Finnhub socket's clients dropped too)
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import { pathToFileURL } from "node:url";
import { WebSocketServer } from "ws";

/** What the real Finnhub answered (0.179.0), token-free. */
const FINNHUB = JSON.parse(fs.readFileSync(new URL("./finnhub-samples.json", import.meta.url), "utf-8"));

/** The names Home Assistant gives the entities in the stub's house. */
export const STUB = {
  printer: "sensor.a1_03919c442700723",
  envoy: "sensor.envoy_482518016321",
  h2s: "h2s_0938aj622701347",
  vacuum: "roborock_q5_pro",
  addonUpdate: "update.frame14_update",
  /** The stand-in Cloudflare Access team (0.168.0): CLOUDFLARE_ACCESS_TEAM in playwright.config. */
  accessTeam: "e2e",
  accessIssuer: "https://e2e.cloudflareaccess.com",
  /** The scenes (0.165.0): the two frame14.test.json lists, and two it doesn't. */
  scenes: {
    movie: "automation.living_room_movie_mode",
    reading: "scene.reading",
    script: "script.good_night",
    automation: "automation.vacation_mode",
  },
  /**
   * The vacuum's rooms (0.182.0), as Home Assistant's Roborock integration
   * reports its segments — `<map flag>_<segment>`, on its two maps — and the
   * areas its entity settings match them to. The hallway is matched to none.
   */
  vacuumSegments: [
    { id: "0_16", name: "Kitchen", group: "First Floor" },
    { id: "0_17", name: "Living room", group: "First Floor" },
    { id: "0_18", name: "Dining room", group: "First Floor" },
    { id: "0_19", name: "Hallway", group: "First Floor" },
    { id: "1_20", name: "Bedroom", group: "Second Floor" },
    { id: "1_21", name: "Kids room", group: "Second Floor" },
  ],
  vacuumAreas: {
    kitchen: ["0_16"],
    living_room: ["0_17"],
    dining_room: ["0_18"],
    primary_bedroom: ["1_20"],
    aidens_room: ["1_21"],
  },
  /** Home Assistant's Immich account (its config entry's unique id) and albums (0.162.0). */
  immichAccount: "stub-immich",
  albums: {
    family: "aaaaaaaa-0000-4000-8000-000000000001",
    garden: "aaaaaaaa-0000-4000-8000-000000000002",
    // Not in frame14.test.json's albums: its photo is never served.
    private: "aaaaaaaa-0000-4000-8000-000000000003",
  },
  /**
   * The stand-in Finnhub (0.179.0): the key it takes (FINNHUB_API_KEY in
   * playwright.config) and frame14.test.json's tickers' quotes.
   */
  stocks: {
    key: "e2e-finnhub",
    quotes: FINNHUB.quotes,
    market: FINNHUB.market,
    details: FINNHUB.details,
  },
};

// The photos in HA's Immich: id, file name, mime type — a video among them,
// which the slideshow leaves out.
const photo = (n) => `11111111-0000-4000-8000-${String(n).padStart(12, "0")}`;
const IMMICH_ALBUMS = [
  {
    id: STUB.albums.family,
    name: "Family",
    assets: [
      [photo(1), "beach.jpg", "image/jpeg"],
      [photo(2), "dog.heic", "image/heic"],
      [photo(3), "party.mp4", "video/mp4"],
      [photo(4), "lake.jpg", "image/jpeg"],
    ],
  },
  { id: STUB.albums.garden, name: "Garden", assets: [[photo(5), "roses.png", "image/png"], [photo(6), "tulips.jpg", "image/jpeg"]] },
  { id: STUB.albums.private, name: "Private", assets: [[photo(7), "secret.jpg", "image/jpeg"]] },
];

/**
 * HA's Immich media source as `media_source/browse_media` answers it
 * (homeassistant/components/immich/media_source.py): the accounts, an
 * account's albums, an album's photos; null for anything else.
 */
function browseImmich(mediaContentId) {
  const ROOT = "media-source://immich";
  const acct = STUB.immichAccount;
  const dir = (identifier, title, children) => ({
    title,
    media_class: "directory",
    media_content_type: "image",
    media_content_id: identifier ? `${ROOT}/${identifier}` : ROOT,
    can_play: false,
    can_expand: true,
    children_media_class: "directory",
    thumbnail: null,
    not_shown: 0,
    children,
  });
  const child = (identifier, title, extra = {}) => ({
    title,
    media_class: "directory",
    media_content_type: "image",
    media_content_id: `${ROOT}/${identifier}`,
    can_play: false,
    can_expand: true,
    thumbnail: null,
    ...extra,
  });
  if (mediaContentId === ROOT) return dir("", "Immich", [child(acct, "Evan")]);
  if (mediaContentId === `${ROOT}/${acct}|albums`) {
    return dir(`${acct}|albums`, "albums", IMMICH_ALBUMS.map((a) => child(`${acct}|albums|${a.id}`, a.name, { thumbnail: `/immich/${acct}/${a.assets[0][0]}/thumbnail/image/jpg` })));
  }
  const album = IMMICH_ALBUMS.find((a) => mediaContentId === `${ROOT}/${acct}|albums|${a.id}`);
  if (!album) return null;
  return dir(
    `${acct}|albums|${album.id}`,
    album.name,
    album.assets.map(([id, file, mime]) => ({
      title: file,
      media_class: mime.startsWith("video/") ? "video" : "image",
      media_content_type: mime,
      media_content_id: `${ROOT}/${acct}|albums|${album.id}|${id}|${file}|${mime}`,
      can_play: mime.startsWith("video/"),
      can_expand: false,
      thumbnail: `/immich/${acct}/${id}/thumbnail/${mime.startsWith("video/") ? "image/jpeg" : mime}`,
    })),
  );
}

// A 1x1 GIF, for a clip under HA's /media/ view (seen.js, 0.178.0).
const GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

// A 1x1 JPEG, for the camera stills and the printer camera's frames.
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64",
);

function coverSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#e8e8e8"/><g transform="translate(100 105)"><path d="M0 -60 L52 -30 L52 30 L0 60 L-52 30 L-52 -30 Z" fill="#f28c28"/><path d="M0 -60 L52 -30 L0 0 L-52 -30 Z" fill="#ffb361"/><path d="M0 0 L52 -30 L52 30 L0 60 Z" fill="#c96a14"/></g></svg>`;
}
function mapSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 320"><rect width="400" height="320" fill="none"/><path d="M40 40 H250 V120 H360 V280 H140 V200 H40 Z" fill="#6d9eeb" opacity=".55"/><path d="M60 60 H230 V180 H60 Z" fill="#93c47d" opacity=".7"/><path d="M160 140 H340 V260 H160 Z" fill="#ffd966" opacity=".7"/><circle cx="320" cy="240" r="9" fill="#fff"/></svg>`;
}

export function createStub({ port = 8310, host = "127.0.0.1", log = () => {} } = {}) {
  const now = new Date();
  const iso = (d) => d.toISOString();
  const inMin = (m) => new Date(now.getTime() + m * 60_000);

  const S = (entity_id, state, attributes = {}) => ({
    entity_id,
    state: String(state),
    attributes,
    last_changed: iso(inMin(-30)),
    last_updated: iso(inMin(-1)),
    context: { id: "stub" },
  });

  const light = (id, name, on, extra = {}) =>
    S(id, on ? "on" : "off", {
      friendly_name: name,
      supported_color_modes: ["color_temp", "xy"],
      color_mode: on ? "color_temp" : null,
      brightness: on ? 255 : null,
      color_temp_kelvin: on ? 2800 : null,
      min_color_temp_kelvin: 2000,
      max_color_temp_kelvin: 6535,
      rgb_color: on ? [255, 171, 96] : null,
      ...extra,
    });

  const climate = (id, name, state, cur, target, extra = {}) =>
    S(id, state, {
      friendly_name: name,
      hvac_modes: ["off", "auto", "cool", "dry", "fan_only", "heat"],
      min_temp: 47,
      max_temp: 86,
      target_temp_step: 1,
      fan_modes: ["auto", "low", "medium", "high", "turbo"],
      current_temperature: cur,
      temperature: target,
      fan_mode: "auto",
      supported_features: 441,
      ...extra,
    });

  const power = (id, name, w) =>
    S(id, w, {
      friendly_name: name,
      unit_of_measurement: "W",
      device_class: "power",
      state_class: "measurement",
    });

  const { printer: P, envoy: E, h2s: HN, vacuum: V } = STUB;
  const H = `sensor.${HN}`;

  // An Unraid server (0.151.0) as Home Assistant's Unraid integration has
  // it: the server's sensors and six containers, every entity in the registry
  // under platform "unraid" with its unique id `<uuid>_<key>`. Plex's CPU and
  // memory sensors enabled, radarr's CPU sensor disabled (no state) as the
  // integration leaves them; a hidden container switch, an autostart switch
  // and the array switch the page leaves out; two VMs, Home Assistant's
  // running. Some carry the area-prefixed id newer entities get
  // (`switch.workshop_unserver_…`).
  const unraidEntities = () => {
    const container = (id, name, state, status, extra = {}) => ({
      id, key: `container_switch_${name}`, state,
      attrs: { friendly_name: `UnServer Container ${name}`, status, container_name: name, image: `stub/${name.toLowerCase()}`, auto_start: state === "on", ...extra },
    });
    return [
      { id: "sensor.unserver_cpu_usage", key: "cpu_usage", state: "13.7", attrs: { friendly_name: "UnServer CPU usage", unit_of_measurement: "%", state_class: "measurement", cpu_model: "Intel Core i5-12600K", cpu_cores: 10, cpu_threads: 16 } },
      { id: "sensor.unserver_ram_usage", key: "ram_usage", state: "82.2", attrs: { friendly_name: "UnServer RAM usage", unit_of_measurement: "%", state_class: "measurement", total: "31.1 GB", used: "30.8 GB", free: "298.3 MB", available: "5.5 GB" } },
      { id: "sensor.unserver_ram_used", key: "ram_used", state: "25.5676803588867", attrs: { friendly_name: "UnServer RAM used", unit_of_measurement: "GiB", device_class: "data_size" } },
      { id: "sensor.unserver_cpu_temperature", key: "cpu_temp", state: "75.2", attrs: { friendly_name: "UnServer CPU temperature", unit_of_measurement: "°F", device_class: "temperature" } },
      { id: "sensor.unserver_cpu_power", key: "cpu_power", state: "16.6", attrs: { friendly_name: "UnServer CPU power", unit_of_measurement: "W", device_class: "power" } },
      { id: "sensor.unserver_docker_total_cpu", key: "docker_total_cpu", state: "6.64", attrs: { friendly_name: "UnServer Docker total CPU", unit_of_measurement: "%", container_count: 6 } },
      { id: "sensor.unserver_docker_total_memory_used", key: "docker_total_memory_bytes", state: "8.56265330687165", attrs: { friendly_name: "UnServer Docker total memory used", unit_of_measurement: "GiB", device_class: "data_size" } },
      { id: "sensor.unserver_up_since", key: "uptime", state: iso(inMin(-(43 * 60 + 10))), attrs: { friendly_name: "UnServer Up since", device_class: "timestamp" } },
      { id: "sensor.unserver_unraid_version", key: "unraid_version", state: "7.3.4", attrs: { friendly_name: "UnServer Unraid version" } },
      { id: "switch.unserver_array", key: "array", state: "on", attrs: { friendly_name: "UnServer Array" } },
      { id: "switch.unserver_vm_home_assistant", key: "vm_switch_Home Assistant", state: "on", attrs: { friendly_name: "UnServer VM Home Assistant", state: "RUNNING", vm_name: "Home Assistant" } },
      { id: "switch.workshop_unserver_vm_windows_11", key: "vm_switch_Windows 11", state: "off", attrs: { friendly_name: "UnServer VM Windows 11", state: "SHUTOFF", vm_name: "Windows 11" } },
      container("switch.unserver_container_plex", "Plex", "on", "RUNNING"),
      { id: "switch.unserver_container_plex_autostart", key: "container_autostart_Plex", state: "on", attrs: { friendly_name: "UnServer Container Plex autostart" } },
      { id: "sensor.unserver_container_plex_cpu", key: "container_Plex_cpu", state: "2.13", attrs: { friendly_name: "UnServer Container Plex CPU", unit_of_measurement: "%" } },
      { id: "sensor.workshop_unserver_container_plex_memory_used", key: "container_Plex_memory_used", state: "512.3", attrs: { friendly_name: "UnServer Container Plex memory used", unit_of_measurement: "MB", device_class: "data_size" } },
      container("switch.unserver_container_radarr", "radarr", "on", "RUNNING"),
      { id: "sensor.unserver_container_radarr_cpu", key: "container_radarr_cpu", disabled: true },
      container("switch.unserver_container_adguard_home", "AdGuard-Home", "on", "RUNNING"),
      container("switch.workshop_unserver_container_immich_server", "Immich-Server", "on", "PAUSED"),
      container("switch.unserver_container_valheim2026", "Valheim2026", "off", "EXITED"),
      container("switch.unserver_container_binhex_filebrowser", "binhex-filebrowser", "off", "EXITED"),
      { ...container("switch.unserver_container_ghost", "Ghost", "on", "RUNNING"), hidden: true },
    ];
  };
  const UNRAID_UUID = "42874c87-0000-4000-8000-000000000001";

  const initialStates = () => [
    light("light.living_room", "Living Room", true, { icon: "mdi:sofa", brightness: 204 }),
    light("light.kitchen_main_lights", "Kitchen Main Lights", false, { icon: "mdi:ceiling-light" }),
    light("light.living_room_fireplace", "Kitchen Island Lights", false, { icon: "mdi:chandelier" }),
    light("light.backyard", "Backyard", false, { icon: "mdi:grill" }),
    light("light.lady_lamp", "Reading Nook", false),
    light("light.kitchen_cabinet_lights", "Kitchen Cabinet Lights", true, { brightness: 89 }),
    S("switch.sonoff_1001816bdb", "unavailable", { friendly_name: "Christmas Tree", icon: "mdi:pine-tree" }),
    light("light.dining_room_chandelier", "Dining Room Chandelier", false),
    light("light.front_yard", "Front Yard", false),
    S("switch.ihome_smartplug_05b4df_outlet", "off", { friendly_name: "Smart Plug" }),
    light("light.front_porch", "Front Porch", false, { icon: "mdi:mailbox" }),
    light("light.hue_ambiance_lamp_1", "Evans Lamp", false),
    light("light.lizs_lamp", "Liz’s Lamp", false),
    light("light.movie_theater", "Movie Theater", true, { icon: "mdi:theater" }),
    light("light.evans_office", "Evan’s Office", true, { icon: "mdi:controller" }),
    light("light.aidens_hatch_light", "Kid's Hatch Light", true, {
      supported_color_modes: ["rgb"], color_mode: "rgb", brightness: 128, rgb_color: [0, 0, 255],
    }),
    light("light.basement_2", "Basement", false),
    light("light.workshop", "Workshop", false),
    light("light.living_room_floor_lamp", "Floor Lamp", false),
    light("light.kitchen_plug_indicator", "Kitchen Plug Indicator", true),

    // The Lights page's scenes (0.165.0): an automation with no trigger of
    // its own (a dashboard button's), a scene never yet turned on (Home
    // Assistant says "unknown" until one is) with an icon, and a script and
    // an automation frame14.test.json doesn't list, which nothing may run.
    S(STUB.scenes.movie, "on", { friendly_name: "Living Room Movie Mode", id: "1779408135975", last_triggered: null, mode: "single", current: 0 }),
    S(STUB.scenes.reading, "unknown", { friendly_name: "Reading", icon: "mdi:book-open-variant", entity_id: ["light.lady_lamp"] }),
    S(STUB.scenes.script, "off", { friendly_name: "Good Night", last_triggered: null, mode: "single", current: 0 }),
    S(STUB.scenes.automation, "on", { friendly_name: "Vacation Mode", id: "1779408135976", last_triggered: null, mode: "single", current: 0 }),

    S("weather.systems_weatherkit", "cloudy", {
      friendly_name: "weatherkit",
      temperature: 74, apparent_temperature: 70, dew_point: 62, temperature_unit: "°F",
      humidity: 65, cloud_coverage: 100, uv_index: 3, pressure: 29.75, pressure_unit: "inHg",
      wind_bearing: 275, wind_gust_speed: 20.51, wind_speed: 10.51, wind_speed_unit: "mph",
      visibility: 16.51, visibility_unit: "mi", precipitation_unit: "in", supported_features: 3,
    }),
    S("sensor.openweathermap_temperature", 74, { friendly_name: "OpenWeatherMap Temperature", unit_of_measurement: "°F", device_class: "temperature" }),

    climate("climate.samsung_airconditioner_1", "Localthings 1st FLR AC", "heat", 64, 70, { hvac_action: "heating", current_humidity: 46 }),
    climate("climate.samsung_airconditioner_2", "Localthings 2nd FLR AC", "off", 68, 68),
    climate("climate.samsung_airconditioner_3rd_flr", "Localthings 3rd FLR AC", "cool", 75, 72, { fan_mode: "turbo", hvac_action: "cooling" }),
    climate("climate.samsung_airconditioner_3", "Localthings Master AC", "off", 68, 68),

    S(`${E}_current_power_production`, "0.903", { unit_of_measurement: "kW", device_class: "power", friendly_name: "Current power production" }),
    S(`${E}_current_power_consumption`, "1.184", { unit_of_measurement: "kW", device_class: "power", friendly_name: "Current power consumption" }),
    S(`${E}_energy_production_today`, "10.98", { unit_of_measurement: "kWh", device_class: "energy", state_class: "total_increasing" }),
    S(`${E}_energy_consumption_today`, "18.84", { unit_of_measurement: "kWh", device_class: "energy", state_class: "total_increasing" }),
    S(`${E}_lifetime_energy_production`, "54.980394", { unit_of_measurement: "MWh", device_class: "energy", state_class: "total_increasing" }),
    S(`${E}_lifetime_energy_consumption`, "78.841422", { unit_of_measurement: "MWh", device_class: "energy", state_class: "total_increasing" }),

    power("sensor.vueenergymonitor_power_minute_average", "VueEnergyMonitor", "1220.07"),
    power("sensor.balance_power_minute_average", "Balance", "384.99"),
    power("sensor.ac1_power_minute_average", "Heat Pump1", "412.0"),
    power("sensor.ac2_power_minute_average", "Heat Pump2", "0.0"),
    power("sensor.ac3_power_minute_average", "Kitchen", "30.97"),
    power("sensor.ac4_power_minute_average", "Fridge", "148.0"),
    power("sensor.living_room_power_minute_average", "Living Room", "56.0"),
    power("sensor.workshop_basement_power_minute_average", "Workshop/Basement", "112.51"),
    S("sensor.ac1_energy_today", "3.2", { unit_of_measurement: "kWh", device_class: "energy" }),

    S("vacuum.roborock_q5_pro", "cleaning", {
      friendly_name: "Robovac", fan_speed: "max_plus", battery_level: 81, cleaning_progress: 42,
      fan_speed_list: ["quiet", "balanced", "turbo", "max", "max_plus", "gentle"], supported_features: 30524,
    }),
    S("fan.living_room_ceiling_fan", "on", { friendly_name: "Living Room Ceiling Fan", percentage: 50, percentage_step: 25, supported_features: 49 }),
    S("fan.aidens_fan", "off", { friendly_name: "Guest Room Fan", percentage: 50, percentage_step: 25, preset_mode: "normal", preset_modes: ["normal", "natural", "sleep", "auto"], supported_features: 59 }),
    S("media_player.plex_plex_for_apple_tv_apple_tv", "idle", { friendly_name: "Plex (Apple TV)", supported_features: 131584 }),
    // The dining room's HomePod as Music Assistant reports it (0.195.0):
    // paused, so Home shows no song unless a test sets it playing.
    S("media_player.dining_room_2", "paused", {
      friendly_name: "Dining Room", device_class: "speaker", mass_player_type: "player", app_id: "com.apple.Music", source: "AirMusic",
      media_title: "Ripple", media_artist: "The California Honeydrops", media_album_name: "Covers from the Cave", media_content_type: "music",
      media_duration: 324, media_position: 0, media_position_updated_at: iso(inMin(-1)), volume_level: 0.01, supported_features: 8320575,
    }),
    S("media_player.living_room_tv", "on", { friendly_name: "Living Room TV", supported_features: 23997, volume_level: 0.18, is_volume_muted: false, source: "Apple TV", source_list: ["Apple TV", "HDMI 1", "HDMI 2", "Live TV", "Netflix"], app_name: "Apple TV" }),

    S("sensor.teamtracker_fsu", "PRE", {
      friendly_name: "TeamTracker - FSU", sport: "football", league: "NCAAF",
      team_abbr: "FSU", opponent_abbr: "MIA", event_name: "FSU @ MIA",
      date: iso(inMin(5 * 60)), kickoff_in: "in 5 hours",
      venue: "Hard Rock Stadium", location: "Miami Gardens, FL, USA", tv_network: "ESPN/Disney+",
      odds: "MIA -21.5", overunder: 56.5,
      team_name: "Florida St", team_long_name: "Florida State Seminoles", team_id: "52",
      team_record: "3-3", team_rank: null, team_homeaway: "away",
      team_logo: "https://a.espncdn.com/i/teamlogos/ncaa/500/52.png", team_colors: ["#782f40", "#ceb888"],
      team_score: "0", team_win_probability: null, team_winner: null, team_timeouts: null,
      opponent_name: "Miami", opponent_long_name: "Miami Hurricanes", opponent_id: "2390",
      opponent_record: "5-0", opponent_rank: 3, opponent_homeaway: "home",
      opponent_logo: "https://a.espncdn.com/i/teamlogos/ncaa/500/2390.png", opponent_colors: ["#f47423", "#035131"],
      opponent_score: "0", opponent_win_probability: null, opponent_winner: null, opponent_timeouts: null,
      quarter: 0, clock: "7:00 PM EDT", possession: null, last_play: null, down_distance_text: null,
    }),
    S("binary_sensor.front_porch_person_detected", "off", { friendly_name: "Front Porch Person detected" }),
    S("binary_sensor.1_1_1_1", "on", { friendly_name: "1.1.1.1" }),
    S("binary_sensor.kitchen_motion_sensor_motion", "off", { friendly_name: "Kitchen motion" }),
    S("camera.front_porch_high", "idle", { friendly_name: "Front Porch High" }),
    S("camera.front_porch_rtsp", "idle", { friendly_name: "Front Porch RTSP" }),
    S("input_select.oledos_route", "home", { options: ["home", "clock", "digital", "blank", "photos"] }),
    // The Fully Kiosk integration's Screen switch (0.185.0, screen_entity):
    // the add-on turns the frames' screen through it too, and follows it.
    S("switch.kitchen_frame14_screen", "on", { friendly_name: "Frame14 Screen" }),

    S(`${P}_print_status`, "running", { friendly_name: "A1 Print status" }),
    S(`${P}_print_progress`, "63", { unit_of_measurement: "%" }),
    S(`${P}_remaining_time`, "1.4", { unit_of_measurement: "h" }),
    S(`${P}_task_name`, "Benchy_0.2mm_PLA", {}),
    S(`${P}_nozzle_temperature`, "219.8", { unit_of_measurement: "°C" }),
    S(`${P}_nozzle_target_temperature`, "220", { unit_of_measurement: "°C" }),
    S(`${P}_bed_temperature`, "64.6", { unit_of_measurement: "°C" }),
    S(`${P}_bed_target_temperature`, "65", { unit_of_measurement: "°C" }),
    S(`${P}_current_layer`, "142", {}),
    S(`${P}_total_layer_count`, "226", {}),
    S(`${P}_current_stage`, "printing", {}),
    S(`${P}_end_time`, iso(inMin(84)), { device_class: "timestamp" }),
    S(`${P}_start_time`, iso(inMin(-150)), { device_class: "timestamp" }),
    S(`${P}_print_length`, "11.2", { unit_of_measurement: "m" }),
    S(`${P}_print_weight`, "33.6", { unit_of_measurement: "g" }),
    S(`${P}_active_tray`, "PLA Basic", { color: "#1f6feb", name: "PLA Basic", type: "PLA" }),
    S(`${P}_speed_profile`, "standard", {}),
    S(`${P}_gcode_filename`, "Benchy_0.2mm_PLA.gcode", {}),
    S(`binary_sensor.a1_03919c442700723_hms_errors`, "off", { device_class: "problem" }),
    S(`image.a1_03919c442700723_cover_image`, iso(inMin(-40)), { entity_picture: `/api/image_proxy/image.a1_03919c442700723_cover_image?token=x` }),
    S(`camera.a1_03919c442700723_camera`, "idle", { supported_features: 0, entity_picture: `/api/camera_proxy/camera.a1_03919c442700723_camera?token=x` }),
    S(`button.a1_03919c442700723_pause_printing`, "unknown", {}),
    S(`button.a1_03919c442700723_resume_printing`, "unknown", {}),
    S(`button.a1_03919c442700723_stop_printing`, "unknown", {}),
    S("light.a1_03919c442700723_chamber_light", "off", { friendly_name: "A1 Chamber Light", supported_color_modes: ["onoff"] }),

    // Bambuddy's H2S, mid-print.
    S(`${H}_status`, "RUNNING", { friendly_name: "H2S Status" }),
    S(`binary_sensor.${HN}_online`, "on", { device_class: "connectivity" }),
    S(`binary_sensor.${HN}_hms_errors`, "off", { device_class: "problem" }),
    S(`${H}_progress`, "42.0", { unit_of_measurement: "%" }),
    S(`${H}_remaining_time`, "73", { unit_of_measurement: "min", device_class: "duration" }),
    S(`${H}_current_print`, "EmergencyKeyRing", {}),
    S(`${H}_current_layer`, "9", {}),
    S(`${H}_total_layers`, "20", {}),
    S(`${H}_nozzle_temperature`, "428.0", { unit_of_measurement: "°F", device_class: "temperature" }),
    S(`${H}_nozzle_target_temperature`, "428.0", { unit_of_measurement: "°F", device_class: "temperature" }),
    S(`${H}_bed_temperature`, "149.2", { unit_of_measurement: "°F", device_class: "temperature" }),
    S(`${H}_bed_target_temperature`, "149.0", { unit_of_measurement: "°F", device_class: "temperature" }),
    S(`image.${HN}_cover`, iso(inMin(-40)), { entity_picture: `/api/image_proxy/image.${HN}_cover?token=x` }),
    S(`camera.${HN}_camera`, "idle", { supported_features: 0, entity_picture: `/api/camera_proxy/camera.${HN}_camera?token=x` }),
    S(`button.${HN}_pause_print`, "unknown", {}),
    S(`button.${HN}_resume_print`, "unknown", {}),
    S(`button.${HN}_stop_print`, "unknown", {}),
    S(`switch.${HN}_chamber_light`, "off", { friendly_name: "H2S Chamber Light", icon: "mdi:lightbulb" }),

    // The Supervisor's update entities: Core, OS, and the add-on's own.
    // The voice pipeline's agent (0.183.0: the chat names it).
    S("conversation.unsloth_qwen3_5_4b_gguf_q4_k_m", "unknown", { friendly_name: "Unsloth Qwen3.5 4b Gguf:q4 K M", supported_features: 1 }),
    S("update.home_assistant_core_update", "off", { friendly_name: "Home Assistant Core Update", installed_version: "2026.10.3", latest_version: "2026.10.3", title: "Home Assistant Core", device_class: "firmware" }),
    S(STUB.addonUpdate, "off", { friendly_name: "Frame14 Update", installed_version: "0.0.0", latest_version: "0.0.0", title: "Frame14", release_url: "https://github.com/thefreymaster/frame14/releases" }),

    // The Unraid server (0.151.0): a state for every enabled entity.
    ...unraidEntities().filter((u) => !u.disabled).map((u) => S(u.id, u.state, u.attrs)),

    // Roborock's sensors for the vacuum.
    S(`sensor.${V}_status`, "segment_cleaning", { device_class: "enum" }),
    S(`sensor.${V}_battery`, "81", { unit_of_measurement: "%", device_class: "battery" }),
    S(`binary_sensor.${V}_charging`, "off", { device_class: "battery_charging" }),
    S(`sensor.${V}_vacuum_error`, "none", { device_class: "enum" }),
    S(`sensor.${V}_cleaning_progress`, "42", { unit_of_measurement: "%" }),
    S(`sensor.${V}_cleaning_area`, "12.3", { unit_of_measurement: "m²" }),
    S(`sensor.${V}_cleaning_time`, "18.5", { unit_of_measurement: "min", device_class: "duration" }),
    S(`sensor.${V}_last_clean_begin`, iso(inMin(-19)), { device_class: "timestamp" }),
    S(`sensor.${V}_main_brush_time_left`, "65.17", { unit_of_measurement: "h", device_class: "duration" }),
    S(`sensor.${V}_side_brush_time_left`, "-34.83", { unit_of_measurement: "h", device_class: "duration" }),
    S(`sensor.${V}_filter_time_left`, "12.96", { unit_of_measurement: "h", device_class: "duration" }),
    S(`sensor.${V}_sensor_time_left`, "-31.86", { unit_of_measurement: "h", device_class: "duration" }),
    S(`image.${V}_first_floor`, iso(inMin(-2)), { friendly_name: "Roborock Q5 Pro First Floor", entity_picture: `/api/image_proxy/image.${V}_first_floor?token=x` }),
    // The map the vacuum is on (0.182.0): its rooms on the other are no use.
    S(`select.${V}_selected_map`, "First Floor", { friendly_name: "Roborock Q5 Pro Selected map", options: ["First Floor", "Second Floor"] }),
  ];

  const states = new Map(initialStates().map((s) => [s.entity_id, s]));

  // The registries (the lights by room): HA's areas, one device in an area,
  // and every light / switch — and camera, 0.144 — with its area, as config/*_registry/list answer.
  const initialAreas = () =>
    [
      ["living_room", "Living Room"], ["kitchen", "Kitchen"], ["dining_room", "Dining Room"], ["outside", "Outside"],
      ["basement", "Basement"], ["evans_office", "Evan's Office"], ["primary_bedroom", "Primary Bedroom"], ["aidens_room", "Aiden's Room"],
    ].map(([area_id, name]) => ({ area_id, name, picture: null, icon: null, aliases: [] }));
  const DEVICES = [
    { id: "dev_porch", area_id: "outside", name: "Porch Fixture" },
    { id: "dev_unserver", area_id: null, name: "UnServer", name_by_user: null, manufacturer: "Lime Technology", model: "Unraid 7.3.4" },
  ];
  const UNRAID_IDS = new Set(unraidEntities().map((u) => u.id));
  const ENTITY_AREAS = {
    "light.living_room": "living_room", "light.living_room_fireplace": "living_room", "light.lady_lamp": "living_room",
    "light.living_room_floor_lamp": "living_room", "switch.sonoff_1001816bdb": "living_room",
    "light.kitchen_main_lights": "kitchen", "light.kitchen_cabinet_lights": "kitchen", "light.kitchen_plug_indicator": "kitchen",
    "light.dining_room_chandelier": "dining_room",
    "light.backyard": "outside", "light.front_yard": "outside",
    "light.basement_2": "basement", "light.workshop": "basement", "light.movie_theater": "basement",
    "light.evans_office": "evans_office", "light.hue_ambiance_lamp_1": "primary_bedroom", "light.lizs_lamp": "primary_bedroom",
    "light.aidens_hatch_light": "aidens_room",
    // The cameras (0.144): the high one on the porch, outside; the RTSP one in no area.
    "camera.front_porch_high": "outside",
  };
  const initialEntityRegistry = () => [
    ...[...states.keys()].filter((id) => /^(light|switch|camera)\./.test(id) && !UNRAID_IDS.has(id)).map((entity_id) => ({
      entity_id,
      area_id: entity_id === "light.front_porch" ? null : ENTITY_AREAS[entity_id] ?? null,
      device_id: entity_id === "light.front_porch" ? "dev_porch" : null,
      disabled_by: null, hidden_by: null,
      entity_category: entity_id === "light.kitchen_plug_indicator" ? "config" : null,
      name: null, original_name: states.get(entity_id).attributes.friendly_name ?? null, platform: "stub",
    })),
    // The vacuum, with the rooms its entity settings match to areas (0.182.0):
    // options, which config/entity_registry/get answers and the list doesn't.
    {
      entity_id: `vacuum.${STUB.vacuum}`,
      unique_id: "stub_roborock",
      platform: "roborock",
      device_id: null,
      area_id: null,
      disabled_by: null,
      hidden_by: null,
      entity_category: null,
      name: "Robovac",
      original_name: null,
      options: {
        vacuum: {
          area_mapping: structuredClone(STUB.vacuumAreas),
          last_seen_segments: structuredClone(STUB.vacuumSegments),
        },
      },
    },
    ...unraidEntities().map((u) => ({
      entity_id: u.id,
      unique_id: `${UNRAID_UUID}_${u.key}`,
      platform: "unraid",
      config_entry_id: "entry_unraid",
      device_id: "dev_unserver",
      area_id: null,
      disabled_by: u.disabled ? "integration" : null,
      hidden_by: u.hidden ? "user" : null,
      entity_category: null,
      name: null,
      original_name: u.attrs?.friendly_name?.replace(/^UnServer /, "") ?? null,
    })),
  ];
  let areas = initialAreas();
  let entityRegistry = initialEntityRegistry();

  const CONDITIONS = ["cloudy", "partlycloudy", "partlycloudy", "sunny", "clear-night", "clear-night", "rainy", "cloudy"];
  function forecast() {
    const base = new Date();
    base.setMinutes(0, 0, 0);
    return Array.from({ length: 24 }, (_, i) => ({
      datetime: iso(new Date(base.getTime() + (i + 1) * 3_600_000)),
      condition: CONDITIONS[i % CONDITIONS.length],
      temperature: Math.round(74 - i * 0.8 + Math.sin(i / 3) * 2),
      templow: 58,
      humidity: 60 + (i % 10),
      precipitation_probability: [0, 5, 10, 20, 40, 15, 5, 0][i % 8],
      precipitation: 0,
      wind_speed: 9 + (i % 5),
      wind_bearing: 270,
      cloud_coverage: 70,
      uv_index: Math.max(0, 3 - i),
      apparent_temperature: 72 - i * 0.8,
    }));
  }
  const DAILY_CONDITIONS = ["sunny", "partlycloudy", "cloudy", "rainy", "pouring", "partlycloudy", "sunny", "snowy-rainy", "cloudy", "sunny"];
  function dailyForecast() {
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    return Array.from({ length: 10 }, (_, i) => {
      const d = new Date(base);
      d.setDate(d.getDate() + i);
      const high = Math.round(66 - i * 1.5 + Math.sin(i) * 5);
      return {
        datetime: iso(d),
        condition: DAILY_CONDITIONS[i],
        temperature: high,
        templow: high - 12 - (i % 3) * 3,
        precipitation_probability: [0, 10, 30, 70, 90, 20, 0, 40, 10, 0][i],
        precipitation: [0, 0, 0.1, 0.4, 1.2, 0, 0, 0.2, 0, 0][i],
        wind_speed: 8 + (i % 4),
        wind_bearing: 250,
      };
    });
  }

  function calendarEvents(calId) {
    const day = (offsetDays, h, m) => {
      const d = new Date();
      d.setDate(d.getDate() + offsetDays);
      d.setHours(h, m, 0, 0);
      return d;
    };
    const allDay = (offsetDays) => day(offsetDays, 0, 0).toISOString().slice(0, 10);
    if (calId === "calendar.family") {
      return [
        { summary: "School pickup", start: { dateTime: iso(day(0, 15, 15)) }, end: { dateTime: iso(day(0, 15, 45)) } },
        { summary: "Soccer practice", start: { dateTime: iso(day(0, 17, 30)) }, end: { dateTime: iso(day(0, 19, 0)) } },
        { summary: "Dentist", start: { dateTime: iso(day(1, 9, 0)) }, end: { dateTime: iso(day(1, 10, 0)) } },
        { summary: "Trash day", start: { date: allDay(1) }, end: { date: allDay(2) } },
        { summary: "Grandma visiting", start: { date: allDay(3) }, end: { date: allDay(6) } },
        { summary: "Piano recital", start: { dateTime: iso(day(5, 16, 0)) }, end: { dateTime: iso(day(5, 17, 30)) } },
      ];
    }
    return [
      { summary: "Team standup", start: { dateTime: iso(day(0, 9, 30)) }, end: { dateTime: iso(day(0, 10, 0)) } },
      { summary: "Dinner with the Parkers", start: { dateTime: iso(day(1, 18, 30)) }, end: { dateTime: iso(day(1, 21, 0)) } },
    ];
  }

  // history/history_during_period: each climate entity's day as compressed
  // rows every ten minutes, the room drifting around its target.
  function history({ start_time, end_time, entity_ids = [] }) {
    const start = Date.parse(start_time);
    const end = end_time ? Date.parse(end_time) : Date.now();
    const out = {};
    for (const id of entity_ids) {
      const cur = states.get(id);
      if (!cur) { out[id] = []; continue; }
      const rows = [];
      const target = Number(cur.attributes.temperature) || 70;
      const mode = cur.state;
      for (let t = start, i = 0; t <= end && i < 200; t += 600e3, i++) {
        const h = (t - start) / 3600e3;
        const temp = target + 2.5 * Math.sin(h / 2.2 + id.length) + 0.8 * Math.sin(h * 1.7);
        const running = mode === "heat" ? temp < target - 0.8 : mode === "cool" ? temp > target + 0.8 : false;
        rows.push({
          s: mode,
          a: { ...cur.attributes, current_temperature: Math.round(temp * 10) / 10, hvac_action: running ? (mode === "heat" ? "heating" : "cooling") : mode === "off" ? "off" : "idle" },
          lu: t / 1000,
        });
      }
      out[id] = rows;
    }
    return out;
  }

  // recorder/statistics_during_period: climbing sums anchored to the entity's
  // reading now, so the energy routes' end-of-day differencing gives plausible
  // daily totals; 5-minute power means as a solar bell and a house curve.
  function statistics({ start_time, end_time, statistic_ids = [], period = "day" }) {
    const step = { "5minute": 300e3, hour: 3600e3, day: 86400e3, week: 7 * 86400e3, month: 30 * 86400e3 }[period] ?? 86400e3;
    const start = Date.parse(start_time);
    const end = end_time ? Date.parse(end_time) : Date.now();
    const out = {};
    for (const id of statistic_ids) {
      const rows = [];
      const isMwh = /lifetime/.test(id);
      const perDay = /production/.test(id) ? 18 : 26;
      const cur = Number(states.get(id)?.state) || (isMwh ? 50 : 1000);
      const valueAt = (t) => {
        const days = (Date.now() - t) / 86400e3;
        const wobble = Math.sin(t / 86400e3) * 0.15 * perDay;
        const kwh = days * perDay + wobble;
        return cur - (isMwh ? kwh / 1000 : kwh);
      };
      if (period === "5minute" && /current_power_(production|consumption)/.test(id)) {
        const solar = /production/.test(id);
        for (let t = start, i = 0; t < end && i < 2000; t += step, i++) {
          const d = new Date(t);
          const h = d.getHours() + d.getMinutes() / 60;
          const noise = Math.sin(t / 7e5) * Math.sin(t / 3.1e6);
          let w;
          if (solar) {
            const x = (h - 12.75) / 3.2;
            w = h < 7 || h > 18.3 ? 0 : 7600 * Math.exp(-x * x) * (1 - 0.35 * Math.max(0, noise));
          } else {
            w = 650 + 1400 * Math.exp(-(((h - 7.6) / 0.9) ** 2)) + 2100 * Math.exp(-(((h - 18.6) / 1.4) ** 2)) + 300 * (noise + 1);
          }
          rows.push({ start: t, end: t + step, mean: Math.round(w), min: Math.round(w * 0.8), max: Math.round(w * 1.2) });
        }
        out[id] = rows;
        continue;
      }
      for (let t = start, i = 0; t < end && i < 2000; t += step, i++) {
        const v = valueAt(Math.min(t + step, Date.now()));
        rows.push({ start: t, end: t + step, state: v, sum: v, change: valueAt(t + step) - valueAt(t), mean: 60 + Math.sin(i / 4) * 15, min: 50, max: 80 });
      }
      out[id] = rows;
    }
    return out;
  }

  // Service calls can be slowed, refused or swallowed (POST /_stub/service).
  let serviceDelayMs = 0;
  let failing = new Map();
  let silent = new Set();
  let plainReleaseNotes = false;
  const sockets = new Set();
  // The stand-in push service's deliveries (POST /_stub/push/:id).
  let pushes = [];
  // The stand-in National Weather Service's alerts (POST /_stub/nws).
  let nwsAlerts = [];
  // The service calls made since the last reset (0.182.0: /_stub/calls).
  let calls = [];
  // The voice pipeline run from its text (0.183.0, the chat): a made-up agent
  // that says what it heard and how far into the conversation it is, a word
  // at a time. Its conversations are kept by id until forgotten, as Home
  // Assistant's chat sessions are; a run for a forgotten one begins another.
  let assistRuns = [];
  const assistConversations = new Map();
  let assistDelayMs = 15;
  let assistFail = null;
  const ULID_CHARS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const newConversationId = () =>
    "01" + Array.from(crypto.randomBytes(24), (b) => ULID_CHARS[b % 32]).join("");
  // Listening for the wake word (0.184.0): a run from the `wake_word` stage,
  // its audio counted as it comes (binary frames, the handler's byte first),
  // until POST /_stub/assist/wake hears the word and plays the turn after it.
  let nextHandler = 1;
  // The house's voice pipeline: the Jetson, listening for "Hey Jarvis" until
  // its own word is trained.
  const STUB_PIPELINE = {
    id: "stub",
    name: "Jetson",
    stt_engine: "stt.stub",
    tts_engine: "tts.stub",
    conversation_engine: "conversation.unsloth_qwen3_5_4b_gguf_q4_k_m",
    wake_word_entity: "wake_word.openwakeword",
    wake_word_id: "hey_jarvis",
  };
  const assistSockets = new Map(); // a listening run's id -> its socket
  function assistWakeRun(ws, msg, reply) {
    const run = {
      id: msg.id,
      pipeline: msg.pipeline ?? null,
      conversation_id: msg.conversation_id ?? null,
      text: null,
      start_stage: msg.start_stage,
      end_stage: msg.end_stage,
      cancelled: false,
      input: msg.input ?? null,
      timeout: msg.timeout ?? null,
      handler: nextHandler,
      audio_bytes: 0,
      audio_ended: false,
      heard: false,
    };
    nextHandler = (nextHandler % 255) + 1;
    assistRuns.push(run);
    assistSockets.set(run.id, ws);
    reply(null);
    const event = (type, data) =>
      ws.send(JSON.stringify({ id: msg.id, type: "event", event: { type, data, timestamp: new Date().toISOString() } }));
    event("run-start", { pipeline: "stub", language: "en", conversation_id: run.conversation_id, runner_data: { stt_binary_handler_id: run.handler, timeout: run.timeout } });
    event("wake_word-start", { entity_id: "wake_word.openwakeword", metadata: null, timeout: run.input?.timeout ?? 0 });
  }
  function assistAudio(raw) {
    const run = assistRuns.findLast((r) => r.handler === raw[0] && !r.cancelled);
    if (!run) return;
    if (raw.length === 1) run.audio_ended = true;
    else run.audio_bytes += raw.length - 1;
  }
  function assistWake(text) {
    const run = assistRuns.findLast((r) => r.start_stage === "wake_word" && !r.cancelled && !r.heard);
    const ws = run && assistSockets.get(run.id);
    if (!run || ws?.readyState !== 1) return false;
    run.heard = true;
    run.text = text;
    const cid = run.conversation_id ?? newConversationId();
    const event = (type, data) =>
      ws.send(JSON.stringify({ id: run.id, type: "event", event: { type, data, timestamp: new Date().toISOString() } }));
    const speech = "Turned on the lights";
    const steps = [
      () => event("wake_word-end", { wake_word_output: { wake_word_id: "hey_jarvis", wake_word_phrase: "Hey Jarvis", timestamp: 1200 } }),
      () => event("stt-start", { engine: "stt.stub", metadata: { language: "en" } }),
      () => event("stt-vad-start", { timestamp: 1400 }),
      () => event("stt-vad-end", { timestamp: 2600 }),
      () => event("stt-end", { stt_output: { text } }),
      () => event("intent-start", { engine: "conversation.unsloth_qwen3_5_4b_gguf_q4_k_m", language: "*", intent_input: text, conversation_id: cid, device_id: null, prefer_local_intents: true }),
      () =>
        event("intent-end", {
          processed_locally: true,
          intent_output: {
            response: {
              speech: { plain: { speech, extra_data: null } },
              card: {},
              language: "en",
              response_type: "action_done",
              data: { targets: [], success: [{ name: "Kitchen", type: "area", id: "kitchen" }], failed: [] },
            },
            conversation_id: cid,
            continue_conversation: false,
          },
        }),
      () => event("tts-start", { engine: "tts.stub", language: "en_US", voice: null, tts_input: speech }),
      () => event("tts-end", { tts_output: { media_id: "media-source://tts/stub", url: "/api/tts_proxy/stub.mp3", mime_type: "audio/mpeg" } }),
      () => event("run-end", null),
    ];
    const next = () => {
      if (run.cancelled || ws.readyState !== 1) return;
      steps.shift()();
      if (steps.length > 0) setTimeout(next, assistDelayMs);
    };
    next();
    return true;
  }
  function assistRun(ws, msg, reply) {
    if (msg.start_stage === "wake_word") return assistWakeRun(ws, msg, reply);
    if (msg.start_stage !== "intent" || typeof msg.input?.text !== "string")
      return reply(null, false, { code: "stub", message: "voice not available in the stub" });
    const run = {
      id: msg.id,
      pipeline: msg.pipeline ?? null,
      conversation_id: msg.conversation_id ?? null,
      text: msg.input.text,
      start_stage: msg.start_stage,
      end_stage: msg.end_stage,
      cancelled: false,
    };
    assistRuns.push(run);
    reply(null);
    const cid = assistConversations.has(run.conversation_id) ? run.conversation_id : newConversationId();
    const turn = (assistConversations.get(cid) ?? 0) + 1;
    assistConversations.set(cid, turn);
    const event = (type, data) =>
      ws.send(JSON.stringify({ id: msg.id, type: "event", event: { type, data, timestamp: new Date().toISOString() } }));
    const steps = [
      () => event("run-start", { pipeline: "stub", language: "en", conversation_id: cid, runner_data: { stt_binary_handler_id: null, timeout: 300 } }),
      () => event("intent-start", { engine: "conversation.unsloth_qwen3_5_4b_gguf_q4_k_m", language: "*", intent_input: run.text, conversation_id: cid, device_id: null, prefer_local_intents: true }),
    ];
    if (assistFail) {
      const message = assistFail;
      steps.push(() => event("error", { code: "intent-failed", message }));
    } else {
      const speech = `You said “${run.text}”. That is message ${turn} of this conversation.`;
      steps.push(() => event("intent-progress", { chat_log_delta: { role: "assistant" } }));
      for (const piece of speech.match(/\S+\s*/g)) steps.push(() => event("intent-progress", { chat_log_delta: { content: piece } }));
      steps.push(() =>
        event("intent-end", {
          processed_locally: false,
          intent_output: {
            response: { speech: { plain: { speech, extra_data: null } }, card: {}, language: "en", response_type: "action_done", data: { targets: [], success: [], failed: [] } },
            conversation_id: cid,
            continue_conversation: false,
          },
        }),
      );
    }
    steps.push(() => event("run-end", null));
    const next = () => {
      if (run.cancelled || ws.readyState !== 1) return;
      steps.shift()();
      if (steps.length > 0) setTimeout(next, assistDelayMs);
    };
    next();
  }
  // The stand-in Finnhub (0.179.0): its quotes, the market, what it refuses,
  // and its socket's clients with what each subscribed to. Trades are stamped
  // from the quotes' moment on — noon in New York on a weekday — so a trade is
  // in the regular session and newer than its quote whenever the tests run.
  const finnhubSockets = new Set();
  let finnhubQuotes;
  let finnhubMarket;
  let finnhubRefuse;
  let finnhubClock;
  function finnhubFresh() {
    finnhubQuotes = structuredClone(FINNHUB.quotes);
    finnhubMarket = structuredClone(FINNHUB.market);
    finnhubRefuse = { rest: false, socket: false };
    finnhubClock = FINNHUB.market.t * 1000;
    for (const c of finnhubSockets) c.ws.terminate();
  }
  finnhubFresh();
  function finnhubTrade({ symbol, price, conditions = ["1"], volume = 100 }) {
    finnhubClock += 1000;
    const msg = JSON.stringify({ type: "trade", data: [{ s: symbol, p: price, t: finnhubClock, v: volume, c: conditions }] });
    let delivered = 0;
    for (const c of finnhubSockets) {
      if (!c.subs.has(symbol)) continue;
      c.ws.send(msg);
      delivered += 1;
    }
    return delivered;
  }
  // The stand-in Cloudflare Access team (0.168.0): one signing key, made at
  // start, and the tokens it signs (POST /_stub/access/token).
  const accessKey = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const accessJwk = { ...accessKey.publicKey.export({ format: "jwk" }), kid: "stub-key-1", alg: "RS256", use: "sig" };
  function accessToken(email, expiresIn = 3600) {
    const part = (v) => Buffer.from(JSON.stringify(v)).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    const body = `${part({ alg: "RS256", kid: accessJwk.kid, typ: "JWT" })}.${part({
      iss: STUB.accessIssuer,
      aud: ["stub-app"],
      email,
      type: "app",
      sub: `stub-${email}`,
      iat: now,
      nbf: now,
      exp: now + expiresIn,
    })}`;
    return `${body}.${crypto.sign("RSA-SHA256", Buffer.from(body), accessKey.privateKey).toString("base64url")}`;
  }

  function pushState(newState, oldState) {
    const msg = {
      type: "event",
      event: { event_type: "state_changed", data: { entity_id: newState.entity_id, old_state: oldState ?? null, new_state: newState } },
    };
    for (const s of sockets) if (s.subId != null) s.ws.send(JSON.stringify({ ...msg, id: s.subId }));
  }
  /** Any other subscribed event type (the registry events), to its own subscription. */
  function pushEvent(event_type, data) {
    const msg = { type: "event", event: { event_type, data, origin: "LOCAL", time_fired: iso(new Date()) } };
    for (const s of sockets) if (s.subs[event_type] != null) s.ws.send(JSON.stringify({ ...msg, id: s.subs[event_type] }));
  }
  function setState(entity_id, state, attributes) {
    const old = states.get(entity_id);
    const next = {
      ...(old ?? S(entity_id, state)),
      state: state != null ? String(state) : old?.state ?? "unknown",
      attributes: { ...(old?.attributes ?? {}), ...(attributes ?? {}) },
      last_updated: iso(new Date()),
    };
    if (old?.state !== next.state) next.last_changed = next.last_updated;
    states.set(entity_id, next);
    pushState(next, old);
    return next;
  }
  function applyService(domain, service, data = {}) {
    const ids = [].concat(data.entity_id ?? []);
    for (const id of ids) {
      const cur = states.get(id);
      if (!cur) continue;
      // Movie mode, as the house's: the living room dimmed to a quarter, the
      // kitchen and dining lights off.
      if (domain === "automation" && service === "trigger") {
        setState(id, cur.state, { last_triggered: iso(new Date()) });
        if (id === STUB.scenes.movie) {
          applyService("light", "turn_on", { entity_id: "light.living_room", brightness_pct: 25 });
          applyService("light", "turn_off", {
            entity_id: ["light.kitchen_cabinet_lights", "light.living_room_fireplace", "light.kitchen_main_lights", "light.dining_room_chandelier"],
          });
        }
        continue;
      }
      // A scene's state is when it was last turned on.
      if (domain === "scene" && service === "turn_on") {
        setState(id, iso(new Date()));
        if (id === STUB.scenes.reading) applyService("light", "turn_on", { entity_id: "light.lady_lamp", brightness_pct: 60 });
        continue;
      }
      if (domain === "script" && service === "turn_on") {
        setState(id, cur.state, { last_triggered: iso(new Date()) });
        continue;
      }
      if (service === "toggle") setState(id, cur.state === "on" ? "off" : "on");
      else if (service === "turn_on" && domain === "light") {
        const a = {};
        if (cur.state !== "on" && cur.attributes.brightness == null) a.brightness = 255;
        if (data.brightness_pct != null) a.brightness = Math.round((data.brightness_pct / 100) * 255);
        if (data.color_temp_kelvin != null) {
          const k = data.color_temp_kelvin;
          a.color_mode = "color_temp";
          a.color_temp_kelvin = k;
          a.rgb_color = k <= 2400 ? [255, 152, 54] : k <= 3000 ? [255, 171, 96] : k <= 4500 ? [255, 209, 163] : [255, 244, 237];
        }
        if (data.rgb_color != null) {
          a.color_mode = cur.attributes.supported_color_modes?.includes("rgb") ? "rgb" : "xy";
          a.rgb_color = data.rgb_color;
          a.color_temp_kelvin = null;
        }
        if (cur.state !== "on" && !a.rgb_color && !cur.attributes.rgb_color) a.rgb_color = [255, 171, 96];
        setState(id, "on", a);
      }
      else if (service === "turn_on") setState(id, "on", data.percentage != null ? { percentage: data.percentage } : {});
      else if (service === "turn_off") setState(id, "off");
      else if (service === "set_temperature") setState(id, cur.state, { temperature: data.temperature });
      else if (service === "set_hvac_mode") setState(id, data.hvac_mode, { hvac_action: data.hvac_mode === "off" ? "off" : "idle" });
      else if (service === "set_fan_mode") setState(id, cur.state, { fan_mode: data.fan_mode });
      else if (service === "set_percentage") setState(id, data.percentage > 0 ? "on" : "off", { percentage: data.percentage });
      else if (service === "select_option") setState(id, data.option);
      else if (domain === "vacuum" && service === "start") setState(id, "cleaning");
      else if (domain === "vacuum" && service === "pause") setState(id, "paused");
      else if (domain === "vacuum" && service === "return_to_base") setState(id, "returning");
      else if (domain === "vacuum" && service === "set_fan_speed") setState(id, cur.state, { fan_speed: data.fan_speed });
      else if (domain === "vacuum" && service === "clean_area") {
        setState(id, "cleaning");
        setState(`sensor.${STUB.vacuum}_status`, "segment_cleaning");
      }
      else if (domain === "button" && service === "press") {
        const h2s = `sensor.${HN}_status`;
        const a1 = `${P}_print_status`;
        const st = id.includes(HN) ? h2s : a1;
        const words = st === h2s ? { pause: "PAUSE", run: "RUNNING", stop: "FAILED" } : { pause: "pause", run: "running", stop: "failed" };
        if (/_pause_print/.test(id)) setState(st, words.pause);
        if (/_resume_print/.test(id)) setState(st, words.run);
        if (/_stop_print/.test(id)) setState(st, words.stop);
      }
    }
  }
  function reset() {
    nwsAlerts = [];
    pushes = [];
    calls = [];
    assistRuns = [];
    assistSockets.clear();
    assistConversations.clear();
    assistDelayMs = 15;
    assistFail = null;
    const before = new Map(states);
    states.clear();
    for (const s of initialStates()) states.set(s.entity_id, s);
    // Every entity whose state or attributes differ goes out as a change, so
    // the server's cache is the fresh house again.
    const seen = (s) => JSON.stringify([s?.state, s?.attributes]);
    for (const [id, s] of states) if (seen(before.get(id)) !== seen(s)) pushState(s, before.get(id));
    for (const [id, s] of before) if (!states.has(id)) pushState({ ...s, state: "unavailable", attributes: {} }, s);
    areas = initialAreas();
    entityRegistry = initialEntityRegistry();
    // The server re-reads the registries on this, so the rooms are fresh too.
    pushEvent("entity_registry_updated", { action: "update", entity_id: null, changes: {} });
    serviceDelayMs = 0;
    failing = new Map();
    silent = new Set();
    plainReleaseNotes = false;
    finnhubFresh();
  }

  function readBody(req) {
    return new Promise((resolve) => {
      let b = "";
      req.on("data", (c) => (b += c));
      req.on("end", () => {
        try { resolve(b ? JSON.parse(b) : {}); } catch { resolve({}); }
      });
    });
  }
  function json(res, code, body) {
    res.writeHead(code, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${host}:${port}`);
    const p = decodeURIComponent(url.pathname);
    let m;
    if (req.method === "POST" && p === "/_stub/registry") {
      const body = await readBody(req);
      const e = entityRegistry.find((x) => x.entity_id === body.entity_id);
      if (!e) return json(res, 404, { error: "no such entity" });
      const changes = {};
      if ("area_id" in body) changes.area_id = e.area_id = body.area_id ?? null;
      if ("options" in body) changes.options = e.options = body.options ?? {};
      pushEvent("entity_registry_updated", { action: "update", entity_id: e.entity_id, changes });
      return json(res, 200, { ok: true, entity_id: e.entity_id, area_id: e.area_id });
    }
    if (req.method === "POST" && p === "/_stub/service") {
      const body = await readBody(req);
      if (body.delay_ms != null) serviceDelayMs = Number(body.delay_ms) || 0;
      if (body.fail != null) failing = new Map(Object.entries(body.fail));
      if (body.silent != null) silent = new Set(body.silent);
      if (body.plain_release_notes != null) plainReleaseNotes = Boolean(body.plain_release_notes);
      return json(res, 200, { delay_ms: serviceDelayMs, fail: Object.fromEntries(failing), silent: [...silent], plain_release_notes: plainReleaseNotes });
    }
    if (req.method === "POST" && p === "/_stub/state") {
      const { entity_id, state, attributes } = await readBody(req);
      if (typeof entity_id !== "string") return json(res, 400, { error: "entity_id" });
      return json(res, 200, setState(entity_id, state, attributes));
    }
    if (req.method === "POST" && p === "/_stub/event") {
      const { event_type, data } = await readBody(req);
      if (typeof event_type !== "string") return json(res, 400, { error: "event_type" });
      pushEvent(event_type, data ?? {});
      return json(res, 200, { ok: true });
    }
    if (req.method === "POST" && (m = p.match(/^\/_stub\/push\/([^/]+)$/))) {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      pushes.push({ id: m[1], headers: req.headers, body: Buffer.concat(chunks).toString("base64") });
      res.writeHead(201);
      return res.end();
    }
    if (req.method === "GET" && p === "/_stub/pushes") return json(res, 200, pushes);
    if (req.method === "GET" && p === "/_stub/calls") return json(res, 200, calls);
    if (req.method === "GET" && p === "/_stub/assist") return json(res, 200, assistRuns);
    if (req.method === "POST" && p === "/_stub/assist/wake") {
      const { text } = await readBody(req);
      return assistWake(typeof text === "string" ? text : "turn on the kitchen lights")
        ? json(res, 200, { ok: true })
        : json(res, 404, { error: "nobody is listening for the wake word" });
    }
    if (req.method === "POST" && p === "/_stub/assist") {
      const body = await readBody(req);
      if (typeof body.delay_ms === "number") assistDelayMs = body.delay_ms;
      if ("fail" in body) assistFail = typeof body.fail === "string" ? body.fail : null;
      if (body.forget === true) assistConversations.clear();
      return json(res, 200, { delay_ms: assistDelayMs, fail: assistFail });
    }
    if (req.method === "GET" && p === "/_stub/access/certs") return json(res, 200, { keys: [accessJwk] });
    if (req.method === "POST" && p === "/_stub/access/token") {
      const { email, expires_in } = await readBody(req);
      if (typeof email !== "string") return json(res, 400, { error: "email" });
      return json(res, 200, { token: accessToken(email, expires_in ?? 3600) });
    }
    if (req.method === "POST" && p === "/_stub/finnhub/trade") {
      const body = await readBody(req);
      if (typeof body.symbol !== "string" || typeof body.price !== "number") return json(res, 400, { error: "symbol, price" });
      return json(res, 200, { delivered: finnhubTrade(body) });
    }
    if (req.method === "POST" && p === "/_stub/finnhub/quote") {
      const { symbol, ...quote } = await readBody(req);
      if (typeof symbol !== "string") return json(res, 400, { error: "symbol" });
      finnhubClock += 1000;
      finnhubQuotes[symbol] = { ...(finnhubQuotes[symbol] ?? FINNHUB.unknown), ...quote, t: Math.ceil(finnhubClock / 1000) };
      finnhubClock = finnhubQuotes[symbol].t * 1000;
      return json(res, 200, finnhubQuotes[symbol]);
    }
    if (req.method === "POST" && p === "/_stub/finnhub/session") {
      const body = await readBody(req);
      finnhubMarket = { ...finnhubMarket, ...body };
      return json(res, 200, finnhubMarket);
    }
    if (req.method === "POST" && p === "/_stub/finnhub/refuse") {
      const body = await readBody(req);
      finnhubRefuse = { rest: body.rest === true, socket: body.socket === true };
      if (finnhubRefuse.socket) for (const c of finnhubSockets) c.ws.terminate();
      return json(res, 200, finnhubRefuse);
    }
    if (p.startsWith("/_stub/finnhub/api/v1/")) {
      if (finnhubRefuse.rest || req.headers["x-finnhub-token"] !== STUB.stocks.key) return json(res, 401, FINNHUB.refusal);
      if (p === "/_stub/finnhub/api/v1/quote") {
        return json(res, 200, finnhubQuotes[url.searchParams.get("symbol") ?? ""] ?? FINNHUB.unknown);
      }
      if (p === "/_stub/finnhub/api/v1/stock/market-status") return json(res, 200, finnhubMarket);
      const detail = FINNHUB.details[url.searchParams.get("symbol") ?? ""] ?? FINNHUB.noDetail;
      if (p === "/_stub/finnhub/api/v1/stock/profile2") return json(res, 200, detail.profile);
      if (p === "/_stub/finnhub/api/v1/stock/metric") return json(res, 200, detail.metric);
      if (p === "/_stub/finnhub/api/v1/stock/recommendation") return json(res, 200, detail.recommendation);
      if (p === "/_stub/finnhub/api/v1/company-news") {
        const now = Math.floor(Date.now() / 1000);
        return json(
          res,
          200,
          detail.news.map(({ agoMinutes, ...item }) => ({ ...item, datetime: now - agoMinutes * 60 })),
        );
      }
    }
    if (req.method === "GET" && p === "/api/config") {
      if (!req.headers.authorization) return json(res, 401, { message: "stub: no auth" });
      return json(res, 200, { latitude: 40.713, longitude: -74.006, location_name: "Home" });
    }
    if (req.method === "POST" && p === "/_stub/nws") {
      nwsAlerts = (await readBody(req)).alerts ?? [];
      return json(res, 200, { ok: true });
    }
    if (req.method === "GET" && p === "/_stub/nws/alerts/active") {
      if (!url.searchParams.get("point")) {
        res.writeHead(400, { "content-type": "application/problem+json" });
        return res.end(JSON.stringify({ title: "Bad Request", detail: "stub: no point" }));
      }
      res.writeHead(200, { "content-type": "application/geo+json" });
      return res.end(
        JSON.stringify({
          type: "FeatureCollection",
          features: nwsAlerts.map((properties) => ({ type: "Feature", id: properties.id, properties })),
        }),
      );
    }
    if (req.method === "POST" && p === "/_stub/reset") {
      reset();
      return json(res, 200, { ok: true });
    }
    if (p === "/api/") return json(res, 200, { message: "API running." });
    if (p === "/api/states") return json(res, 200, [...states.values()]);
    if ((m = p.match(/^\/api\/states\/(.+)$/))) {
      const s = states.get(m[1]);
      return s ? json(res, 200, s) : json(res, 404, { message: "Entity not found." });
    }
    if (p === "/api/calendars") {
      return json(res, 200, [
        { entity_id: "calendar.family", name: "Family" },
        { entity_id: "calendar.evan", name: "Evan" },
      ]);
    }
    if ((m = p.match(/^\/api\/calendars\/(.+)$/))) return json(res, 200, calendarEvents(m[1]));
    if (p === "/api/services/weather/get_forecasts") {
      const body = await readBody(req);
      const list = body.type === "daily" ? dailyForecast() : forecast();
      return json(res, 200, { changed_states: [], service_response: { [body.entity_id]: { forecast: list } } });
    }
    if ((m = p.match(/^\/api\/services\/([^/]+)\/([^/]+)$/))) {
      applyService(m[1], m[2], await readBody(req));
      return json(res, 200, []);
    }
    if (p.startsWith("/api/hls/")) {
      const f = p.replace(/^\/api\/hls\/[^/]+\//, "");
      const pl = (body) => { res.writeHead(200, { "content-type": "application/vnd.apple.mpegurl" }); res.end(body); };
      if (f === "master_playlist.m3u8") return pl('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000,CODECS="avc1.640028"\nplaylist.m3u8\n');
      if (f === "playlist.m3u8") return pl('#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-TARGETDURATION:2\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-MAP:URI="init.mp4"\n#EXTINF:2.000,\nsegment/0.m4s\n#EXTINF:2.000,\nsegment/1.m4s\n');
      res.writeHead(200, { "content-type": "video/mp4" });
      return res.end(Buffer.alloc(64));
    }
    if ((m = p.match(/^\/api\/image_proxy\/(.+)$/))) {
      if (!req.headers.authorization) return json(res, 401, { message: "stub: no auth" });
      res.writeHead(200, { "content-type": "image/svg+xml" });
      return res.end(m[1].includes("cover") ? coverSvg() : mapSvg());
    }
    if ((m = p.match(/^\/api\/camera_proxy_stream\/(.+)$/)) && states.has(m[1])) {
      if (!req.headers.authorization) return json(res, 401, { message: "stub: no auth" });
      res.writeHead(200, { "content-type": "multipart/x-mixed-replace; boundary=frame" });
      const send = () => {
        res.write(`--frame\r\nContent-Type: image/jpeg\r\nContent-Length: ${JPEG.length}\r\n\r\n`);
        res.write(JPEG);
        res.write("\r\n");
      };
      send();
      const t = setInterval(send, 200);
      req.on("close", () => clearInterval(t));
      return;
    }
    if ((m = p.match(/^\/api\/camera_proxy\/([^?]+)$/)) && states.has(m[1])) {
      if (!req.headers.authorization) return json(res, 401, { message: "stub: no auth" });
      res.writeHead(200, { "content-type": "image/jpeg" });
      return res.end(JPEG);
    }
    // HA's local media view (LocalMediaView): a clip an automation recorded, with the token.
    if ((m = p.match(/^\/media\/local\/(.+)$/))) {
      if (!req.headers.authorization) return json(res, 401, { message: "stub: no auth" });
      if (!m[1].endsWith(".gif")) return json(res, 404, { message: "stub: no such file" });
      res.writeHead(200, { "content-type": "image/gif" });
      return res.end(GIF);
    }
    // HA's Immich view (ImmichMediaView): /immich/<account>/<asset>/<size>/<mime>.
    if ((m = p.match(/^\/immich\/([^/]+)\/([^/]+)\/(thumbnail|preview|fullsize)\/image\/[^/]+$/))) {
      if (!req.headers.authorization) return json(res, 401, { message: "stub: no auth" });
      const known = m[1] === STUB.immichAccount && IMMICH_ALBUMS.some((a) => a.assets.some(([id]) => id === m[2]));
      if (!known) return json(res, 404, { message: "stub: no such photo" });
      res.writeHead(200, { "content-type": "image/jpeg" });
      return res.end(JPEG);
    }
    if (p.startsWith("/api/media_player_proxy/")) {
      if (!req.headers.authorization) return json(res, 401, { message: "stub: no auth" });
      res.writeHead(200, { "content-type": "image/svg+xml" });
      return res.end(coverSvg());
    }
    json(res, 404, { message: `stub: no handler for ${req.method} ${p}` });
  });

  // Two WebSocket servers on the one port, each by its path: ws gives a
  // `{ server, path }` server every upgrade and it refuses another path's with
  // a 400, so both are `noServer` and this hands each upgrade to its own.
  const wss = new WebSocketServer({ noServer: true });
  const finnhubWss = new WebSocketServer({ noServer: true });
  server.on("upgrade", (req, socket, head) => {
    // Once upgraded the socket is ours, and nothing else hears it fail: a
    // client that drops a handshake being refused (the add-on giving up on
    // a refused key) would end the stub with an unheard ECONNRESET.
    socket.on("error", () => {});
    const url = new URL(req.url, `http://${host}`);
    if (url.pathname === "/api/websocket") {
      return wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
    }
    if (url.pathname === "/_stub/finnhub/ws") {
      if (finnhubRefuse.socket || url.searchParams.get("token") !== STUB.stocks.key) {
        socket.end("HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        return;
      }
      return finnhubWss.handleUpgrade(req, socket, head, (ws) => finnhubWss.emit("connection", ws, req));
    }
    socket.destroy();
  });
  finnhubWss.on("connection", (ws) => {
    const client = { ws, subs: new Set() };
    finnhubSockets.add(client);
    ws.on("close", () => finnhubSockets.delete(client));
    ws.on("message", (raw) => {
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      if (msg.type === "subscribe" && typeof msg.symbol === "string") client.subs.add(msg.symbol);
      if (msg.type === "unsubscribe") client.subs.delete(msg.symbol);
    });
  });
  wss.on("connection", (ws) => {
    // subId: the state_changed subscription; subs: every event type's, by type.
    const entry = { ws, subId: null, subs: {} };
    sockets.add(entry);
    ws.on("close", () => sockets.delete(entry));
    ws.send(JSON.stringify({ type: "auth_required", ha_version: "2026.10.1" }));
    ws.on("message", (raw, isBinary) => {
      // A listening run's audio (0.184.0): the handler's byte, then PCM.
      if (isBinary) return assistAudio(raw);
      let msg;
      try { msg = JSON.parse(raw); } catch { return; }
      const reply = (result, success = true, error) =>
        ws.send(JSON.stringify({ id: msg.id, type: "result", success, result, ...(error ? { error } : {}) }));
      switch (msg.type) {
        case "auth":
          return ws.send(JSON.stringify({ type: "auth_ok", ha_version: "2026.10.1" }));
        case "get_states":
          return reply([...states.values()]);
        case "subscribe_events":
          if (!msg.event_type || msg.event_type === "state_changed") entry.subId = msg.id;
          entry.subs[msg.event_type ?? "state_changed"] = msg.id;
          return reply(null);
        case "unsubscribe_events": {
          // A text run the server let go of (the page stopped it) goes quiet.
          const run = assistRuns.findLast((r) => r.id === msg.subscription);
          if (run) run.cancelled = true;
          return reply(null);
        }
        case "call_service": {
          const data = { ...(msg.service_data ?? {}), ...(msg.target ?? {}) };
          const ids = [].concat(data.entity_id ?? []);
          const failed = ids.find((id) => failing.has(id));
          calls.push({ domain: msg.domain, service: msg.service, data });
          // vacuum.clean_area as Home Assistant validates it: every area one
          // the vacuum's entity settings match to its rooms.
          const unmapped =
            msg.domain === "vacuum" && msg.service === "clean_area"
              ? [].concat(data.cleaning_area_id ?? []).filter((area) =>
                  ids.every((id) => !entityRegistry.find((e) => e.entity_id === id)?.options?.vacuum?.area_mapping?.[area]),
                )
              : [];
          const go = () => {
            if (failed) return reply(null, false, { code: "stub", message: failing.get(failed) });
            if (unmapped.length > 0)
              return reply(null, false, { code: "service_validation_error", message: `Areas are not mapped to segments: ${unmapped.sort().join(", ")}` });
            if (!ids.some((id) => silent.has(id))) applyService(msg.domain, msg.service, data);
            reply({ context: { id: "stub" } });
          };
          if (serviceDelayMs > 0) setTimeout(go, serviceDelayMs);
          else go();
          return;
        }
        case "supervisor/api":
          log("[stub] supervisor/api", msg.method, msg.endpoint);
          return reply({});
        case "update/release_notes": {
          // The add-on's whole CHANGELOG.md, as the Supervisor hands it over:
          // a section for the store's version and one for the installed.
          const s = states.get(msg.entity_id);
          const a = s?.attributes ?? {};
          // 2026.12 answers { release_notes, messages }; up to 2026.11 the text.
          const notes = (text) => reply(plainReleaseNotes ? text : { release_notes: text, messages: [] });
          return notes(
            s
              ? [
                  "# Changelog",
                  "",
                  `## ${a.latest_version}`,
                  "",
                  `- Added: a stub's new thing, for ${a.latest_version}.`,
                  "- Fixed: a stub's old thing.",
                  "",
                  `## ${a.installed_version}`,
                  "",
                  "- Changed: what the installed version changed.",
                  "",
                ].join("\n")
              : null,
          );
        }
        case "config/area_registry/list":
          return reply(areas);
        case "config/device_registry/list":
          return reply(DEVICES);
        // The list leaves out what an entry's settings keep, as Home
        // Assistant's does; /get has it all.
        case "config/entity_registry/list":
          return reply(entityRegistry.map(({ options: _options, ...e }) => e));
        case "config/entity_registry/get": {
          const e = entityRegistry.find((x) => x.entity_id === msg.entity_id);
          return e
            ? reply({ options: {}, ...structuredClone(e) })
            : reply(null, false, { code: "not_found", message: "Entity not found" });
        }
        case "recorder/statistics_during_period":
          return reply(statistics(msg));
        case "history/history_during_period":
          return reply(history(msg));
        case "assist_pipeline/pipeline/list":
          return reply({ pipelines: [STUB_PIPELINE], preferred_pipeline: "stub" });
        case "assist_pipeline/pipeline/get":
          return reply(STUB_PIPELINE);
        case "wake_word/info":
          // openWakeWord's own words, as the house's has them.
          return reply({
            wake_words: [
              { id: "okay_nabu", name: "Okay Nabu", phrase: "Okay Nabu" },
              { id: "hey_jarvis", name: "Hey Jarvis", phrase: "Hey Jarvis" },
            ],
          });
        case "camera/stream":
          return reply({ url: "/api/hls/stubtoken0123456789/master_playlist.m3u8" });
        case "media_source/browse_media": {
          const item = browseImmich(msg.media_content_id);
          return item ? reply(item) : reply(null, false, { code: "browse_media_failed", message: "Unknown media item" });
        }
        case "assist_pipeline/run":
          return assistRun(ws, msg, reply);
        default:
          return reply(null);
      }
    });
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const actualPort = server.address().port;
      const url = `http://${host}:${actualPort}`;
      log(`stub HA on ${url}`);
      resolve({
        url,
        port: actualPort,
        states,
        getState: (id) => states.get(id),
        setState,
        pushEvent,
        applyService,
        reset,
        /** The service calls made since the last reset (0.182.0). */
        calls: () => calls,
        /** A trade to Finnhub's subscribed sockets; how many got it. */
        finnhubTrade,
        /** Steer service calls: `{ delay_ms, fail: { id: why }, silent: [ids], plain_release_notes }`. */
        setServiceBehaviour({ delay_ms = 0, fail = {}, silent: quiet = [], plain_release_notes = false } = {}) {
          serviceDelayMs = delay_ms;
          plainReleaseNotes = plain_release_notes;
          failing = new Map(Object.entries(fail));
          silent = new Set(quiet);
        },
        close: () =>
          new Promise((done) => {
            for (const s of sockets) s.ws.terminate();
            for (const c of finnhubSockets) c.ws.terminate();
            wss.close();
            finnhubWss.close();
            server.closeAllConnections?.();
            server.close(() => done());
          }),
      });
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createStub({ port: Number(process.env.STUB_PORT ?? 8310), log: console.log }).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
