/**
 * ha-socket.js
 *
 * One persistent WebSocket to Home Assistant that:
 *   1. Seeds a local state cache from `get_states`
 *   2. Subscribes to `state_changed` events and keeps the cache fresh
 *   3. Fans out updates over Socket.IO rooms keyed by entity_id
 *   4. Runs the motion-sensor watcher that used to live in ha-motion.js
 *
 * Public API:
 *   startHaSocket(io)       — open WS, begin processing events
 *   getState(entityId)      — latest HA state object for one entity (or undefined)
 *   getAllStates()          — full Map<entity_id, haState>
 *   sendCommand(type, ...)  — one-shot WS command, resolves on its result
 *   startPipelineRun(...)   — assist_pipeline/run subscription (streams events)
 *   sendAudioChunk/endAudioStream — binary mic audio for a running pipeline
 */

import WebSocket from "ws";
import { HA_URL, HA_TOKEN, ASSIST_SPEAKER } from "./config.js";
import { ENTITIES } from "./entities.js";
import { printerEntities } from "./printer-entities.js";

// The house's helpers, options since 0.145.0 (`motion_entity`,
// `route_entity`; hard-coded to the first house's before). Each empty turns
// its feature off: no wake on motion, and with no route helper the add-on
// remembers the view itself (lastRoute, below), until it restarts. (The album
// was a helper too until 0.162.0; photos.js keeps it now.)
const MOTION_ENTITY = ENTITIES.motion ?? "";
const ROUTE_ENTITY = ENTITIES.route ?? "";
const RECONNECT_DELAY_MS = 5_000;

// Plex marquee: route the frame to /marquee while a movie is playing.
const MEDIA_ENTITY = ENTITIES.mediaPlayer;
const MEDIA_PLAY_STATES = new Set(["playing"]);
const MEDIA_STOP_STATES = new Set([
  "idle", "unavailable", "off", "standby", "unknown",
]);
// The Apple TV flaps idle -> unavailable -> idle when the Plex client drops,
// so wait before giving up on playback and going back home.
const MEDIA_STOP_GRACE_MS = 10_000;
/**
 * Content types that earn the whole panel.
 *
 * The marquee is a movie poster, and only a movie has one worth the frame: HA's
 * Plex integration reports "tvshow" for an episode, whose art is the same series
 * card every night, and live TV arrives as "video"/"channel" with a station logo
 * or nothing at all. Those keep playing without taking the display over.
 */
const MEDIA_MARQUEE_TYPES = new Set(["movie"]);

function mediaType(state) {
  const type = state?.attributes?.media_content_type;
  return typeof type === "string" ? type : null;
}

function isMarqueeMedia(state) {
  return MEDIA_MARQUEE_TYPES.has(mediaType(state));
}

// Football: route the frame to /football while a tracked team is playing.
// TeamTracker publishes one sensor per team, so this is a set, not one id.
const FOOTBALL_ENTITIES = new Set(ENTITIES.teamTracker ?? []);
const FOOTBALL_LIVE_STATE = "IN";
// Long enough to read the final score, short enough not to leave a scoreboard
// sitting still on an OLED panel for the rest of the evening.
const FOOTBALL_FINAL_HOLD_MS = 5 * 60 * 1000;

/**
 * Views that must never be persisted as the "last route".
 *
 * setLastRoute() writes ROUTE_ENTITY (or, with none, the add-on's own memory),
 * which the motion watcher reads back on wake. Persisting a transient view
 * would strand the frame there long after the reason for showing it is gone —
 * a finished game, a stopped movie, or Halloween (0.128: the page is offered
 * on Oct 30 and 31 only, and a frame woken onto it in November would be stuck
 * there). The watcher also leaves a frame alone while it is on one of these —
 * blank apart, which is what it wakes from — since 0.129.0: see onMotionOn.
 */
export const TRANSIENT_VIEWS = new Set([
  "blank",
  "marquee",
  "football",
  "halloween",
]);

const GET_STATES_ID = 1;
const SUBSCRIBE_EVENTS_ID = 2;
// The registry events (0.122, for ha-areas.js's rooms): one subscription each.
const REGISTRY_EVENT_IDS = new Map([
  [3, "area_registry_updated"],
  [4, "device_registry_updated"],
  [5, "entity_registry_updated"],
]);
// Notifications for the phones (0.160.0): an automation fires this event
// (`event: frame14_notify` with `title`, `message`, `tag`, `url`) and
// startHaSocket's `hooks.onNotify` gets its data — push.js sends it on. Only
// an administrator's token may subscribe to an event type of its own.
export const NOTIFY_EVENT = "frame14_notify";
const NOTIFY_EVENT_ID = 6;
// A clip for the moment a notification showed (0.178.0, seen.js): an
// automation fires it with `tag` and `media` once its recording is done.
export const CLIP_EVENT = "frame14_clip";
const CLIP_EVENT_ID = 7;
// A page for the frames (0.185.0): a script or automation fires this with a
// `view` — a page as its address names it, "photos" or "weather/radar" — and
// `hooks.onView` gets the page, which index.js sends the frames to as GET
// /api/change/:view does: nothing goes in configuration.yaml. Jetson moves the
// frames this way, through a script exposed to Assist (the README's "Show a
// page on Frame14").
export const VIEW_EVENT = "frame14_view";
const VIEW_EVENT_ID = 8;
// A page's name and at most one of its tabs, in letters: what navigate() is
// handed, so never a host ("//elsewhere"), a dot segment or a query.
const VIEW_NAME = /^[a-z]+(?:\/[a-z]+)?$/;

