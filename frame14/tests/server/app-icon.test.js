// The app's icon (0.194.1): Windows draws an installed app's `any` icon as it
// is — the taskbar, the Start menu, the desktop shortcut — so those are the
// tile with the app icon's own corners cut away (index.html's splash,
// lib/launchImage's LOGO); the `maskable` ones stay full-bleed, for Android,
// ChromeOS and macOS to cut their own shape from.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const file = (src) => fileURLToPath(new URL(`../../public${src}`, import.meta.url));

const manifest = JSON.parse(read("public/manifest.json"));
// A missing purpose counts as `any`, as the manifest spec has it.
const purposes = (icon) => (icon.purpose ?? "any").split(/\s+/);
const any = manifest.icons.filter((i) => purposes(i).includes("any"));
const maskable = manifest.icons.filter((i) => purposes(i).includes("maskable"));
const RADIUS = Number(read("index.html").match(/\.splash-tile\s*\{[^}]*?border-radius:\s*([\d.]+)%/)[1]) / 100;

async function pixels(src) {
  const { data, info } = await sharp(file(src)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x, y) => [...data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4)];
  return { at, width: info.width, height: info.height };
}

async function expectSize(icon) {
  const { format, width, height } = await sharp(file(icon.src)).metadata();
  expect(format, icon.src).toBe("png");
  expect(`${width}x${height}`, icon.src).toBe(icon.sizes);
}

describe("the app's icon", () => {
  it("is named at both sizes for each purpose, one purpose a file", () => {
    for (const list of [any, maskable]) {
      expect(list.map((i) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    }
    for (const icon of manifest.icons) {
      expect(purposes(icon), icon.src).toHaveLength(1);
    }
    expect(any.filter((a) => maskable.some((m) => m.src === a.src))).toEqual([]);
  });

  it("has the app icon's corners where it is drawn as it is", async () => {
    for (const icon of any) {
      await expectSize(icon);
      const { at, width: side } = await pixels(icon.src);
      const last = side - 1;
      const mid = Math.floor(side / 2);
      const alpha = (x, y) => at(x, y)[3];
      // The arc crosses the corner's diagonal this far in from both edges.
      const arc = RADIUS * side * (1 - Math.SQRT2 / 2);
      const outside = Math.floor(arc) - 2;
      const inside = Math.ceil(arc) + 2;
      for (const [x, y] of [[0, 0], [last, 0], [0, last], [last, last]]) {
        expect(alpha(x, y), `${icon.src} corner ${x},${y}`).toBe(0);
        const diagonal = (d) => alpha(x ? last - d : d, y ? last - d : d);
        expect(diagonal(outside), `${icon.src} outside the arc at ${x},${y}`).toBeLessThanOrEqual(8);
        expect(diagonal(inside), `${icon.src} inside the arc at ${x},${y}`).toBeGreaterThanOrEqual(247);
      }
      for (const [x, y] of [[mid, 0], [mid, last], [0, mid], [last, mid], [mid, mid]]) {
        expect(alpha(x, y), `${icon.src} ${x},${y}`).toBe(255);
      }
    }
  });

  it("is the maskable picture at full size, inside those corners", async () => {
    const rounded = await pixels(any.find((i) => i.sizes === "512x512").src);
    const full = await pixels(maskable.find((i) => i.sizes === "512x512").src);
    expect([rounded.width, rounded.height]).toEqual([full.width, full.height]);
    const side = full.width;
    const grid = Array.from({ length: 9 }, (_, i) => Math.round(side * (0.25 + (0.5 * i) / 8)));
    const mid = side / 2;
    const points = [
      ...grid.flatMap((x) => grid.map((y) => [x, y])),
      [mid, 2],
      [mid, side - 3],
      [2, mid],
      [side - 3, mid],
    ];
    for (const [x, y] of points) {
      const want = full.at(x, y);
      rounded.at(x, y).forEach((v, channel) => {
        expect(Math.abs(v - want[channel]), `${x},${y} channel ${channel}`).toBeLessThanOrEqual(4);
      });
    }
  });

  it("fills its square where the system cuts the shape", async () => {
    for (const icon of maskable) {
      await expectSize(icon);
      const { channels } = await sharp(file(icon.src)).ensureAlpha().stats();
      expect(channels[3].min, icon.src).toBe(255);
    }
  });

  it("is the rounded one on shortcuts and notifications", () => {
    const rounded = any.map((i) => i.src);
    for (const shortcut of manifest.shortcuts) {
      for (const icon of shortcut.icons) expect(rounded, shortcut.name).toContain(icon.src);
    }
    const notified = read("public/sw.js").match(/showNotification\([\s\S]*?\bicon:\s*"([^"]+)"/)?.[1];
    expect(rounded).toContain(notified);
  });
});
