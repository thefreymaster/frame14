import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LOGO } from "../../src/lib/launchImage";

// The Android app (android/, 0.191.0) is Java, and nothing compiles it
// together with the page it shows: what each takes the other to be is held
// here. The app's own tests are android/build.sh test's.

const app = (path: string) => readFileSync(`../android/${path}`, "utf8");
const java = (name: string) => app(`src/io/github/thefreymaster/frame14/${name}.java`);

/** The methods a Java class gives a page. */
const given = (source: string) =>
  [...source.matchAll(/@JavascriptInterface\s+public \w+ (\w+)\(/g)].map((m) => m[1]).sort();

const sources = readdirSync("src", { recursive: true, encoding: "utf8" })
  .filter((name) => /(?<!\.d)\.tsx?$/.test(name))
  .map((name) => readFileSync(`src/${name}`, "utf8"));

describe("the Android app", () => {
  it("gives the page every call it makes of window.fully", () => {
    const calls = new Set(sources.flatMap((s) => [...s.matchAll(/\bfully\?*\.(\w+)\??\.?\(/g)].map((m) => m[1])));
    expect([...calls].sort()).toEqual(given(java("Bridge")));
    expect(java("MainActivity")).toContain('addJavascriptInterface(bridge, "fully")');
  });

  it("gives its settings page every call it makes, and no more", () => {
    const calls = new Set([...app("assets/setup.html").matchAll(/\bkiosk\.(\w+)\(/g)].map((m) => m[1]));
    expect([...calls].sort()).toEqual(given(java("SetupActivity")));
  });

  it("answers for everything its settings page asks Android for", () => {
    const page = app("assets/setup.html");
    const asked = [...page.matchAll(/data-(?:ask|go)="(\w+)"/g)].map((m) => m[1]);
    const answered = [...java("SetupActivity").matchAll(/case "(\w+)":/g)].map((m) => m[1]);
    expect(asked.sort()).toEqual(answered.sort());
    // The rows' buttons give way to a tick by the state of the same name.
    for (const [, name] of page.matchAll(/data-ask="(\w+)"/g)) expect(java("SetupActivity")).toContain(`.put("${name}",`);
  });

  it("names every permission its settings page asks for", () => {
    // Being the home app is a role and turning the screen off a device admin: neither is one.
    const needs = {
      battery: "REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
      camera: "CAMERA",
      front: "SYSTEM_ALERT_WINDOW",
      microphone: "RECORD_AUDIO",
    };
    const asked = [...app("assets/setup.html").matchAll(/data-ask="(\w+)"/g)].map((m) => m[1]);
    expect(asked.filter((name) => name !== "home" && name !== "admin").sort()).toEqual(Object.keys(needs));
    // Android leaves an app that doesn't name it off the list of those that may display over others.
    for (const permission of Object.values(needs))
      expect(app("AndroidManifest.xml")).toContain(`<uses-permission android:name="android.permission.${permission}" />`);
  });

  it("goes as dark as the add-on in the dark hours", () => {
    const [, darkest] = /DARK_BRIGHTNESS = (\d+);/.exec(readFileSync("screen.js", "utf8"))!;
    expect(java("ScreenKeeper")).toContain(`DARKEST = ${darkest};`);
  });

  it("wears the logo, shape for shape", () => {
    const tight = (d: string) => d.replace(/\s*([A-Za-z])\s*/g, "$1").toUpperCase();
    const house = app("res/drawable/launcher_house.xml");
    const shapes = [...house.matchAll(/<path([^>]*)\/>/g)].map(([, at]) => ({
      d: tight(/pathData="([^"]*)"/.exec(at)![1]),
      fill: /fillColor="([^"]*)"/.exec(at)?.[1].toLowerCase(),
      width: Number(/strokeWidth="([^"]*)"/.exec(at)?.[1] ?? 0),
    }));
    const { photo: p, chimney: c } = LOGO;
    const [r, right, bottom] = [c.radius, c.x + c.width, c.y + c.height];
    const corner = (x: number, y: number) => `A${r} ${r} 0 0 1 ${x} ${y}`;
    expect(shapes).toEqual([
      { d: `M${p.x} ${p.y}H${p.x + p.width}V${p.y + p.height}H${p.x}Z`, fill: p.fill, width: 0 },
      ...LOGO.hills.map(({ d, fill }) => ({ d: tight(d), fill, width: 0 })),
      { d: tight(LOGO.frame.d), fill: undefined, width: LOGO.frame.width },
      {
        d:
          `M${c.x + r} ${c.y}H${right - r}${corner(right, c.y + r)}V${bottom - r}${corner(right - r, bottom)}` +
          `H${c.x + r}${corner(c.x, bottom - r)}V${c.y + r}${corner(c.x + r, c.y)}Z`,
        fill: "#ffffff",
        width: 0,
      },
      { d: tight(LOGO.roof.d), fill: undefined, width: LOGO.roof.width },
      { d: tight(LOGO.walls.d), fill: undefined, width: LOGO.walls.width },
    ]);

    // A launcher shows the middle 72 of an icon's 108; the gradient runs over those as CSS runs it.
    expect(house).toContain(`android:scaleX="${72 / LOGO.box}"`);
    const tile = app("res/drawable/launcher_tile.xml");
    const at = (name: string) => Number(new RegExp(`android:${name}="([^"]*)"`).exec(tile)![1]);
    const angle = (LOGO.gradient.angle * Math.PI) / 180;
    const half = (72 * (Math.abs(Math.sin(angle)) + Math.abs(Math.cos(angle)))) / 2;
    expect(at("startX")).toBeCloseTo(54 - Math.sin(angle) * half, 1);
    expect(at("startY")).toBeCloseTo(54 + Math.cos(angle) * half, 1);
    expect(at("endX")).toBeCloseTo(54 + Math.sin(angle) * half, 1);
    expect(at("endY")).toBeCloseTo(54 - Math.cos(angle) * half, 1);
    expect(tile.toLowerCase()).toContain(`startcolor="${LOGO.gradient.from}"`);
    expect(tile.toLowerCase()).toContain(`endcolor="${LOGO.gradient.to}"`);
  });
});

// What the app tells the page about its listening (lib/voiceAssist).
describe("the Android app's voice", () => {
  const page = readFileSync("src/lib/voiceAssist.ts", "utf8");

  it("is dispatched under the name the page listens for", () => {
    expect(page).toContain('addEventListener("frame14-app"');
    expect(java("MainActivity")).toContain("new CustomEvent('frame14-app'");
  });

  it("sends every kind of message the page takes, and no other", () => {
    const [, taken] = /function onApp\(([\s\S]*?)\n}/.exec(page)!;
    const takes = [...taken.matchAll(/case "(\w+)":/g)].map((m) => m[1]);
    const sends = [...java("Voice").matchAll(/\bmessage\("(\w+)"\)/g)].map((m) => m[1]);
    expect([...new Set(sends)].sort()).toEqual(takes.sort());
  });
});