const stateCache = new Map();
const pendingResults = new Map(); // id -> { resolve, reject }
// Assist pipeline runs are subscriptions, not one-shot commands: HA ACKs with a
// single `result` and then streams `event` messages on the same id until the run
// ends. pendingResults cannot model that (it resolves and deletes on the first
// result), so streaming runs live here instead.
const pendingSubscriptions = new Map(); // id -> { onEvent, onError, onClose }

let haWs = null;
// Home Assistant has taken the token on `haWs` (0.191.0). Whatever it is sent
// before that ends the connection.
let haReady = false;
// After the fixed subscriptions' ids above (VIEW_EVENT_ID the last): a
// command given one of theirs would be answered as if it were the event.
let nextMsgId = VIEW_EVENT_ID + 1;

const ALLOWED_DOMAINS = new Set(["light", "switch", "climate", "fan", "media_player"]);
const ALLOWED_SERVICES = new Set([
  "toggle", "turn_on", "turn_off",
  "set_hvac_mode", "set_temperature", "set_fan_mode",
  "set_percentage",
  // Only for playing an assist reply on a configured speaker. The media id is
  // built server-side from HA's own TTS path, never taken from the browser.
  "play_media",
]);
const MEDIA_CONTENT_TYPES = new Set(["music", "audio/mpeg"]);
const ALLOWED_HVAC_MODES = new Set(["heat", "cool", "off", "auto", "heat_cool", "fan_only", "dry"]);
const ENTITY_ID_RE = /^[a-z_]+\.[a-z0-9_]+$/;
// Fan mode names vary per device ("auto", "Low", "wind free"), so validate shape not value.
const FAN_MODE_RE = /^[A-Za-z0-9 _-]{1,32}$/;
// How long a service call waits for Home Assistant's answer.
const SERVICE_TIMEOUT_MS = 10_000;
const VACUUM_SERVICES = new Set(["start", "pause", "return_to_base", "locate", "set_fan_speed", "clean_area"]);
// More rooms than a house has: clean_area's list is the page's one choice.
const MAX_CLEAN_AREAS = 32;

// The areas each vacuum may be sent to clean: startHaSocket's
// `hooks.vacuumAreas` (index.js hands it ha-areas.js's, the areas Home
// Assistant has matched to the vacuum's rooms); none without it.
let vacuumAreas = () => [];

/**
 * Service data for the vacuums' and the printer's controls, or null if the
 * call isn't one of them. Those domains reach further than the allow-list
 * below can tell apart (button.press would press any button in the house), so
 * they're held to the configured devices: a vacuum in ENTITIES.vacuums, and the
 * configured printer's pause / resume / stop buttons. A vacuum's clean_area
 * (0.182.0) is held to the areas Home Assistant has matched to its rooms.
 */
function deviceControlData({ domain, service, entity_id, fan_speed, cleaning_area_id }) {
  if (domain === "vacuum") {
    if (!VACUUM_SERVICES.has(service)) return null;
    if (!(ENTITIES.vacuums ?? []).includes(entity_id)) return null;
    if (service === "clean_area") {
      if (!Array.isArray(cleaning_area_id)) return null;
      if (cleaning_area_id.length === 0 || cleaning_area_id.length > MAX_CLEAN_AREAS) return null;
      const mapped = vacuumAreas(entity_id);
      if (!cleaning_area_id.every((id) => typeof id === "string" && mapped.includes(id))) return null;
      return { entity_id, cleaning_area_id: [...new Set(cleaning_area_id)] };
    }
    if (service !== "set_fan_speed") return { entity_id };
    // Suction names vary per model too ("max_plus", "Turbo").
    if (typeof fan_speed !== "string" || !FAN_MODE_RE.test(fan_speed)) return null;
    return { entity_id, fan_speed };
  }
  if (domain === "button") {
    if (service !== "press") return null;
    if (!(printerEntities()?.buttons ?? []).includes(entity_id)) return null;
    return { entity_id };
  }
  return null;
}

// What runs each kind of scene: a scene and a script are turned on, an
// automation's actions are triggered.
const SCENE_SERVICES = new Map([["scene", "turn_on"], ["script", "turn_on"], ["automation", "trigger"]]);

/**
 * Service data for one of the Lights page's scenes (0.165.0), or null if the
 * call isn't one: a scene, script or automation in ENTITIES.scenes
 * (`scene_entities`), by the one service that runs it — never an
 * automation's turn_off, a script's stop, or any the option doesn't name.
 * An automation's actions run whatever its conditions say, as Home
 * Assistant's own "Run actions" does: the tap is the decision.
 */
function sceneCallData({ domain, service, entity_id }) {
  if (SCENE_SERVICES.get(domain) !== service) return null;
  if (typeof entity_id !== "string" || !entity_id.startsWith(domain + ".")) return null;
  if (!(ENTITIES.scenes ?? []).includes(entity_id)) return null;
  return domain === "automation" ? { entity_id, skip_condition: true } : { entity_id };
}

/**
 * Whether a page may turn this switch on or off (0.151.0): the configured
 * lights and switches (`light_entities` — ha-areas.js adds only lights from
 * the rooms) and the printer's chamber light, a switch in Bambuddy. Until
 * then any switch in Home Assistant passed, the Unraid integration's array,
 * VM and container switches among them, though no page offered them.
 */
