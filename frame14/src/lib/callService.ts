import { socket } from "./socket";
import { whenSocketChecked } from "./socketWake";

export type ServiceName = "toggle" | "turn_on" | "turn_off";
export type HvacMode = "heat" | "cool" | "off" | "auto" | "fan_only";

/** How a call went: the server's ack (0.125), from Home Assistant's answer. */
export type CallResult = { ok: true } | { ok: false; error: string };

// How long to wait for the server's ack — it waits up to 10s on HA itself.
const CALL_TIMEOUT_MS = 12_000;

/**
 * A light, switch or fan service. Resolves with the server's ack (0.125):
 * ok once Home Assistant has run the call, or not ok with why — HA rejected
 * it, didn't answer, isn't connected, or the server never answered. It never
 * rejects, so a caller that doesn't care can ignore it.
 */
export function callService(
  entityId: string,
  service: ServiceName = "toggle",
): Promise<CallResult> {
  const domain = entityId.split(".")[0];
  if (domain !== "light" && domain !== "switch" && domain !== "fan")
    return Promise.resolve({ ok: false, error: "Not a light, switch or fan" });
  return emitCall({ domain, service, entity_id: entityId });
}

/**
 * An `entity:call` on its way: once the socket's life isn't in question
 * (lib/socketWake, 0.185.1). As the page comes back from the background the
 * socket is asked whether it is still there, and a call written into one the
 * phone had cut while the page slept was lost — a tap right after opening
 * the app did nothing. Otherwise at once.
 */
function send(
  payload: Record<string, unknown>,
  ack?: (err: Error | null, result?: CallResult) => void,
) {
  whenSocketChecked(() => {
    if (ack) socket.timeout(CALL_TIMEOUT_MS).emit("entity:call", payload, ack);
    else socket.emit("entity:call", payload);
  });
}

/** An `entity:call` with the server's ack as the answer (never rejects). */
function emitCall(payload: Record<string, unknown>): Promise<CallResult> {
  return new Promise((resolve) => {
    send(payload, (err, result) => {
      if (err) resolve({ ok: false, error: "No answer from the server" });
      else resolve(result ?? { ok: true });
    });
  });
}

/**
 * A thermostat's mode, target or fan mode. Resolves with the server's ack as
 * callService does (0.193.0: the Home card's double tap says a refusal); a
 * caller that doesn't care can ignore it.
 */
export function callClimateService(
  entityId: string,
  service: "set_hvac_mode",
  params: { hvac_mode: HvacMode },
): Promise<CallResult>;
export function callClimateService(
  entityId: string,
  service: "set_temperature",
  params: { temperature: number },
): Promise<CallResult>;
export function callClimateService(
  entityId: string,
  service: "set_fan_mode",
  params: { fan_mode: string },
): Promise<CallResult>;
export function callClimateService(
  entityId: string,
  service: "set_hvac_mode" | "set_temperature" | "set_fan_mode",
  params: { hvac_mode?: HvacMode; temperature?: number; fan_mode?: string },
): Promise<CallResult> {
  return emitCall({
    domain: "climate",
    service,
    entity_id: entityId,
    ...params,
  });
}

/**
 * light.turn_on with a brightness and/or a colour — a white temperature or an
 * RGB colour, never both (Home Assistant rejects that). Turns the light on if
 * it is off. Resolves with the server's ack as callService does (0.139: the
 * tile's swipe shows a refusal); a caller that doesn't care can ignore it.
 */
export function callLightService(
  entityId: string,
  params: {
    brightness_pct?: number;
    color_temp_kelvin?: number;
    rgb_color?: [number, number, number];
  },
): Promise<CallResult> {
  return emitCall({
    domain: "light",
    service: "turn_on",
    entity_id: entityId,
    ...params,
  });
}

/**
 * Runs one of the Lights page's scenes (0.165.0): a scene or a script is
 * turned on, an automation's actions are triggered. The server takes these
 * for the entities `scene_entities` names only. Resolves with its ack as
 * callService does, once Home Assistant has run it.
 */
export function runScene(entityId: string): Promise<CallResult> {
  const domain = entityId.split(".")[0];
  if (domain !== "scene" && domain !== "script" && domain !== "automation")
    return Promise.resolve({
      ok: false,
      error: "Not a scene, script or automation",
    });
  return emitCall({
    domain,
    service: domain === "automation" ? "trigger" : "turn_on",
    entity_id: entityId,
  });
}

export function callFanService(
  entityId: string,
  service: "turn_on" | "turn_off" | "set_percentage",
  params?: { percentage?: number },
) {
  const payload: Record<string, unknown> = {
    domain: "fan",
    service,
    entity_id: entityId,
  };
  if (params?.percentage != null) payload.percentage = params.percentage;
  send(payload);
}

/**
 * A vacuum's controls. The server takes these for the configured vacuums
 * only.
 */
export function callVacuumService(
  entityId: string,
  service: "start" | "pause" | "return_to_base" | "locate",
): void;
export function callVacuumService(
  entityId: string,
  service: "set_fan_speed",
  params: { fan_speed: string },
): void;
export function callVacuumService(
  entityId: string,
  service: string,
  params?: { fan_speed?: string },
) {
  send({
    domain: "vacuum",
    service,
    entity_id: entityId,
    ...params,
  });
}

/**
 * Sends a vacuum to clean these rooms (0.182.0): Home Assistant's
 * vacuum.clean_area with the areas matched to its segments. The server takes
 * a configured vacuum's own rooms only. Resolves with its ack as callService
 * does: HA's words when it refuses.
 */
export function cleanVacuumAreas(
  entityId: string,
  areaIds: string[],
): Promise<CallResult> {
  return emitCall({
    domain: "vacuum",
    service: "clean_area",
    entity_id: entityId,
    cleaning_area_id: areaIds,
  });
}

/**
 * Presses a button entity. The server takes the configured printer's pause,
 * resume and stop buttons only.
 */
export function pressButton(entityId: string) {
  send({
    domain: "button",
    service: "press",
    entity_id: entityId,
  });
}
