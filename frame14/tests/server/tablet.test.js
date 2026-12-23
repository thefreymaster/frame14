// tablet.js (0.191.0): what the wall tablet says of its battery, and what Home
// Assistant is told over MQTT for it, through a made-up publish on fake timers.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_TABLETS, startTablets } from "../../tablet.js";

const ID = "0123456789abcdef";
const CONFIG = `homeassistant/device/frame14_${ID}/config`;
const STATE = `frame14/${ID}/battery`;
const REPORT = { id: ID, level: 78, charging: false, plugged: true, maker: "TCL", model: "9491G", version: "0.2.0" };
const MINUTE = 60_000;

let sent; // [topic, payload parsed, retain]
let answer;
let publish;
let tablets;
let log;
let warn;

beforeEach(() => {
  vi.useFakeTimers();
  log = vi.spyOn(console, "log").mockImplementation(() => {});
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  sent = [];
  answer = { ok: true };
  publish = vi.fn((topic, payload, { retain }) => {
    sent.push([topic, JSON.parse(payload), retain]);
    return answer && Promise.resolve(answer);
  });
  tablets = startTablets({ publish, version: "0.191.0", repoUrl: "https://example.test/frame14" });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const settle = () => vi.advanceTimersByTimeAsync(0);
const topics = () => sent.map(([topic]) => topic);
/** A report, and everything it sets off at once. */
async function report(extra = {}) {
  tablets.report({ ...REPORT, ...extra });
  await settle();
}
/** Past the second state that follows a config, and forget what was sent. */
async function announced() {
  await report();
  await vi.advanceTimersByTimeAsync(3000);
  sent.length = 0;
}

describe("what Home Assistant gets", () => {
  it("is the device's config, retained, then the state, which is not", async () => {
    await report();
    const sensor = { expire_after: 900 };
    expect(sent).toEqual([
      [
        CONFIG,
        {
          device: {
            identifiers: [`frame14_${ID}`],
            name: "Frame14 tablet",
            manufacturer: "TCL",
            model: "9491G",
            sw_version: "0.2.0",
          },
          origin: { name: "Frame14", sw_version: "0.191.0", support_url: "https://example.test/frame14" },
          state_topic: STATE,
          components: {
            battery: {
              ...sensor,
              platform: "sensor",
              unique_id: `frame14_${ID}_battery`,
              default_entity_id: "sensor.frame14_tablet_battery",
              device_class: "battery",
              unit_of_measurement: "%",
              state_class: "measurement",
              value_template: "{{ value_json.level }}",
            },
            charging: {
              ...sensor,
              platform: "binary_sensor",
              unique_id: `frame14_${ID}_charging`,
              default_entity_id: "binary_sensor.frame14_tablet_charging",
              device_class: "battery_charging",
              value_template: "{{ 'ON' if value_json.charging else 'OFF' }}",
            },
            plugged: {
              ...sensor,
              platform: "binary_sensor",
              unique_id: `frame14_${ID}_plugged`,
              default_entity_id: "binary_sensor.frame14_tablet_plugged_in",
              name: "Plugged in",
              device_class: "plug",
              value_template: "{{ 'ON' if value_json.plugged else 'OFF' }}",
            },
          },
        },
        true,
      ],
      [STATE, { level: 78, charging: false, plugged: true }, false],
    ]);
    expect(log.mock.calls.map(([line]) => line)).toEqual([
      `[tablet] first battery report from ${ID}`,
      `[tablet] ${ID} announced to Home Assistant`,
    ]);
  });

  it("is sent the state again 3 seconds after a config, the first being lost", async () => {
    await report();
    await vi.advanceTimersByTimeAsync(2999);
    expect(topics()).toEqual([CONFIG, STATE]);
    await vi.advanceTimersByTimeAsync(1);
    expect(topics()).toEqual([CONFIG, STATE, STATE]);
  });

  it("gets the config once, and the state with every report, changed or not", async () => {
    await announced();
    await report();
    await report({ level: 77 });
    expect(sent.map(([topic, body]) => [topic, body.level])).toEqual([[STATE, 78], [STATE, 77]]);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(sent).toHaveLength(2);
  });

  it("gets the config again when the app's version changes", async () => {
    await announced();
    await report({ version: "0.3.0" });
    expect(topics()).toEqual([CONFIG, STATE]);
    expect(sent[0][1].device.sw_version).toBe("0.3.0");
  });

  it("leaves out the key of a text that is missing, and cleans the others", async () => {
    await report({ maker: undefined, model: "  Nx\nTab\u0007\u202E " + "x".repeat(60), version: 5 });
    const { device } = sent[0][1];
    expect(Object.keys(device)).toEqual(["identifiers", "name", "model"]);
    expect(device.model).toBe("Nx Tab " + "x".repeat(33));
    expect(Object.keys(sent[0][1].origin)).toEqual(["name", "sw_version", "support_url"]);
  });

  it("says the latest of the reports that came while one was on its way", async () => {
    let finish;
    publish.mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
    await report();
    for (const level of [60, 61, 62]) await report({ level });
    finish({ ok: true });
    await settle();
    expect(sent.map(([topic, body]) => [topic, body.level])).toEqual([[STATE, 62], [STATE, 62]]);
  });
});

describe("after Home Assistant connects again", () => {
  it("announces everything, with the state of a recent report", async () => {
    await announced();
    await vi.advanceTimersByTimeAsync(14 * MINUTE);
    tablets.announce();
    await settle();
    expect(topics()).toEqual([CONFIG, STATE]);
    await vi.advanceTimersByTimeAsync(3000);
    expect(topics()).toEqual([CONFIG, STATE, STATE]);
  });

  it("announces the config alone when the report is 15 minutes old", async () => {
    await announced();
    await vi.advanceTimersByTimeAsync(15 * MINUTE);
    tablets.announce();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(topics()).toEqual([CONFIG]);
  });

  it("sends a report that lands just after an old tablet's config twice", async () => {
    await announced();
    await vi.advanceTimersByTimeAsync(15 * MINUTE);
    tablets.announce();
    await settle();
    await report({ level: 50 });
    await vi.advanceTimersByTimeAsync(3000);
    expect(topics()).toEqual([CONFIG, STATE, STATE]);
  });
});

describe("a refusal", () => {
  it("is tried again at the next report, and logged once until it works", async () => {
    answer = { ok: false, error: "Action mqtt.publish not found" };
    await report();
    await report();
    await vi.advanceTimersByTimeAsync(10_000);
    // The config alone, both times: no state without it, nor a second one.
    expect(topics()).toEqual([CONFIG, CONFIG]);
    expect(warn.mock.calls).toEqual([
      ["[tablet] Home Assistant didn't take the battery over MQTT: Action mqtt.publish not found"],
    ]);
    answer = { ok: true };
    sent.length = 0;
    await report();
    expect(topics()).toEqual([CONFIG, STATE]);
    await report();
    expect(log.mock.calls.filter(([line]) => line.includes("again"))).toHaveLength(1);
  });

  it("of a state has the config sent again too", async () => {
    await announced();
    answer = { ok: false, error: "no" };
    await report();
    answer = { ok: true };
    sent.length = 0;
    await report();
    expect(topics()).toEqual([CONFIG, STATE]);
  });

  it("isn't logged while Home Assistant is down, and nothing counts as sent", async () => {
    answer = false;
    await report();
    answer = { ok: true };
    sent.length = 0;
    await report();
    expect(topics()).toEqual([CONFIG, STATE]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("that is a throw leaves no promise unheard", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    publish.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    await report();
    expect(error).toHaveBeenCalled();
    await report();
    expect(topics()).toEqual([CONFIG, STATE]);
  });
});

describe("what isn't taken on trust", () => {
  it("drops a bad report whole", async () => {
    const bad = [
      undefined,
      null,
      "battery",
      [],
      { id: undefined },
      { id: "0123456" },
      { id: "0123456789ABCDEF" },
      { id: "0123456789abcdef/x" },
      { id: "a".repeat(33) },
      { id: [ID] },
      { level: -1 },
      { level: 101 },
      { level: 50.5 },
      { level: "50" },
      { level: NaN },
      { charging: "false" },
      { charging: undefined },
      { plugged: 1 },
    ];
    for (const extra of bad) {
      tablets.report(extra && typeof extra === "object" && !Array.isArray(extra) ? { ...REPORT, ...extra } : extra);
    }
    await settle();
    expect(publish).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
  });

  it(`remembers ${MAX_TABLETS} tablets, and drops another with one line`, async () => {
    const ids = [1, 2, 3, 4, 5].map((n) => `${n}`.repeat(16));
    for (const id of ids) await report({ id });
    await report({ id: ids[4] });
    expect(topics().filter((t) => t.includes(ids[4]))).toEqual([]);
    expect(topics().filter((t) => t.includes(ids[3]))).toHaveLength(2);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
