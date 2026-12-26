// config.yaml's `options:` are what a new install starts with. For a public
// add-on that is nothing of anyone's house (1.0.0): no entity id and no
// Immich album, every entity option empty — a feature without its entities is
// left out everywhere — and only the generic values kept (Home Assistant's
// address, the port, a documentation-range web_ui_url,
// the example tickers). Until 0.190.0 they were the author's own house.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseYaml } from "./helpers/miniYaml.js";

const manifest = parseYaml(
  fs.readFileSync(fileURLToPath(new URL("../../config.yaml", import.meta.url)), "utf-8"),
);

/** The Home Assistant domains the add-on reads or calls. */
const DOMAINS = [
  "automation", "binary_sensor", "button", "calendar", "camera", "climate",
  "cover", "fan", "image", "input_boolean", "input_select", "light",
  "media_player", "number", "scene", "script", "select", "sensor", "switch",
  "update", "vacuum", "weather",
];
const ENTITY_ID = new RegExp(`^(?:${DOMAINS.join("|")})\\.[a-z0-9_]+$`, "i");
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Every string in a value, with where it is. */
function* strings(value, at) {
  if (typeof value === "string") yield [at, value];
  else if (Array.isArray(value)) {
    for (const [i, v] of value.entries()) yield* strings(v, `${at}[${i}]`);
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) yield* strings(v, `${at}.${k}`);
  }
}

describe("config.yaml's defaults", () => {
  it("name no entity id", () => {
    const found = [...strings(manifest.options, "options")].filter(([, v]) => ENTITY_ID.test(v.trim()));
    expect(found).toEqual([]);
  });

  it("name no UUID", () => {
    const found = [...strings(manifest.options, "options")].filter(([, v]) => UUID.test(v));
    expect(found).toEqual([]);
  });

  it("are each accepted by the schema: an empty list where it takes a list, an optional or secret where it is empty", () => {
    const wrong = [];
    for (const [name, value] of Object.entries(manifest.options)) {
      const type = manifest.schema[name];
      if (type === undefined) wrong.push(`${name}: not in the schema`);
      else if (Array.isArray(value) !== Array.isArray(type)) wrong.push(`${name}: list and schema disagree`);
      else if (value === "" && !/\?$|^password$/.test(String(type))) wrong.push(`${name}: empty but ${type}`);
    }
    expect(wrong).toEqual([]);
  });
});

const HA_ADDRESS = "http://homeassistant:8123";

describe("the ha_url a new install starts with", () => {
  it("is Home Assistant's own address, not the Supervisor's proxy (which refuses a long-lived token)", () => {
    expect(manifest.options.ha_url).toBe(HA_ADDRESS);
    expect(new URL(manifest.options.ha_url).hostname).not.toBe("supervisor");
  });

  describe("in config.js", () => {
    afterEach(() => {
      vi.doUnmock("dotenv");
      vi.unstubAllEnvs();
      vi.resetModules();
    });

    it("is the fallback when neither the option nor the environment sets one", async () => {
      vi.resetModules();
      // A developer's own .env must not answer.
      vi.doMock("dotenv", () => ({ config: () => ({}) }));
      vi.stubEnv("HA_URL", undefined);
      const config = await import("../../config.js");
      expect(config.HA_URL).toBe(HA_ADDRESS);
    });
  });

  it("is what DOCS.md, the README and the Configuration tab's text name, none of them recommending supervisor/core", () => {
    for (const file of ["../../DOCS.md", "../../../README.md", "../../translations/en.yaml"]) {
      const text = fs.readFileSync(fileURLToPath(new URL(file, import.meta.url)), "utf-8");
      expect(text, file).toContain(HA_ADDRESS);
      expect(text, file).not.toContain("supervisor/core");
    }
  });
});