export function callableSwitch(entityId) {
  return (
    (ENTITIES.lights ?? []).includes(entityId) ||
    printerEntities()?.chamberLight === entityId
  );
}

// The lights the pages show: startHaSocket's `hooks.lights` (index.js hands
// it ha-areas.js's lightsConfig — the configured lights and the rooms' own),
// the configured ones without it.
let pageLights = () => ENTITIES.lights ?? [];

/**
 * Whether a page may call this light, fan, thermostat or media player
 * (0.156.0, held as switches have been since 0.151.0): a light the pages
 * show — the configured ones and the rooms' (the Lights page, the Home card,
 * a camera's full screen) — or the printer's chamber light, a light in
 * ha-bambulab; a configured fan (`fan_entities`) or thermostat
 * (`climate_entities`); the assist speaker (`assist_speaker`), the one media
 * player anything plays on. Until then any light, fan or thermostat in Home
 * Assistant passed, and play_media went to any media player.
 */
export function callableEntity(domain, entityId) {
  switch (domain) {
    case "light":
      return (
        pageLights().includes(entityId) ||
        printerEntities()?.chamberLight === entityId
      );
    case "switch":
      return callableSwitch(entityId);
    case "fan":
      return (ENTITIES.fans ?? []).includes(entityId);
    case "climate":
      return (ENTITIES.climate ?? []).includes(entityId);
    case "media_player":
      return ASSIST_SPEAKER !== "" && entityId === ASSIST_SPEAKER;
    default:
      return false;
  }
}

export function getState(entityId) {
  return stateCache.get(entityId);
}

// The server's own watchers of one entity (0.185.0, watchEntity): id -> fns.
const entityWatchers = new Map();

/**
 * Calls `fn(state)` with an entity's state as it changes — and once the cache
 * is primed after each connect, and at once if it already holds the entity —
 * for the server's own use: screen.js follows the screen_entity (Fully's
 * Screen switch) this way. Returns the function that stops it.
 */
export function watchEntity(entityId, fn) {
  if (!entityWatchers.has(entityId)) entityWatchers.set(entityId, new Set());
  entityWatchers.get(entityId).add(fn);
  const cached = stateCache.get(entityId);
  if (cached) fn(cached);
  return () => entityWatchers.get(entityId)?.delete(fn);
}

function tellWatchers(entityId, state) {
  for (const fn of entityWatchers.get(entityId) ?? []) {
    try {
      fn(state);
    } catch (err) {
      console.error(`[ha-socket] a watcher of ${entityId} failed:`, err.message);
    }
  }
}

/**
 * Turns a switch on or off for the server itself (0.185.0): the frames'
 * screen through the Fully Kiosk integration's Screen switch, which reaches
 * Fully's Remote Admin — that works while the page is asleep, when the
 * page's own `fully.turnScreenOn()` can't run. `false`, and nothing sent,
 * for anything but `switch.<id>` and on / off, while Home Assistant is
 * down, or while the switch isn't there or is unavailable; else
 * sendServiceCall's promise. Not a page's call: callService's allow-list is
 * for those.
 */
export function turnSwitch(entityId, state) {
  if (!/^switch\.[a-z0-9_]+$/.test(entityId ?? "")) return false;
  if (state !== "on" && state !== "off") return false;
  if (!haWs || haWs.readyState !== 1 /* WebSocket.OPEN */) return false;
  const now = stateCache.get(entityId)?.state;
  if (now === undefined || now === "unavailable") return false;
  return sendServiceCall("switch", `turn_${state}`, { entity_id: entityId });
}

// The only topics publishMqtt takes: a tablet's discovery config and its
// battery (tablet.js).
const MQTT_TOPIC = /^(?:homeassistant\/device\/frame14_[0-9a-f]{8,32}\/config|frame14\/[0-9a-f]{8,32}\/battery)$/;
const MQTT_PAYLOAD_MAX = 4096;

/**
 * Publishes over MQTT through Home Assistant's own `mqtt.publish`, for the
 * server itself (0.191.0, the wall tablet's battery). `false`, and nothing
 * sent, for another topic, a payload that isn't a string of 4 KB at most, or
 * while Home Assistant is down or hasn't let the add-on in yet — a tablet
 * reports by itself as its link comes up, which is just as the add-on starts;
 * else sendServiceCall's promise. Not a page's call, like turnSwitch: a page
 * has no way to publish.
 */
export function publishMqtt(topic, payload, { retain = false } = {}) {
  if (typeof topic !== "string" || !MQTT_TOPIC.test(topic)) return false;
  if (typeof payload !== "string" || Buffer.byteLength(payload) > MQTT_PAYLOAD_MAX) return false;
  if (!haReady || haWs?.readyState !== 1 /* WebSocket.OPEN */) return false;
  return sendServiceCall("mqtt", "publish", { topic, payload, retain: retain === true }, { quiet: true });
}

export function getAllStates() {
  return stateCache;
}

/**
 * A call_service with its answer (0.125): resolves `{ ok: true }` once Home
 * Assistant has run it, `{ ok: false, error }` when HA rejects it or hasn't
 * answered in 10s. Never rejects — a caller that doesn't wait loses nothing,
 * and the process's unhandledRejection handler exits.
 *
 * `quiet` (0.191.0): no line for a failure, for a caller that says it once
 * itself (tablet.js's reports come every few minutes).
 *
 * `slowIsRunning` (0.165.0): no answer in time counts as ok. Home Assistant
 * answers automation.trigger only once the automation's actions have
 * finished, so one with a delay in it is still running then, not refused.
 */
