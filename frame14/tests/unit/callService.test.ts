import { beforeEach, describe, expect, it, vi } from "vitest";

// The socket, without a server: what was emitted, and the ack callback of the
// timed emit (entity:call) to answer as the server would.
const fake = vi.hoisted(() => ({
  emit: vi.fn(),
  timedEmit: vi.fn(),
}));

// The check a socket gets as the page comes back (lib/socketWake): out or
// not, with what waits on it.
const checking = vi.hoisted(() => ({ out: false, waiting: [] as Array<() => void> }));

vi.mock("../../src/lib/socketWake", () => ({
  whenSocketChecked: (send: () => void) => {
    if (checking.out) checking.waiting.push(send);
    else send();
  },
}));

vi.mock("../../src/lib/socket", () => ({
  socket: {
    emit: fake.emit,
    timeout: () => ({ emit: fake.timedEmit }),
    on: vi.fn(),
    off: vi.fn(),
    connected: true,
  },
}));

import {
  callClimateService,
  callFanService,
  callLightService,
  callService,
  callVacuumService,
  pressButton,
  runScene,
} from "../../src/lib/callService";

type Ack = (err: Error | null, result?: unknown) => void;
const lastAck = (): Ack => fake.timedEmit.mock.calls.at(-1)?.[2] as Ack;

beforeEach(() => {
  fake.emit.mockReset();
  fake.timedEmit.mockReset();
  checking.out = false;
  checking.waiting.length = 0;
});

describe("callService", () => {
  it("sends the service for a light and resolves with the server's ack", async () => {
    const result = callService("light.living_room", "turn_off");
    expect(fake.timedEmit).toHaveBeenCalledWith(
      "entity:call",
      { domain: "light", service: "turn_off", entity_id: "light.living_room" },
      expect.any(Function),
    );
    lastAck()(null, { ok: true });
    await expect(result).resolves.toEqual({ ok: true });
  });

  it("toggles by default, and takes switches and fans", async () => {
    void callService("switch.plug");
    expect(fake.timedEmit.mock.calls[0][1]).toMatchObject({ domain: "switch", service: "toggle" });
    void callService("fan.ceiling", "turn_on");
    expect(fake.timedEmit.mock.calls[1][1]).toMatchObject({ domain: "fan", service: "turn_on" });
  });

  it("passes Home Assistant's refusal on", async () => {
    const result = callService("light.x", "turn_on");
    lastAck()(null, { ok: false, error: "The bulb isn't answering" });
    await expect(result).resolves.toEqual({ ok: false, error: "The bulb isn't answering" });
  });

  it("says so when the server never answers", async () => {
    const result = callService("light.x", "turn_on");
    lastAck()(new Error("operation has timed out"));
    await expect(result).resolves.toEqual({ ok: false, error: "No answer from the server" });
  });

  it("takes an ack without a result as ok (an older server)", async () => {
    const result = callService("light.x", "turn_on");
    lastAck()(null, undefined);
    await expect(result).resolves.toEqual({ ok: true });
  });

  it("refuses any other domain without asking the server", async () => {
    await expect(callService("climate.x", "turn_off")).resolves.toEqual({
      ok: false,
      error: "Not a light, switch or fan",
    });
    expect(fake.timedEmit).not.toHaveBeenCalled();
  });
});

