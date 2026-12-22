// translations/en.yaml names and describes the add-on's options on Home
// Assistant's Configuration tab, which shows the raw snake_case names without
// it. The Supervisor's shape: `configuration.<option>.name` / `.description`,
// and `fields` for the keys of a list of objects. Every option in config.yaml's
// schema has its entry, and the file names no option the schema doesn't have.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseYaml } from "./helpers/miniYaml.js";

const read = (file) => parseYaml(fs.readFileSync(fileURLToPath(new URL(`../../${file}`, import.meta.url)), "utf-8"));
const { schema } = read("config.yaml");
const { configuration } = read("translations/en.yaml");

/** The keys of a list-of-objects option's items, else null. */
function fieldsOf(type) {
  return Array.isArray(type) && type[0] && typeof type[0] === "object" ? Object.keys(type[0]) : null;
}

const described = (entry) =>
  typeof entry?.name === "string" && entry.name.trim() !== "" &&
  typeof entry?.description === "string" && entry.description.trim() !== "";

describe("translations/en.yaml", () => {
  it("names and describes every option in the schema, and each field of a list of objects", () => {
    const missing = [];
    for (const [option, type] of Object.entries(schema)) {
      const entry = configuration?.[option];
      if (!described(entry)) missing.push(option);
      for (const field of fieldsOf(type) ?? []) {
        if (!described(entry?.fields?.[field])) missing.push(`${option}.${field}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("names no option, or field, that the schema doesn't have", () => {
    const extra = [];
    for (const [option, entry] of Object.entries(configuration ?? {})) {
      if (!(option in schema)) {
        extra.push(option);
        continue;
      }
      const fields = fieldsOf(schema[option]) ?? [];
      for (const field of Object.keys(entry?.fields ?? {})) {
        if (!fields.includes(field)) extra.push(`${option}.${field}`);
      }
    }
    expect(extra).toEqual([]);
  });
});