function sendServiceCall(domain, service, service_data, { slowIsRunning = false, quiet = false, timeoutMs = SERVICE_TIMEOUT_MS } = {}) {
  return sendCommand("call_service", { domain, service, service_data }, timeoutMs)
    .then(() => ({ ok: true }))
    .catch((e) => {
      const slow = /timed out/.test(e.message);
      if (slow && slowIsRunning) return { ok: true };
      if (!quiet) console.warn(`[ha-socket] ${domain}.${service} failed:`, e.message);
      // sendCommand's timeout names the message id; the user needs the gist.
      const error = slow ? "Home Assistant didn't answer within 10s" : e.message;
      return { ok: false, error };
    });
}

/**
 * Validates and sends a service call. `false` when the socket is down or the
 * call isn't one the server passes on; otherwise sendServiceCall's promise
 * (truthy — `if (!ok)` keeps working — and awaited by index.js's entity:call
 * for its ack, since 0.125).
 */
export function callService({ domain, service, entity_id, hvac_mode, temperature, fan_mode, fan_speed, cleaning_area_id, percentage, brightness_pct, color_temp_kelvin, rgb_color, media_content_id, media_content_type }, { timeoutMs } = {}) {
  if (!haWs || haWs.readyState !== 1 /* WebSocket.OPEN */) return false;

  if (SCENE_SERVICES.has(domain)) {
    const service_data = sceneCallData({ domain, service, entity_id });
    if (!service_data) return false;
    return sendServiceCall(domain, service, service_data, { slowIsRunning: domain === "automation", timeoutMs });
  }

  if (domain === "vacuum" || domain === "button") {
    const service_data = deviceControlData({ domain, service, entity_id, fan_speed, cleaning_area_id });
    if (!service_data) return false;
    return sendServiceCall(domain, service, service_data);
  }

  // A media player takes play_media alone — the assist reply on the speaker,
  // checked below. The domain is on the allow-list for that, and its
  // turn_on / turn_off / toggle would otherwise pass for every TV in the
  // house (the Media page's controls, held to the configured players, went
  // with the page in 0.145.0).
  if (domain === "media_player" && service !== "play_media") return false;

  if (!ALLOWED_DOMAINS.has(domain)) return false;
  if (!ALLOWED_SERVICES.has(service)) return false;
  if (typeof entity_id !== "string" || !ENTITY_ID_RE.test(entity_id)) return false;
  if (!entity_id.startsWith(domain + ".")) return false;
  if (!callableEntity(domain, entity_id)) return false;

  const service_data = { entity_id };

  if (service === "set_hvac_mode") {
    if (typeof hvac_mode !== "string" || !ALLOWED_HVAC_MODES.has(hvac_mode)) return false;
    service_data.hvac_mode = hvac_mode;
  }

  if (service === "set_temperature") {
    const temp = Number(temperature);
    if (!Number.isFinite(temp) || temp < 40 || temp > 95) return false;
    service_data.temperature = temp;
  }

  if (service === "set_fan_mode") {
    if (typeof fan_mode !== "string" || !FAN_MODE_RE.test(fan_mode)) return false;
    service_data.fan_mode = fan_mode;
  }

  if (service === "set_percentage") {
    const pct = Number(percentage);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return false;
    service_data.percentage = Math.round(pct);
  }

  if (service === "play_media") {
    if (domain !== "media_player") return false;
    if (typeof media_content_id !== "string") return false;
    // Must be a TTS path on our own HA — never an arbitrary URL. Without this
    // the speaker option would be an open redirect for anything that can reach
    // the socket.
    if (!media_content_id.startsWith(`${HA_URL}/api/tts_proxy/`)) return false;
    if (!MEDIA_CONTENT_TYPES.has(media_content_type)) return false;
    service_data.media_content_id = media_content_id;
    service_data.media_content_type = media_content_type;
  }

  // light.turn_on accepts an optional brightness and one colour: a white
  // temperature or an RGB colour (HA rejects both at once).
  if (domain === "light" && service === "turn_on") {
    if (brightness_pct != null) {
      const pct = Number(brightness_pct);
      if (!Number.isFinite(pct) || pct < 1 || pct > 100) return false;
      service_data.brightness_pct = Math.round(pct);
    }
    if (color_temp_kelvin != null && rgb_color != null) return false;
    if (color_temp_kelvin != null) {
      const k = Number(color_temp_kelvin);
      if (!Number.isFinite(k) || k < 1000 || k > 12000) return false;
      service_data.color_temp_kelvin = Math.round(k);
    }
    if (rgb_color != null) {
      if (
        !Array.isArray(rgb_color) ||
        rgb_color.length !== 3 ||
        !rgb_color.every((c) => Number.isInteger(c) && c >= 0 && c <= 255)
      ) return false;
      service_data.rgb_color = rgb_color;
    }
  }

  // fan.turn_on accepts optional percentage
  if (domain === "fan" && service === "turn_on" && percentage != null) {
    const pct = Number(percentage);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) return false;
    service_data.percentage = Math.round(pct);
  }

  return sendServiceCall(domain, service, service_data);
}

/**
 * Installs the add-on's own update through Home Assistant: `update.install`
 * on its update entity, which Core answers by having the Supervisor pull the
 * new image and restart the add-on — this server with it, so no result ever
 * comes back. For routes/software.js alone: the id is the entity it found by
 * the add-on's name, never a client's (the socket's entity:call can't reach
 * the update domain).
 */
