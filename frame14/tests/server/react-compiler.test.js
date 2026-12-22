// The React Compiler leaves a component or hook it can't compile as it was
// written, without a word in the build: it runs uncompiled, and nothing says
// so. This runs the build's own compiler over every file under src and fails
// on any function it doesn't compile, naming each with the compiler's reason.
//
// The options are the plugin's defaults — what `reactCompilerPreset()` with no
// options hands it in vite.config.ts (and vitest.config.ts's client project).
// eslint's react-hooks/todo reports some of the same in the editor, but
// through the plugin's own bundled copy of the compiler, which doesn't agree
// with the build's (0.189.3: it passed a template literal as an object's key,
// a `??` inside a try and both `eslint-disable` comments, each of which kept
// the build's compiler off a function): this is the guard.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const babel = require("@babel/core");
const compiler = require.resolve("babel-plugin-react-compiler");

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
// @vitejs/plugin-react's own filter: a file with none of these isn't handed
// to the compiler at all.
const MAY_HOLD_REACT = /forwardRef|memo|\b(?:[A-Z]|use[A-Z0-9])/;

function sourceFiles(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...sourceFiles(path));
    else if (/\.tsx?$/.test(name) && !name.endsWith(".d.ts")) files.push(path);
  }
  return files;
}

function reasonOf(detail) {
  const d = detail?.options ?? detail ?? {};
  const loc = d.loc ?? d.details?.[0]?.loc;
  const line = loc && typeof loc === "object" && loc.start ? ` (line ${loc.start.line})` : "";
  return `${d.reason ?? String(detail)}${d.description ? ` — ${d.description}` : ""}${line}`;
}

describe("the React Compiler", () => {
  it("compiles every component and hook under src", async () => {
    const uncompiled = [];
    let compiled = 0;
    for (const file of sourceFiles(join(ROOT, "src"))) {
      const code = readFileSync(file, "utf8");
      if (!MAY_HOLD_REACT.test(code)) continue;
      const rel = relative(ROOT, file);
      const logger = {
        logEvent(_filename, event) {
          const at = event.fnLoc ? `${rel}:${event.fnLoc.start.line}` : rel;
          if (event.kind === "CompileSuccess") compiled++;
          else if (event.kind === "CompileError") uncompiled.push(`${at} — ${reasonOf(event.detail)}`);
          else if (event.kind === "CompileSkip") uncompiled.push(`${at} — skipped: ${event.reason}`);
          else if (event.kind === "PipelineError") uncompiled.push(`${at} — pipeline error: ${String(event.data)}`);
        },
      };
      try {
        await babel.transformAsync(code, {
          filename: file,
          babelrc: false,
          configFile: false,
          sourceType: "module",
          parserOpts: { plugins: ["typescript", "jsx"] },
          plugins: [[compiler, { logger }]],
        });
      } catch (error) {
        uncompiled.push(`${rel} — threw: ${String(error.message).split("\n")[0]}`);
      }
    }
    expect(uncompiled).toEqual([]);
    // So it can't pass by the logger going quiet.
    expect(compiled).toBeGreaterThan(300);
  }, 120_000);
});
