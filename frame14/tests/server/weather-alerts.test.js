import express from "express";
import fs from "node:fs";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CAPS,
  MAX_ALERTS,
  TIMINGS,
  USER_AGENT,
  alertsFrom,
  startWeatherAlerts,
  timingsFromEnv,
} from "../../weather-alerts.js";
import weatherAlertsRouter from "../../routes/weather-alerts.js";

// Severe weather alerts (0.192.0): a made-up National Weather Service and
// location on fake timers. The samples are of the service's own shape.

const SAMPLES = JSON.parse(fs.readFileSync(new URL("../stub/nws-samples.json", import.meta.url), "utf-8"));
const NOW = new Date("2026-12-28T12:00:00-05:00");
const HOUR = 3_600_000;
const at = (hours) => new Date(NOW.getTime() + hours * HOUR).toISOString();

/** A sample's properties, its offsets made dates. */
function alert(name, over = {}) {
  const { onsetHours, endsHours, ...rest } = SAMPLES[name];
  return { ...rest, onset: at(onsetHours), ends: at(endsHours), expires: at(endsHours), ...over };
}
const collection = (list) => ({ features: list.map((properties) => ({ properties })) });
const eventsOf = (list) => alertsFrom(collection(list), NOW.getTime()).map((e) => e.alert.event);
const only = (properties) => alertsFrom(collection([properties]), NOW.getTime())[0].alert;

const HOME = { latitude: 40.713456, longitude: -74.006012 };
const ok = (body) => ({ ok: true, status: 200, json: async () => body });

let started;
let io;
let log;
let warn;
beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  io = { emit: vi.fn() };
  log = vi.spyOn(console, "log").mockImplementation(() => {});
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  started?.stop();
  started = undefined;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function start(fetchImpl, locate = vi.fn(async () => HOME), timings = TIMINGS) {
  started = startWeatherAlerts({ io, locate, fetchImpl, timings, url: "https://nws.test" });
  await vi.advanceTimersByTimeAsync(0);
  return { weather: started, locate };
}
const tick = (ms = TIMINGS.poll) => vi.advanceTimersByTimeAsync(ms);
const names = () => started.snapshot().alerts.map((a) => a.event);

describe("which alerts are kept", () => {
  it("keeps Severe and Extreme ones alone", () => {
    for (const severity of ["Moderate", "Minor", "Unknown"])
      expect(eventsOf([alert("highWind", { severity })])).toEqual([]);
    expect(eventsOf([alert("highWind"), alert("tornado")])).toHaveLength(2);
  });

  it("leaves out a cancellation, and an alert another one references", () => {
    expect(eventsOf([alert("highWind", { messageType: "Cancel" })])).toEqual([]);
    const update = alert("flood", { references: [{ identifier: SAMPLES.highWind.id }] });
    expect(eventsOf([alert("highWind"), update])).toEqual(["Flood Warning"]);
    // A cancellation calls off what it names, though it is left out itself.
    const cancel = alert("flood", { messageType: "Cancel", references: [{ identifier: SAMPLES.highWind.id }] });
    expect(eventsOf([alert("highWind"), cancel])).toEqual([]);
  });

  it("leaves out one past its end, by its expiry where it names no end", () => {
    expect(eventsOf([alert("highWind", { ends: at(-1) })])).toEqual([]);
    expect(eventsOf([alert("highWind", { ends: null, expires: at(-1) })])).toEqual([]);
    expect(only(alert("highWind", { ends: null })).ends).toBeNull();
  });

  it("puts extreme first, then warnings before watches, then the earlier start", () => {
    const later = alert("highWind", { id: "b", event: "Ice Storm Warning", onset: at(2) });
    expect(eventsOf([alert("winterWatch"), later, alert("flood"), alert("tornado")])).toEqual([
      "Tornado Warning",
      "Flood Warning",
      "Ice Storm Warning",
      "Winter Storm Watch",
    ]);
    expect(only(alert("winterWatch")).kind).toBe("watch");
    expect(only(alert("flood")).kind).toBe("warning");
  });

  it(`sends ${MAX_ALERTS} at most`, () => {
    expect(eventsOf(Array.from({ length: 30 }, (_, i) => alert("flood", { id: `f${i}` })))).toHaveLength(MAX_ALERTS);
  });

  it("refuses an answer that isn't a list of alerts", () => {
    expect(() => alertsFrom({ title: "nope" })).toThrow();
  });
});

describe("what is said of one", () => {
  it("sums it up from WHAT, else HAZARD, else the headline, else nothing", () => {
    expect(only(alert("highWind")).summary).toBe("West winds 30 to 40 mph with gusts up to 65 mph expected.");
    expect(only(alert("tornado")).summary).toBe("Tornado and quarter size hail.");
    expect(only(alert("tornado", { description: "* HAZARD...Hail." })).summary).toBe("Hail.");
    expect(only(alert("flood", { description: "Water is rising." })).summary).toBe("FLOOD WARNING REMAINS IN EFFECT");
    expect(only(alert("flood", { description: null, parameters: undefined })).summary).toBeNull();
  });

  it("strips control and direction-turning characters, keeping the text's line breaks", () => {
    const dirty = only(
      alert("highWind", {
        event: "High\u0000 \u202eWind\n Warning",
        description: "one\u0007\u2066\r\ntwo",
        instruction: 42,
        senderName: { name: "x" },
      }),
    );
    expect(dirty.event).toBe("High Wind Warning");
    expect(dirty.description).toBe("one\ntwo");
    expect(dirty.instruction).toBeNull();
    expect(dirty.sender).toBeNull();
  });

  it("caps each text, and takes a date only if it reads as one", () => {
    const long = "x".repeat(10_000);
    const capped = only(alert("highWind", { event: long, description: long, instruction: long, senderName: long, onset: "soon", effective: at(-2) }));
    expect(capped.event).toHaveLength(CAPS.event);
    expect(capped.summary).toBeTruthy();
    expect(capped.description).toHaveLength(CAPS.description);
    expect(capped.instruction).toHaveLength(CAPS.instruction);
    expect(capped.sender).toHaveLength(CAPS.sender);
    expect(capped.onset).toBe(at(-2));
    expect(only(alert("highWind", { description: `* WHAT...${long}` })).summary).toHaveLength(CAPS.summary);
  });
});

