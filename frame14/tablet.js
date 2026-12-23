/**
 * The wall tablet's battery in Home Assistant (0.191.0).
 *
 * The Android app says how its battery is over its socket (`battery_report`),
 * and Home Assistant is told through its own `mqtt.publish` action: MQTT
 * discovery makes one device of each tablet, so there is no MQTT client and
 * no broker address here, and the Home Assistant app can go from the tablet.
 *
 * The device's description is retained; the state is not, and goes out with
 * every report, changed or not: a tablet that stops reporting turns
 * `unavailable` after EXPIRE_S instead of showing an old number for ever.
 *
 * Anything that can reach the port can send a report, so none of it is taken
 * on trust.
 */

export const MAX_TABLETS = 4;
/** Home Assistant takes this long at most to show a silent tablet as unavailable. */
export const EXPIRE_S = 900;
/** A state sent straight after a new entity's config is lost: it goes again after this. */
export const RESEND_MS = 3_000;
const TEXT_MAX = 40;
const ID_RE = /^[0-9a-f]{8,32}$/;

/** One line of at most TEXT_MAX characters, or undefined for none. */
function textOf(value) {
  if (typeof value !== "string") return undefined;
  const line = value.replace(/[\s\p{Cc}\u202A-\u202E\u2066-\u2069]+/gu, " ").trim();
  return [...line].slice(0, TEXT_MAX).join("").trim() || undefined;
}

/** The report as it is kept, or null when it is to be dropped whole. */
function reportOf(payload) {
  const { id, level, charging, plugged, maker, model, version } = payload ?? {};
  if (typeof id !== "string" || !ID_RE.test(id)) return null;
  if (!Number.isInteger(level) || level < 0 || level > 100) return null;
  if (typeof charging !== "boolean" || typeof plugged !== "boolean") return null;
  return {
    id,
    state: { level, charging, plugged },
    maker: textOf(maker),
    model: textOf(model),
    version: textOf(version),
  };
}

/**
 * `publish(topic, payload, { retain })` is ha-socket.js's publishMqtt: false
 * while Home Assistant is down, else a promise of `{ ok, error }`. `version`
 * and `repoUrl` are the add-on's own. `report(payload)` takes a tablet's
 * word; `announce()` says everything again, for when Home Assistant has
 * connected anew.
 */
export function startTablets({ publish, now = Date.now, version, repoUrl }) {
  /** id → the tablet's last report, and what Home Assistant has of it. */
  const tablets = new Map();
  let full = false;
  // One line when Home Assistant stops taking it, one when it does again.
  let refused = false;

  function configOf({ id, maker, model, version: app }) {
    const component = (platform, key, rest) => ({
      platform,
      unique_id: `frame14_${id}_${key}`,
      ...rest,
      expire_after: EXPIRE_S,
    });
    // JSON.stringify leaves out the key of a text that is missing.
    return JSON.stringify({
      device: { identifiers: [`frame14_${id}`], name: "Frame14 tablet", manufacturer: maker, model, sw_version: app },
      origin: { name: "Frame14", sw_version: version, support_url: repoUrl },
      state_topic: `frame14/${id}/battery`,
      components: {
        battery: component("sensor", "battery", {
          default_entity_id: "sensor.frame14_tablet_battery",
          device_class: "battery",
          unit_of_measurement: "%",
          state_class: "measurement",
          value_template: "{{ value_json.level }}",
        }),
        charging: component("binary_sensor", "charging", {
          default_entity_id: "binary_sensor.frame14_tablet_charging",
          device_class: "battery_charging",
          value_template: "{{ 'ON' if value_json.charging else 'OFF' }}",
        }),
        plugged: component("binary_sensor", "plugged", {
          default_entity_id: "binary_sensor.frame14_tablet_plugged_in",
          name: "Plugged in",
          device_class: "plug",
          value_template: "{{ 'ON' if value_json.plugged else 'OFF' }}",
        }),
      },
    });
  }

  /** Publishes one message; true once Home Assistant has taken it. */
  async function send(topic, payload, retain) {
    const result = await publish(topic, payload, { retain });
    // Down: ha-socket.js has said so already.
    if (!result) return false;
    if (!result.ok) {
      if (!refused) console.warn(`[tablet] Home Assistant didn't take the battery over MQTT: ${result.error}`);
      refused = true;
      return false;
    }
    if (refused) console.log("[tablet] Home Assistant takes the battery over MQTT again");
    refused = false;
    return true;
  }

  /** The config first if Home Assistant hasn't this one, then the state while it is fresh. */
  async function tell(tablet) {
    const config = configOf(tablet);
    if (config !== tablet.sent) {
      if (!(await send(`homeassistant/device/frame14_${tablet.id}/config`, config, true))) {
        tablet.sent = null;
        return;
      }
      tablet.sent = config;
      console.log(`[tablet] ${tablet.id} announced to Home Assistant`);
      clearTimeout(tablet.again);
      tablet.again = setTimeout(() => queue(tablet), RESEND_MS);
      tablet.again.unref?.();
    }
    if (now() - tablet.at >= EXPIRE_S * 1000) return;
    if (!(await send(`frame14/${tablet.id}/battery`, JSON.stringify(tablet.state), false))) tablet.sent = null;
  }

  // One thing at a time for a tablet, so no state overtakes its config; and
  // one waiting at most, since it says whatever is latest when its turn comes.
  function queue(tablet) {
    if (tablet.waiting) return;
    tablet.waiting = true;
    tablet.last = tablet.last
      .then(() => {
        tablet.waiting = false;
        return tell(tablet);
      })
      .catch((err) => console.error("[tablet] couldn't tell Home Assistant:", err.message));
  }

  return {
    report(payload) {
      const report = reportOf(payload);
      if (!report) return;
      let tablet = tablets.get(report.id);
      if (!tablet) {
        if (tablets.size >= MAX_TABLETS) {
          if (!full) console.warn(`[tablet] ${report.id} dropped: ${MAX_TABLETS} tablets are kept already`);
          full = true;
          return;
        }
        tablet = { sent: null, again: undefined, waiting: false, last: Promise.resolve() };
        tablets.set(report.id, tablet);
        console.log(`[tablet] first battery report from ${report.id}`);
      }
      Object.assign(tablet, report, { at: now() });
      queue(tablet);
    },
    announce() {
      for (const tablet of tablets.values()) {
        clearTimeout(tablet.again);
        tablet.sent = null;
        queue(tablet);
      }
    },
  };
}
