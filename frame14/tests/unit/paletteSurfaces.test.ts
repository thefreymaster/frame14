import { describe, expect, it } from "vitest";
import { system } from "../../src/components/ui/provider";
import { PALETTES, type ThemePalette } from "../../src/lib/themePalettes";

// What a theme token comes to with a palette and a mode on <html>: its value
// under the most specific condition that holds (the palette and the mode at
// once, then either alone, then the base), references followed.
function resolve(path: string, palette: ThemePalette, mode: "light" | "dark"): string {
  const token = system.tokens.getByName(path);
  expect(token, path).toBeDefined();
  const conditions: Record<string, string> = {
    base: token!.originalValue?.base ?? token!.originalValue,
    ...token!.originalValue,
    ...token!.extensions.conditions,
  };
  const pm = `_${palette}${mode === "light" ? "Light" : "Dark"}`;
  const value = [pm, `_${palette}`, `_${mode}`, "base"]
    .map((key) => conditions[key])
    .find((v) => v !== undefined);
  expect(value, `${path} ${palette} ${mode}`).toBeTypeOf("string");
  const ref = /^\{(.+)\}$/.exec(value!);
  return ref ? resolve(ref[1], palette, mode) : value!;
}

const surfaces = (palette: ThemePalette, mode: "light" | "dark") =>
  ["gray.subtle", "emboss.tile", "emboss.well", "bg.panel"].map((name) =>
    resolve(`colors.${name}`, palette, mode).toLowerCase().replace(/^#fff$/, "#ffffff"),
  );

// Gray has night surfaces of its own; the other palettes have what they had
// before it did.
describe("the night surfaces", () => {
  it("are Gray's own by night, and Chakra's by day", () => {
    expect(surfaces("gray", "dark")).toEqual(["#373734", "#1f1f1e", "#1f1f1e", "#2c2c2a"]);
    expect(surfaces("gray", "light")).toEqual(["#f4f4f1", "#ffffff", "#ffffff", "#ffffff"]);
  });

  it("are as they were in Apple Home", () => {
    const glass = PALETTES.apple.glass!;
    expect(surfaces("apple", "dark")).toEqual([glass.fill.dark, glass.tile.dark, glass.tile.dark, "#111111"]);
    expect(surfaces("apple", "light")).toEqual([glass.fill.light, glass.tile.light, glass.tile.light, "#ffffff"]);
  });

  it("are as they were in Jurassic Park", () => {
    expect(surfaces("jurassic", "dark")).toEqual(["#9ca89c", "#b4b4b4", "#b4b4b4", "#b4b4b4"]);
    expect(surfaces("jurassic", "light")).toEqual(["#a6b2a6", "#fcfcfc", "#fcfcfc", "#fcfcfc"]);
  });

  it("lighten a subtle button under a pointer in Gray, and leave the others' hover as it was", () => {
    const hover = (palette: ThemePalette, mode: "light" | "dark") => resolve("colors.gray.muted", palette, mode).toLowerCase();
    expect(hover("gray", "dark")).toBe("#444341");
    expect(hover("gray", "dark")).not.toBe(surfaces("gray", "dark")[0]);
    expect(hover("gray", "light")).toBe(PALETTES.gray.scale["200"]);
    expect(hover("apple", "dark")).toBe(PALETTES.apple.scale["800"]);
    expect(hover("apple", "light")).toBe(PALETTES.apple.scale["200"]);
    expect(hover("jurassic", "dark")).toBe("#8c988c");
    expect(hover("jurassic", "light")).toBe("#96a296");
  });

  it("round a dialog and a popover as a card in Gray alone", () => {
    expect(resolve("radii.overlay", "gray", "dark")).toBe("0.75rem");
    expect(resolve("radii.overlay", "apple", "dark")).toBe("0.375rem");
    expect(resolve("radii.overlay", "jurassic", "dark")).toBe("0px");
  });
});