describe("asking the service", () => {
  it("asks at once and each minute for the point to three decimals, naming nobody", async () => {
    const fetchImpl = vi.fn(async () => ok(collection([alert("highWind")])));
    await start(fetchImpl);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://nws.test/alerts/active?status=actual&message_type=alert,update&point=40.713,-74.006");
    expect(init.headers).toEqual({ Accept: "application/geo+json", "User-Agent": USER_AGENT });
    expect(USER_AGENT).toBe("home-assistant-dashboard");
    await tick();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("keeps the location an hour, then asks again, and holds the last one if that fails", async () => {
    const fetchImpl = vi.fn(async () => ok(collection([])));
    const locate = vi.fn(async () => HOME);
    await start(fetchImpl, locate);
    await tick(TIMINGS.locate - TIMINGS.poll);
    expect(locate).toHaveBeenCalledTimes(1);
    locate.mockRejectedValue(new Error("down"));
    await tick();
    expect(locate).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.lastCall[0]).toContain("point=40.713,-74.006");
    expect(warn).not.toHaveBeenCalled();
  });

  it("asks nothing of the service without a location", async () => {
    const fetchImpl = vi.fn();
    await start(fetchImpl, vi.fn(async () => ({ latitude: undefined, longitude: 2 })));
    await tick();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("tells the pages only of a change", async () => {
    let list = [alert("highWind")];
    await start(vi.fn(async () => ok(collection(list))));
    expect(io.emit).toHaveBeenCalledTimes(1);
    expect(io.emit).toHaveBeenLastCalledWith("weather_alerts", started.snapshot());
    await tick();
    expect(io.emit).toHaveBeenCalledTimes(1);
    list = [];
    await tick();
    expect(io.emit).toHaveBeenLastCalledWith("weather_alerts", { alerts: [] });
  });

  it("keeps what it holds through a failure, says so once with the service's words, and says when it is back", async () => {
    const fetchImpl = vi.fn(async () => ok(collection([alert("highWind")])));
    await start(fetchImpl);
    fetchImpl.mockResolvedValue({ ok: false, status: 400, json: async () => ({ detail: "Parameter\n\"point\" is invalid" }) });
    await tick();
    await tick();
    expect(names()).toEqual(["High Wind Warning"]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toBe('[weather-alerts] weather.gov answered 400: Parameter "point" is invalid');
    fetchImpl.mockResolvedValue(ok(collection([alert("highWind")])));
    await tick();
    expect(log).toHaveBeenCalledWith("[weather-alerts] weather.gov is answering again");
  });

  it("drops an alert at its end while the service can't be reached", async () => {
    const fetchImpl = vi.fn(async () => ok(collection([alert("tornado")])));
    await start(fetchImpl);
    fetchImpl.mockRejectedValue(new Error("no network"));
    await tick(HOUR - TIMINGS.poll);
    expect(names()).toEqual(["Tornado Warning"]);
    await tick();
    expect(names()).toEqual([]);
    expect(io.emit).toHaveBeenLastCalledWith("weather_alerts", { alerts: [] });
  });

  it("gives up an ask that hangs, one at a time, and never rejects", async () => {
    const rejected = vi.fn();
    process.on("unhandledRejection", rejected);
    // Deaf to its signal: the worst a request could be.
    const fetchImpl = vi.fn(() => new Promise(() => {}));
    await start(fetchImpl, undefined, { ...TIMINGS, poll: 1000, timeout: 2500 });
    await vi.advanceTimersByTimeAsync(2000);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0][1].signal.aborted).toBe(true);
    expect(warn).toHaveBeenCalledWith("[weather-alerts] no answer in time");
    process.off("unhandledRejection", rejected);
    expect(rejected).not.toHaveBeenCalled();
  });

  it("takes its timings from the environment", () => {
    expect(timingsFromEnv({ FRAME14_WEATHER_ALERTS_TIMINGS: '{"poll":500}' })).toEqual({ ...TIMINGS, poll: 500 });
    expect(timingsFromEnv({ FRAME14_WEATHER_ALERTS_TIMINGS: "nope" })).toEqual(TIMINGS);
  });
});

describe("GET /api/weather/alerts", () => {
  const appWith = (weatherAlerts) => {
    const app = express();
    app.locals.weatherAlerts = weatherAlerts;
    app.use("/api/weather/alerts", weatherAlertsRouter);
    return app;
  };

  it("answers what is held, never to be stored", async () => {
    const snapshot = { alerts: [{ id: "a", event: "Flood Warning" }] };
    vi.useRealTimers();
    const res = await request(appWith({ snapshot: () => snapshot })).get("/api/weather/alerts");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body).toEqual(snapshot);
  });

  it("is a 404 with the option off", async () => {
    vi.useRealTimers();
    expect((await request(appWith(null)).get("/api/weather/alerts")).status).toBe(404);
  });
});