export function installUpdate(entityId) {
  if (!haWs || haWs.readyState !== 1 /* WebSocket.OPEN */) return false;
  if (typeof entityId !== "string" || !entityId.startsWith("update.")) return false;
  console.log("[ha-socket] update.install", entityId);
  haWs.send(
    JSON.stringify({
      id: nextMsgId++,
      type: "call_service",
      domain: "update",
      service: "install",
      service_data: { entity_id: entityId },
    }),
  );
  return true;
}

/**
 * Has the Supervisor reload the add-on store — every repository fetched
 * again, what Home Assistant's "Check for updates" does — through Core's
 * `supervisor/api` passthrough, an admin's command (the long-lived token's
 * user must be one; Core rejects it otherwise, and this rejects with its
 * words). Resolves once the reload is done: a fetch per repository, so it
 * can take a while.
 */
export function reloadAddonStore() {
  return sendCommand(
    "supervisor/api",
    { endpoint: "/store/reload", method: "post", timeout: 60 },
    65_000,
  );
}

/**
 * Asks Home Assistant to refresh one entity's state now
 * (homeassistant.update_entity): the add-on's update entity after a store
 * reload, so its latest_version is the store's without the integration's
 * own wait. For the server's own ids (routes/software.js).
 */
export function refreshEntity(entityId) {
  if (!haWs || haWs.readyState !== 1 /* WebSocket.OPEN */) return false;
  if (typeof entityId !== "string" || !ENTITY_ID_RE.test(entityId)) return false;
  haWs.send(
    JSON.stringify({
      id: nextMsgId++,
      type: "call_service",
      domain: "homeassistant",
      service: "update_entity",
      service_data: { entity_id: entityId },
    }),
  );
  return true;
}

/**
 * The add-on's release notes as Home Assistant has them (`update/release_notes`,
 * the update dialog's command): for a Supervisor add-on its whole CHANGELOG.md
 * as one string, or null. Home Assistant answered with that string itself up to
 * 2026.11; from 2026.12.0 it answers `{ release_notes, messages }`, so this
 * resolves to the text whichever way it comes (an object whose `release_notes`
 * isn't a string is null). For the server's own id (routes/software.js, which
 * picks the latest version's section out).
 */
export function fetchReleaseNotes(entityId) {
  if (typeof entityId !== "string" || !entityId.startsWith("update.")) {
    return Promise.reject(new Error("not an update entity"));
  }
  return sendCommand("update/release_notes", { entity_id: entityId }, 10_000).then(
    (answer) => {
      if (typeof answer === "string") return answer;
      return typeof answer?.release_notes === "string" ? answer.release_notes : null;
    },
  );
}

export function sendCommand(type, payload, timeoutMs = 15_000) {
  return new Promise((resolve, reject) => {
    if (!haWs || haWs.readyState !== 1) {
      reject(new Error("HA WebSocket not connected"));
      return;
    }
    const id = nextMsgId++;
    const timer = setTimeout(() => {
      pendingResults.delete(id);
      reject(new Error(`HA WebSocket command timed out (id=${id}, type=${type})`));
    }, timeoutMs);
    pendingResults.set(id, {
      resolve: (r) => { clearTimeout(timer); resolve(r); },
      reject: (e) => { clearTimeout(timer); reject(e); },
    });
    haWs.send(JSON.stringify({ id, type, ...payload }));
  });
}

export function isHaConnected() {
  return !!haWs && haWs.readyState === 1;
}

/**
 * Start an `assist_pipeline/run` subscription.
 *
 * Returns the HA message id, which doubles as the run id: binary audio frames
 * are addressed by the handler id from the `run-start` event, but cancellation
 * and bookkeeping use this.
 *
 * `onEvent` receives the raw `{ type, data, timestamp }` pipeline event.
 * `onError` fires if HA rejects the run outright; `onClose` if the socket drops
 * mid-run. Exactly one of the three terminal paths runs: caller must treat
 * `run-end` (via onEvent), onError and onClose as mutually exclusive.
 */
export function startPipelineRun({
  pipelineId = "",
  conversationId = null,
  timeoutSec = 120,
  // A spoken turn by default: the microphone's audio in, the voice out. The
  // chat (0.183.0) runs the same pipeline from its text: `intent` to
  // `intent`, `input: { text }` — the pipeline's own agent, with its
  // prefer_local_intents, and nothing to hear or say.
  startStage = "stt",
  endStage = "tts",
  input = { sample_rate: 16_000 },
  onEvent,
  onError,
  onClose,
}) {
  if (!haWs || haWs.readyState !== 1) {
    throw new Error("HA WebSocket not connected");
  }

  const id = nextMsgId++;
  const msg = {
    id,
    type: "assist_pipeline/run",
    start_stage: startStage,
    end_stage: endStage,
    timeout: timeoutSec,
    input,
  };
  // Omitting `pipeline` makes HA use the preferred pipeline, which is what we
  // want when the addon option is left blank.
  if (pipelineId) msg.pipeline = pipelineId;
  if (conversationId) msg.conversation_id = conversationId;

  pendingSubscriptions.set(id, { onEvent, onError, onClose });
  haWs.send(JSON.stringify(msg));
  return id;
}

/**
 * Send one chunk of microphone audio.
 *
 * Wire format is a binary frame whose first byte is the handler id from
 * `run-start`, followed by raw 16 kHz mono signed-16-bit-LE PCM.
 */
