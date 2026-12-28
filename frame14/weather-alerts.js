/**
 * Severe weather alerts for the home (0.192.0), from the US National Weather
 * Service — Home Assistant has no alerts source. Only with `weather_alerts`
 * on, since it sends the home's location to weather.gov.
 *
 * The location is Home Assistant's own (GET /api/config), rounded to three
 * decimals (about 100 meters) before it goes out: any coarser and it could
 * fall on the wrong side of a tornado warning's edge. NWS is asked once a
 * minute; only Severe and Extreme alerts are kept, so advisories and
 * statements never reach the wall. A failed ask keeps what is held, but an
 * alert past its end is dropped all the same.
 *
 * Every word of an alert is third-party text: held to strings, stripped of
 * control and direction-turning characters and capped before it goes on.
 */
import { HA_TOKEN, HA_URL } from "./config.js";

export const NWS_API = "https://api.weather.gov";

/** NWS refuses a request without one. Generic: it names no house or person. */
export const USER_AGENT = "home-assistant-dashboard";

export const TIMINGS = {
  /** The alerts again. */
  poll: 60_000,
  /** An ask unanswered this long is given up. */
  timeout: 10_000,
  /** How long the home's location is kept before Home Assistant is asked again. */
  locate: 3_600_000,
};

/** How many alerts a page is sent, and how long their texts may be. */
export const MAX_ALERTS = 20;
export const CAPS = { event: 100, summary: 300, description: 8000, instruction: 3000, sender: 100 };

/** The timings, with any FRAME14_WEATHER_ALERTS_TIMINGS overrides (JSON, ms), as stocks.js's. */
export function timingsFromEnv(env = process.env) {
  const raw = env.FRAME14_WEATHER_ALERTS_TIMINGS;
  if (!raw) return { ...TIMINGS };
  let given;
  try {
    given = JSON.parse(raw);
  } catch {
    console.warn("[weather-alerts] FRAME14_WEATHER_ALERTS_TIMINGS isn't JSON — ignored");
    return { ...TIMINGS };
  }
  const out = { ...TIMINGS };
  for (const key of Object.keys(TIMINGS)) {
    const v = Number(given?.[key]);
    if (Number.isFinite(v) && v > 0) out[key] = v;
  }
  return out;
}

// Direction marks, embeddings, overrides and isolates.
const BIDI = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/** Text from outside held to one line of at most `max`; null for no text. */
function line(value, max) {
  if (typeof value !== "string") return null;
  const out = value
    .replace(BIDI, "")
    .replace(/[\u0000-\u001f\u007f-\u009f\s]+/g, " ")
    .trim()
    .slice(0, max);
  return out || null;
}

/** As `line`, but keeping its line breaks: paragraphs are told apart by them. */
function block(value, max) {
  if (typeof value !== "string") return null;
  const out = value
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, " ")
    .replace(BIDI, "")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, "")
    .trim()
    .slice(0, max);
  return out || null;
}

/** A date as NWS wrote it, only if it reads as one. */
function date(value) {
  const out = line(value, 40);
  return out && Number.isFinite(Date.parse(out)) ? out : null;
}

/** The first of the description's paragraphs under one of NWS's labels, on one line. */
function paragraph(description, label) {
  const start = new RegExp(`^\\s*(\\*\\s*)?${label}\\.\\.\\.`);
  for (const part of description.split(/\n\s*\n/)) {
    if (start.test(part)) return line(part.replace(start, ""), CAPS.summary);
  }
  return null;
}

/** What the card says of an alert in a line or two. */
function summaryOf(description, headlines) {
  return (
    paragraph(description, "WHAT") ??
    paragraph(description, "HAZARD") ??
    line(Array.isArray(headlines) ? headlines[0] : null, CAPS.summary)
  );
}

/** When an alert is over: its end, or else when its message expires. */
const overAt = (ends, expires) => Date.parse(ends ?? expires ?? "");
const isOver = (entry, now) => entry.until <= now;

/**
 * NWS's FeatureCollection as the alerts to keep, each `{ alert, until }` —
 * `until` when it is over (NaN for never) —, the most pressing first.
 */