describe("the other calls", () => {
  it("climate: a refusal is passed on (0.193.0)", async () => {
    const result = callClimateService("climate.x", "set_hvac_mode", { hvac_mode: "off" });
    lastAck()(null, { ok: false, error: "Not now" });
    await expect(result).resolves.toEqual({ ok: false, error: "Not now" });
  });

  it("climate: mode, temperature, fan mode", () => {
    callClimateService("climate.x", "set_hvac_mode", { hvac_mode: "heat" });
    callClimateService("climate.x", "set_temperature", { temperature: 70 });
    callClimateService("climate.x", "set_fan_mode", { fan_mode: "auto" });
    expect(fake.timedEmit.mock.calls.map((c) => c[1])).toEqual([
      { domain: "climate", service: "set_hvac_mode", entity_id: "climate.x", hvac_mode: "heat" },
      { domain: "climate", service: "set_temperature", entity_id: "climate.x", temperature: 70 },
      { domain: "climate", service: "set_fan_mode", entity_id: "climate.x", fan_mode: "auto" },
    ]);
  });

  it("light.turn_on with a brightness and a colour, answered by the ack (0.139)", async () => {
    const result = callLightService("light.x", { brightness_pct: 50, rgb_color: [1, 2, 3] });
    expect(fake.timedEmit).toHaveBeenCalledWith(
      "entity:call",
      { domain: "light", service: "turn_on", entity_id: "light.x", brightness_pct: 50, rgb_color: [1, 2, 3] },
      expect.any(Function),
    );
    lastAck()(null, { ok: false, error: "Too bright" });
    await expect(result).resolves.toEqual({ ok: false, error: "Too bright" });
  });

  it("fan: a percentage only when given", () => {
    callFanService("fan.x", "turn_off");
    callFanService("fan.x", "set_percentage", { percentage: 75 });
    expect(fake.emit.mock.calls.map((c) => c[1])).toEqual([
      { domain: "fan", service: "turn_off", entity_id: "fan.x" },
      { domain: "fan", service: "set_percentage", entity_id: "fan.x", percentage: 75 },
    ]);
  });

  it("vacuum and button presses", () => {
    callVacuumService("vacuum.x", "set_fan_speed", { fan_speed: "max_plus" });
    pressButton("button.x");
    expect(fake.emit.mock.calls.map((c) => c[1])).toEqual([
      { domain: "vacuum", service: "set_fan_speed", entity_id: "vacuum.x", fan_speed: "max_plus" },
      { domain: "button", service: "press", entity_id: "button.x" },
    ]);
  });
});

describe("a call as the page comes back from the background (0.185.1)", () => {
  it("isn't written into a socket still being asked whether it is there", async () => {
    checking.out = true;
    const result = callService("light.kitchen", "turn_on");
    callClimateService("climate.x", "set_temperature", { temperature: 70 });
    pressButton("button.x");
    expect(fake.timedEmit).not.toHaveBeenCalled();
    expect(fake.emit).not.toHaveBeenCalled();

    // The answer is in (or a fresh connection asked for): they go, in order.
    checking.out = false;
    checking.waiting.splice(0).forEach((send) => send());
    expect(fake.timedEmit.mock.calls.map((c) => c[1])).toEqual([
      { domain: "light", service: "turn_on", entity_id: "light.kitchen" },
      { domain: "climate", service: "set_temperature", entity_id: "climate.x", temperature: 70 },
    ]);
    expect(fake.emit.mock.calls.map((c) => c[1])).toEqual([
      { domain: "button", service: "press", entity_id: "button.x" },
    ]);
    (fake.timedEmit.mock.calls[0][2] as Ack)(null, { ok: true });
    await expect(result).resolves.toEqual({ ok: true });
  });
});

describe("runScene (0.165.0)", () => {
  it("triggers an automation, turns a scene or a script on, and resolves with the ack", async () => {
    const result = runScene("automation.movie_mode");
    void runScene("scene.reading");
    void runScene("script.good_night");
    expect(fake.timedEmit.mock.calls.map((c) => c[1])).toEqual([
      { domain: "automation", service: "trigger", entity_id: "automation.movie_mode" },
      { domain: "scene", service: "turn_on", entity_id: "scene.reading" },
      { domain: "script", service: "turn_on", entity_id: "script.good_night" },
    ]);
    (fake.timedEmit.mock.calls[0][2] as Ack)(null, { ok: false, error: "Not allowed" });
    await expect(result).resolves.toEqual({ ok: false, error: "Not allowed" });
  });

  it("refuses anything else without asking the server", async () => {
    await expect(runScene("light.living_room")).resolves.toEqual({
      ok: false,
      error: "Not a scene, script or automation",
    });
    expect(fake.timedEmit).not.toHaveBeenCalled();
  });
});