export function sendAudioChunk(handlerId, pcm) {
  if (!haWs || haWs.readyState !== 1) return false;
  if (!Number.isInteger(handlerId) || handlerId < 1 || handlerId > 255) return false;

  // Socket.IO hands binary over as a Buffer, but be tolerant of ArrayBuffer and
  // typed arrays so callers don't have to care.
  const src = Buffer.isBuffer(pcm)
    ? pcm
    : ArrayBuffer.isView(pcm)
      ? Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength)
      : Buffer.from(pcm);
  if (src.length === 0) return false;

  const frame = Buffer.allocUnsafe(src.length + 1);
  frame[0] = handlerId;
  src.copy(frame, 1);
  haWs.send(frame, { binary: true });
  return true;
}

/**
 * Signal end-of-speech: a frame carrying the handler id and nothing else.
 * HA's consumer loop stops on the resulting empty payload.
 */
export function endAudioStream(handlerId) {
  if (!haWs || haWs.readyState !== 1) return false;
  if (!Number.isInteger(handlerId) || handlerId < 1 || handlerId > 255) return false;
  haWs.send(Buffer.from([handlerId]), { binary: true });
  return true;
}

/** Cancel a run and forget it. Safe to call twice, or after the run ended. */
export function cancelPipelineRun(runId) {
  if (!pendingSubscriptions.delete(runId)) return;
  if (!haWs || haWs.readyState !== 1) return;
  haWs.send(
    JSON.stringify({
      id: nextMsgId++,
      type: "unsubscribe_events",
      subscription: runId,
    }),
  );
}

/** Drop a finished run without sending an unsubscribe. */
export function forgetPipelineRun(runId) {
  pendingSubscriptions.delete(runId);
}

// The last view when there is no route helper: kept here, so it is lost with a
// restart of the add-on, which the helper outlives.
let lastRoute = "home";

async function getLastRoute() {
  if (!ROUTE_ENTITY) return lastRoute;
  try {
    const res = await fetch(`${HA_URL}/api/states/${ROUTE_ENTITY}`, {
      headers: { Authorization: `Bearer ${HA_TOKEN}` },
    });
    if (!res.ok) {
      console.error(`[ha-socket] failed to get ${ROUTE_ENTITY}: ${res.status}`);
      return "home";
    }
    const data = await res.json();
    return data.state || "home";
  } catch (err) {
    console.error("[ha-socket] getLastRoute network error:", err.message);
    return "home";
  }
}

/**
 * A `frame14_view`'s page (0.185.0), or null: its `view` trimmed, in lower
 * case and without a leading slash, if that is a page's name and at most one
 * tab.
 */
export function eventView(data) {
  if (typeof data?.view !== "string") return null;
  const view = data.view.trim().toLowerCase().replace(/^\/+/, "");
  return VIEW_NAME.test(view) ? view : null;
}

export async function setLastRoute(route) {
  if (!ROUTE_ENTITY) {
    lastRoute = route;
    return;
  }
  if (!HA_TOKEN) return;
  try {
    const res = await fetch(
      `${HA_URL}/api/services/input_select/select_option`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${HA_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          entity_id: ROUTE_ENTITY,
          option: route,
        }),
      },
    );
    if (!res.ok) {
      console.error(`[ha-socket] failed to set ${ROUTE_ENTITY}: ${res.status}`);
    }
  } catch (err) {
    console.error(`[ha-socket] error setting ${ROUTE_ENTITY}:`, err.message);
  }
}

/**
 * `hooks` (0.122): `onPrimed()` once the cache is primed after a connect, and
 * `onRegistryChanged(eventType)` on an area / device / entity registry event
 * — index.js wires both to ha-areas.js, the lights by room; `onNotify(data)`
 * (0.160.0) on a `frame14_notify` event, wired to push.js, and `onClip(data)`
 * (0.178.0) on a `frame14_clip`, wired to seen.js, and `onView(view)`
 * (0.185.0) on a `frame14_view` naming a page (`eventView`), wired to
 * routes/views.js's `changeView`; `lights()` the lights a
 * page may call, and `vacuumAreas(vacuumId)` (0.182.0) the areas it may send
 * that vacuum to clean — both ha-areas.js's.
 */