export function alertsFrom(body, now = Date.now()) {
  if (!Array.isArray(body?.features)) throw new Error("not a list of alerts");
  const all = body.features.map((f) => f?.properties).filter((p) => p && typeof p === "object");
  // An alert another one replaces (or calls off) is that one's to speak of.
  const replaced = new Set(
    all.flatMap((p) => (Array.isArray(p.references) ? p.references.map((r) => r?.identifier) : [])),
  );
  const kept = [];
  for (const p of all) {
    if (p.severity !== "Severe" && p.severity !== "Extreme") continue;
    if (p.messageType !== "Alert" && p.messageType !== "Update") continue;
    if (replaced.has(p.id)) continue;
    const id = line(p.id, 300);
    const event = line(p.event, CAPS.event);
    if (!id || !event) continue;
    const ends = date(p.ends);
    const until = overAt(ends, date(p.expires));
    if (until <= now) continue;
    const description = block(p.description, CAPS.description) ?? "";
    kept.push({
      until,
      alert: {
        id,
        event,
        severity: p.severity.toLowerCase(),
        kind: /\bWatch$/.test(event) ? "watch" : "warning",
        onset: date(p.onset) ?? date(p.effective),
        ends,
        summary: summaryOf(description, p.parameters?.NWSheadline),
        description,
        instruction: block(p.instruction, CAPS.instruction),
        sender: line(p.senderName, CAPS.sender),
      },
    });
  }
  const rank = ({ alert }) => [
    alert.severity === "extreme" ? 0 : 1,
    alert.kind === "warning" ? 0 : 1,
    Date.parse(alert.onset ?? "") || 0,
  ];
  return kept
    .sort((a, b) => {
      const x = rank(a);
      const y = rank(b);
      return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
    })
    .slice(0, MAX_ALERTS);
}

/** The home's location as Home Assistant has it. */
export async function locateFromHomeAssistant({ signal, fetchImpl = fetch } = {}) {
  const res = await fetchImpl(`${HA_URL}/api/config`, {
    headers: { Authorization: `Bearer ${HA_TOKEN}` },
    signal,
  });
  if (!res.ok) throw new Error(`Home Assistant answered ${res.status}`);
  const { latitude, longitude } = await res.json();
  return { latitude, longitude };
}

const inRange = (v, max) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= max;
const round = (v) => Math.round(v * 1000) / 1000;

/**
 * Asks now and every `timings.poll` from then on, and tells every page
 * (`weather_alerts`) as what it holds changes. `locate`, `fetchImpl` and
 * `timings` are the tests' seams.
 */
export function startWeatherAlerts({
  io,
  locate = locateFromHomeAssistant,
  fetchImpl = fetch,
  timings = timingsFromEnv(),
  url = process.env.FRAME14_WEATHER_ALERTS_URL || NWS_API,
}) {
  let held = [];
  let sent = JSON.stringify([]);
  let events = "";
  let place = null;
  let placedAt = 0;
  let busy = false;
  let failing = false;
  let stopped = false;

  const snapshot = () => ({
    alerts: held.filter((e) => !isOver(e, Date.now())).map((e) => e.alert),
  });

  function publish() {
    held = held.filter((e) => !isOver(e, Date.now()));
    const now = snapshot();
    const json = JSON.stringify(now.alerts);
    if (json === sent) return;
    sent = json;
    io.emit("weather_alerts", now);
    const names = now.alerts.map((a) => a.event).join(", ");
    if (names === events) return;
    events = names;
    console.log(`[weather-alerts] ${names || "no alerts now"}`);
  }

  async function ask(signal) {
    if (!place || Date.now() - placedAt >= timings.locate) {
      try {
        const found = await locate({ signal });
        if (!inRange(found?.latitude, 90) || !inRange(found?.longitude, 180))
          throw new Error("no latitude and longitude");
        place = `${round(found.latitude)},${round(found.longitude)}`;
        placedAt = Date.now();
      } catch (e) {
        // The house hasn't moved: what was held will do.
        if (!place) throw new Error(`couldn't find the home's location: ${e.message}`, { cause: e });
      }
    }
    const res = await fetchImpl(
      `${url}/alerts/active?status=actual&message_type=alert,update&point=${place}`,
      { headers: { Accept: "application/geo+json", "User-Agent": USER_AGENT }, signal },
    );
    if (!res.ok) {
      // NWS says why in a problem+json's `detail` (a point outside the US).
      const problem = await res.json().catch(() => null);
      const detail = line(problem?.detail, 200);
      throw new Error(`weather.gov answered ${res.status}${detail ? `: ${detail}` : ""}`);
    }
    return alertsFrom(await res.json());
  }

  /** `ask`, given up after `timings.timeout` whether or not it heeds its signal. */
  async function askInTime() {
    const controller = new AbortController();
    let timer;
    const late = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error("no answer in time"));
      }, timings.timeout);
    });
    try {
      return await Promise.race([ask(controller.signal), late]);
    } finally {
      clearTimeout(timer);
    }
  }

  async function tick() {
    try {
      // What has ended goes, whether or not NWS can be asked.
      publish();
      if (busy) return;
      busy = true;
      try {
        const next = await askInTime();
        if (stopped) return;
        held = next;
        if (failing) console.log("[weather-alerts] weather.gov is answering again");
        failing = false;
        publish();
      } finally {
        busy = false;
      }
    } catch (e) {
      if (!failing && !stopped) console.warn(`[weather-alerts] ${line(e?.message, 300) ?? "the ask failed"}`);
      failing = true;
    }
  }

  const timer = setInterval(() => void tick(), timings.poll);
  void tick();

  return {
    snapshot,
    stop() {
      stopped = true;
      clearInterval(timer);
    },
  };
}
