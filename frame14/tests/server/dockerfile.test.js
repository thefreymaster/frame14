// The Dockerfile's runtime stage copies the server's root files by name, and
// a root module left off that list kills the add-on at start — on the house's
// Home Assistant, after the update, with nothing in CI to notice. This walks
// the static imports from index.js (through routes/ too) and holds every
// root-level file reached, and the data files the server opens by path
// (config.yaml, frame14.json), to that list; and every name in the list to a
// file that is there.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** The runtime stage's COPY sources (not `--from=` ones), continuations joined. */
function runtimeCopies(dockerfile) {
  const text = dockerfile.replace(/\\\r?\n/g, " ");
  const stages = text.split(/^FROM\s/m);
  const runtime = stages[stages.length - 1];
  const sources = [];
  for (const line of runtime.split("\n")) {
    const words = line.trim().split(/\s+/);
    if (words[0] !== "COPY" || words.some((w) => w.startsWith("--from"))) continue;
    const args = words.slice(1).filter((w) => !w.startsWith("--"));
    sources.push(...args.slice(0, -1));
  }
  return sources;
}

const IMPORT = /(?:^|\n)\s*(?:import|export)\s[^;]*?from\s*["'](\.{1,2}\/[^"']+)["']|(?:^|\n)\s*import\s*["'](\.{1,2}\/[^"']+)["']/g;
const DATA_FILE = /["'](?:\.\/)?([\w-]+\.(?:json|ya?ml))["']/g;

/** Every file reached from index.js by static relative imports, as paths under ROOT. */
function reached() {
  const seen = new Set();
  const data = new Set();
  const queue = ["index.js"];
  while (queue.length) {
    const file = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    const source = fs.readFileSync(path.join(ROOT, file), "utf-8");
    for (const match of source.matchAll(IMPORT)) {
      const spec = match[1] ?? match[2];
      queue.push(path.relative(ROOT, path.resolve(ROOT, path.dirname(file), spec)));
    }
    for (const match of source.matchAll(DATA_FILE)) {
      if (fs.existsSync(path.join(ROOT, match[1]))) data.add(match[1]);
    }
  }
  return { modules: [...seen], data: [...data] };
}

function covered(file, sources) {
  return sources.some((source) => {
    const clean = source.replace(/\/$/, "");
    if (clean.includes("*")) {
      const re = new RegExp(`^${clean.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*")}$`);
      return re.test(file);
    }
    return file === clean || file.startsWith(`${clean}/`);
  });
}

const dockerfilePath = process.env.FRAME14_DOCKERFILE ?? path.join(ROOT, "Dockerfile");
const sources = runtimeCopies(fs.readFileSync(dockerfilePath, "utf-8"));
const { modules, data } = reached();

describe("the image's files", () => {
  it("finds the server's modules and data files", () => {
    // The walk itself works: a test that reached nothing would pass anything.
    expect(modules).toContain("config.js");
    expect(modules).toContain("routes/ingress.js");
    expect(data).toEqual(expect.arrayContaining(["config.yaml", "frame14.json"]));
  });

  it("copies every module index.js reaches, and every data file they open", () => {
    const missing = [...modules, ...data].filter((file) => !covered(file, sources));
    expect(missing).toEqual([]);
  });

  it("names nothing that isn't there", () => {
    const absent = sources.filter((source) => {
      const clean = source.replace(/\/$/, "");
      if (!clean.includes("*")) return !fs.existsSync(path.join(ROOT, clean));
      const re = new RegExp(`^${clean.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*")}$`);
      return !fs.readdirSync(ROOT).some((name) => re.test(name));
    });
    expect(absent).toEqual([]);
  });
});