export function startHaSocket(io, hooks = {}) {
  if (hooks.lights) pageLights = hooks.lights;
  if (hooks.vacuumAreas) vacuumAreas = hooks.vacuumAreas;
  if (!HA_TOKEN) {
    console.warn("[ha-socket] HA_TOKEN not set — HA socket disabled");
    return;
  }

  function broadcastView(view) {
    console.log(`[ha-socket] → change_view: ${view}`);
    io.currentView = view;
    io.emit("change_view", view);
  }

  async function onMotionOn() {
    // A frame on a view that is up for its own reason — a game, a movie's
    // poster, Halloween — stays there (0.129.0): each ends in its own way
    // (the final, the movie stopping, Nov 1). The wake-up is for a frame
    // that is blank or on an everyday page. It used to run regardless, and
    // every walk past the sensor put the frames back on the saved route,
    // which a transient view never is.
    const view = io.currentView;
    if (view !== "blank" && TRANSIENT_VIEWS.has(view)) {
      console.log(`[ha-socket] motion detected, ${view} stays up`);
      return;
    }
    const lastRoute = await getLastRoute();
    console.log(`[ha-socket] motion detected, restoring route: ${lastRoute}`);
    broadcastView(lastRoute);
  }

  let mediaStopTimer = null;

  function clearMediaStopTimer() {
    if (mediaStopTimer) {
      clearTimeout(mediaStopTimer);
      mediaStopTimer = null;
    }
  }

  function onMediaState(mediaState) {
    const state = mediaState?.state;

    // Something is on screen: it takes the panel only if it is a movie, and a
    // marquee already up gives the panel straight back if it stops being one —
    // the next episode autoplaying, or a switch over to live TV.
    if (MEDIA_PLAY_STATES.has(state) || state === "paused") {
      clearMediaStopTimer();

      if (!isMarqueeMedia(mediaState)) {
        if (io.currentView === "marquee") {
          console.log(
            `[ha-socket] ${mediaType(mediaState) ?? "unknown"} is not a movie → home`,
          );
          broadcastView("home");
        }
        return;
      }

      // Paused keeps the marquee up, but never starts it — only playback does.
      if (MEDIA_PLAY_STATES.has(state) && io.currentView !== "marquee") {
        console.log(`[ha-socket] movie playing (${state}) → marquee`);
        broadcastView("marquee");
      }
      return;
    }

    // A stopped player drops its attributes, so the content type is gone by the
    // time we get here — the grace timer below is what ends the marquee.
    if (MEDIA_STOP_STATES.has(state) && io.currentView === "marquee") {
      clearMediaStopTimer();
      mediaStopTimer = setTimeout(() => {
        mediaStopTimer = null;
        // Re-check: the frame may have been navigated away in the meantime.
        if (io.currentView !== "marquee") return;
        console.log(`[ha-socket] media stopped (${state}) → home`);
        broadcastView("home");
      }, MEDIA_STOP_GRACE_MS);
    }
  }

  let footballEndTimer = null;

  function clearFootballEndTimer() {
    if (footballEndTimer) {
      clearTimeout(footballEndTimer);
      footballEndTimer = null;
    }
  }

  /** True while any tracked team's sensor says the ball is in play. */
  function anyGameLive() {
    for (const entityId of FOOTBALL_ENTITIES) {
      if (stateCache.get(entityId)?.state === FOOTBALL_LIVE_STATE) return true;
    }
    return false;
  }

  function onFootballState() {
    if (anyGameLive()) {
      clearFootballEndTimer();
      if (io.currentView !== "football") {
        console.log("[ha-socket] game kicked off → football");
        broadcastView("football");
      }
      return;
    }

    if (io.currentView !== "football") return;

    clearFootballEndTimer();
    footballEndTimer = setTimeout(() => {
      footballEndTimer = null;
      // Re-check: the frame may have been navigated away, or another team may
      // have kicked off, in the meantime.
      if (io.currentView !== "football" || anyGameLive()) return;
      // A game that interrupted a movie has to give it back. The media watcher
      // only sends the frame home from the marquee, so if we went to "home"
      // here the movie would keep playing with nothing showing it.
      const media = MEDIA_ENTITY ? getState(MEDIA_ENTITY) : null;
      const playing = media?.state === "playing" && isMarqueeMedia(media);
      const next = playing ? "marquee" : "home";
      console.log(`[ha-socket] game over → ${next}`);
      broadcastView(next);
    }, FOOTBALL_FINAL_HOLD_MS);
  }

  // Dispatch cache updates to Socket.IO rooms + run local side effects.
  function publishState(entityId, newState, prevState) {
    if (!newState) return;
    stateCache.set(entityId, newState);
    io.to(`entity:${entityId}`).emit(entityId, newState);
    if (entityWatchers.has(entityId)) tellWatchers(entityId, newState);

    if (MOTION_ENTITY && entityId === MOTION_ENTITY && newState.state === "on") {
      onMotionOn().catch((err) =>
        console.error("[ha-socket] onMotionOn error:", err.message),
      );
      return;
    }

    if (MEDIA_ENTITY && entityId === MEDIA_ENTITY) {
      // The state alone is no longer enough: a Plex client rolling out of a
      // movie and into an episode stays "playing", and only the content type
      // says the marquee has to go. Position updates still churn past here.
      const stateChanged = prevState?.state !== newState.state;
      const typeChanged = mediaType(prevState) !== mediaType(newState);
      if (stateChanged || typeChanged) onMediaState(newState);
      return;
    }

    if (FOOTBALL_ENTITIES.has(entityId)) {
      // Attributes churn every few seconds during a game; only the phase
      // (PRE/IN/POST) can start or end the view.
      if (prevState?.state !== newState.state) onFootballState();
      return;
    }
  }

  function connect() {
    const wsUrl = HA_URL.replace(/^http/, "ws") + "/api/websocket";
    console.log(`[ha-socket] connecting to ${wsUrl}`);
    const ws = new WebSocket(wsUrl);
    haWs = ws;
    haReady = false;

    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }

      if (msg.type === "auth_required") {
        ws.send(JSON.stringify({ type: "auth", access_token: HA_TOKEN }));
        return;
      }

      if (msg.type === "auth_invalid") {
        console.error(
          `[ha-socket] ${HA_URL} refused the token — check ha_token, and that ha_url is Home Assistant's own address`,
        );
        ws.close();
        return;
      }

      if (msg.type === "auth_ok") {
        console.log("[ha-socket] authenticated, priming cache + subscribing");
        haReady = true;
        ws.send(JSON.stringify({ id: GET_STATES_ID, type: "get_states" }));
        ws.send(
          JSON.stringify({
            id: SUBSCRIBE_EVENTS_ID,
            type: "subscribe_events",
            event_type: "state_changed",
          }),
        );
        for (const [id, event_type] of REGISTRY_EVENT_IDS) {
          ws.send(JSON.stringify({ id, type: "subscribe_events", event_type }));
        }
        ws.send(
          JSON.stringify({
            id: NOTIFY_EVENT_ID,
            type: "subscribe_events",
            event_type: NOTIFY_EVENT,
          }),
        );
        ws.send(
          JSON.stringify({
            id: CLIP_EVENT_ID,
            type: "subscribe_events",
            event_type: CLIP_EVENT,
          }),
        );
        ws.send(
          JSON.stringify({
            id: VIEW_EVENT_ID,
            type: "subscribe_events",
            event_type: VIEW_EVENT,
          }),
        );
        return;
      }

      if (msg.type === "result" && msg.id === NOTIFY_EVENT_ID) {
        if (!msg.success) {
          console.warn(
            `[ha-socket] can't hear ${NOTIFY_EVENT} — notifications need an administrator's HA_TOKEN:`,
            msg.error?.message ?? msg.error,
          );
        }
        return;
      }

      if (msg.type === "event" && msg.id === NOTIFY_EVENT_ID) {
        hooks.onNotify?.(msg.event?.data ?? {});
        return;
      }

      if (msg.type === "result" && msg.id === CLIP_EVENT_ID) return;

      if (msg.type === "event" && msg.id === CLIP_EVENT_ID) {
        hooks.onClip?.(msg.event?.data ?? {});
        return;
      }

      if (msg.type === "result" && msg.id === VIEW_EVENT_ID) return;

      if (msg.type === "event" && msg.id === VIEW_EVENT_ID) {
        const view = eventView(msg.event?.data);
        if (view) hooks.onView?.(view);
        else {
          console.warn(
            `[ha-socket] ${VIEW_EVENT} with no page in its view:`,
            JSON.stringify(msg.event?.data ?? {}).slice(0, 200),
          );
        }
        return;
      }

      if (msg.type === "result" && msg.id === GET_STATES_ID) {
        if (!msg.success || !Array.isArray(msg.result)) {
          console.error("[ha-socket] get_states failed:", msg.error);
          return;
        }
        for (const entity of msg.result) {
          if (entity?.entity_id) {
            stateCache.set(entity.entity_id, entity);
            io.to(`entity:${entity.entity_id}`).emit(entity.entity_id, entity);
          }
        }
        console.log(
          `[ha-socket] cache primed with ${stateCache.size} entities`,
        );
        // Priming writes the cache directly rather than through publishState,
        // so no watcher has seen these. That matters for football: a live game
        // holds "IN" while only its attributes change, so the edge test below
        // would never fire and a restart at kickoff would miss the whole game.
        onFootballState();
        for (const id of entityWatchers.keys()) {
          const primed = stateCache.get(id);
          if (primed) tellWatchers(id, primed);
        }
        hooks.onPrimed?.();
        return;
      }

      // Pipeline subscriptions must be checked before the generic branches: the
      // `result` here is only an ACK (deleting the entry would orphan the run),
      // and the event branch below drops anything without an entity_id, which is
      // every pipeline event.
      if (msg.type === "result" && pendingSubscriptions.has(msg.id)) {
        if (!msg.success) {
          const sub = pendingSubscriptions.get(msg.id);
          pendingSubscriptions.delete(msg.id);
          sub.onError(
            new Error(msg.error?.message ?? "assist pipeline run rejected"),
          );
        }
        return;
      }

      if (msg.type === "event" && pendingSubscriptions.has(msg.id)) {
        pendingSubscriptions.get(msg.id).onEvent(msg.event);
        return;
      }

      if (msg.type === "result" && pendingResults.has(msg.id)) {
        const { resolve, reject } = pendingResults.get(msg.id);
        pendingResults.delete(msg.id);
        if (msg.success) resolve(msg.result);
        else reject(new Error(msg.error?.message ?? "HA WebSocket command failed"));
        return;
      }

      if (msg.type === "event" && REGISTRY_EVENT_IDS.has(msg.id)) {
        hooks.onRegistryChanged?.(REGISTRY_EVENT_IDS.get(msg.id));
        return;
      }

      if (msg.type === "event") {
        const data = msg.event?.data;
        if (!data?.entity_id) return;
        publishState(data.entity_id, data.new_state, data.old_state);
        return;
      }

      if (msg.type === "result" && msg.success === false) {
        console.warn(
          `[ha-socket] call failed (id=${msg.id}):`,
          msg.error?.message ?? msg.error,
        );
      }
    });

    ws.on("error", (err) => {
      console.error("[ha-socket] WebSocket error:", err.message);
    });

    ws.on("close", () => {
      if (haWs === ws) {
        haWs = null;
        haReady = false;
      }

      // A run in flight can never complete now — haWs is gone and the handler id
      // died with the connection. Fail them loudly instead of leaving the panel
      // spinning until its own timeout.
      for (const [, sub] of pendingSubscriptions) {
        try {
          sub.onClose(new Error("HA WebSocket disconnected"));
        } catch (err) {
          console.error("[ha-socket] subscription close handler threw:", err.message);
        }
      }
      pendingSubscriptions.clear();
      console.warn(
        `[ha-socket] disconnected, reconnecting in ${RECONNECT_DELAY_MS / 1000}s`,
      );
      setTimeout(connect, RECONNECT_DELAY_MS);
    });
  }

  connect();
}
