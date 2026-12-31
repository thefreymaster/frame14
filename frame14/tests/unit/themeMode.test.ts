import { afterEach, describe, expect, it, vi } from "vitest";

// The socket as lib/themeMode sees it: its handlers kept to be fired by hand,
// its emits recorded.
const sock = vi.hoisted(() => ({
  handlers: new Map<string, (value: unknown) => void>(),
  emit: vi.fn(),
}));
vi.mock("../../src/lib/socket", () => ({
  socket: {
    on: (event: string, fn: (value: unknown) => void) => sock.handlers.set(event, fn),
    emit: sock.emit,
  },
}));

// The system's light / dark setting, and the change listener the module adds.
const system = { dark: false, onChange: null as null | (() => void) };
const originalMatchMedia = window.matchMedia;
function stubSystem(dark: boolean) {
  system.dark = dark;
  window.matchMedia = vi.fn((query: string) => ({
    matches: query === "(prefers-color-scheme: dark)" && system.dark,
    media: query,
    addEventListener: (_: string, fn: () => void) => {
      system.onChange = fn;
    },
    removeEventListener: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

// A fresh module each time, as a page load: it reads localStorage, the
// device's mode and the system as it loads. lib/deviceMode comes from the same
// fresh registry, so its switch reaches this module.
async function load(mode: "frame" | "controller" = "frame") {
  localStorage.setItem("device-mode", mode);
  vi.resetModules();
  sock.handlers.clear();
  const theme = await import("../../src/lib/themeMode");
  const device = await import("../../src/lib/deviceMode");
  return { ...theme, setDeviceMode: device.setDeviceMode };
}

const html = document.documentElement;

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  system.onChange = null;
  sock.emit.mockClear();
});

describe("the theme mode", () => {
  it("auto follows the daylight window, bright and dark are themselves", async () => {
    stubSystem(true);
    const { computeEffectiveMode } = await load();
    expect(computeEffectiveMode("auto", new Date(2026, 10, 3, 12))).toBe("bright");
    expect(computeEffectiveMode("auto", new Date(2026, 10, 3, 22))).toBe("dark");
    expect(computeEffectiveMode("bright")).toBe("bright");
    expect(computeEffectiveMode("dark")).toBe("dark");
    expect(computeEffectiveMode("device")).toBe("dark");
  });

  it("device follows the system's setting, and its changes live", async () => {
    stubSystem(true);
    localStorage.setItem("theme-mode-preference", "device");
    const { getTheme, subscribeTheme } = await load("frame");
    expect(getTheme()).toMatchObject({ frames: { preference: "device" }, effectiveMode: "dark" });
    expect(html.dataset.themeMode).toBe("dark");
    expect(html.classList.contains("dark")).toBe(true);
    const listener = vi.fn();
    subscribeTheme(listener);
    system.dark = false;
    system.onChange?.();
    expect(getTheme().effectiveMode).toBe("bright");
    expect(html.dataset.themeMode).toBe("bright");
    expect(html.classList.contains("dark")).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe("the frames' theme", () => {
  it("is a frame's: saved, worn and sent to the other panels", async () => {
    stubSystem(false);
    const { getTheme, setThemePreference, setThemePalette } = await load("frame");
    // Until one is picked: Dark, and Apple Home (0.189.0; Embossed from
    // 0.176.0, Gray before).
    expect(getTheme()).toMatchObject({ own: false, frames: { preference: "dark", palette: "apple" } });
    expect(html.dataset.palette).toBe("apple");
    setThemePreference("bright");
    setThemePalette("outlines");
    expect(localStorage.getItem("theme-mode-preference")).toBe("bright");
    expect(localStorage.getItem("theme-palette")).toBe("outlines");
    expect(sock.emit).toHaveBeenCalledWith("theme_mode", "bright");
    expect(sock.emit).toHaveBeenCalledWith("theme_palette", "outlines");
    expect(html.dataset.themeMode).toBe("bright");
    expect(html.dataset.palette).toBe("outlines");
  });

  it("comes from the server and the other panels without being sent back", async () => {
    stubSystem(false);
    const { getTheme } = await load("frame");
    sock.handlers.get("current_theme_mode")?.("bright");
    sock.handlers.get("current_theme_palette")?.("embossed");
    expect(getTheme()).toMatchObject({ frames: { preference: "bright", palette: "embossed" }, palette: "embossed" });
    sock.handlers.get("theme_palette")?.("outlines");
    expect(html.dataset.palette).toBe("outlines");
    expect(sock.emit).not.toHaveBeenCalled();
  });

  it("wears Outlines like any palette: stored, sent, and on <html> (0.166.0)", async () => {
    stubSystem(false);
    localStorage.setItem("theme-palette", "outlines");
    const { getTheme, setThemePalette } = await load("frame");
    expect(getTheme().frames.palette).toBe("outlines");
    expect(html.dataset.palette).toBe("outlines");
    sock.handlers.get("theme_palette")?.("gray");
    expect(html.dataset.palette).toBe("gray");
    setThemePalette("outlines");
    expect(sock.emit).toHaveBeenCalledWith("theme_palette", "outlines");
    expect(localStorage.getItem("theme-palette")).toBe("outlines");
    expect(html.dataset.palette).toBe("outlines");
  });

  it("wears Embossed like any palette: stored, sent, and on <html> (0.168.0)", async () => {
    stubSystem(false);
    localStorage.setItem("theme-palette", "embossed");
    const { getTheme, setThemePalette } = await load("frame");
    expect(getTheme().frames.palette).toBe("embossed");
    expect(html.dataset.palette).toBe("embossed");
    sock.handlers.get("theme_palette")?.("gray");
    expect(html.dataset.palette).toBe("gray");
    setThemePalette("embossed");
    expect(sock.emit).toHaveBeenCalledWith("theme_palette", "embossed");
    expect(localStorage.getItem("theme-palette")).toBe("embossed");
    expect(html.dataset.palette).toBe("embossed");
  });

  it("wears Apple Home like any palette: stored, sent, and on <html>, a frame's and a remote's own (0.188.0)", async () => {
    stubSystem(false);
    localStorage.setItem("theme-palette", "apple");
    const { getTheme, setThemePalette, setLocalThemePalette } = await load("frame");
    expect(getTheme().frames.palette).toBe("apple");
    expect(html.dataset.palette).toBe("apple");
    sock.handlers.get("theme_palette")?.("gray");
    expect(html.dataset.palette).toBe("gray");
    setThemePalette("apple");
    expect(sock.emit).toHaveBeenCalledWith("theme_palette", "apple");
    expect(localStorage.getItem("theme-palette")).toBe("apple");
    expect(html.dataset.palette).toBe("apple");
    // A remote's own, kept on it and never sent.
    const sent = sock.emit.mock.calls.length;
    setLocalThemePalette("gray");
    setLocalThemePalette("apple");
    expect(localStorage.getItem("local-theme-palette")).toBe("apple");
    expect(getTheme().local.palette).toBe("apple");
    expect(sock.emit.mock.calls.length).toBe(sent);
  });

  // 0.189.0, the user: "Make color theme default to Apple home theme"
  // (Embossed from 0.176.0). Going forward: what was picked before is kept,
  // Gray too.
  it("is Apple Home until a palette is picked, and a Gray that was picked stays Gray", async () => {
    stubSystem(false);
    const fresh = await load("frame");
    expect(fresh.getTheme().frames.palette).toBe("apple");
    // The add-on's word for the frames wins, whatever the default: it kept Gray.
    sock.handlers.get("current_theme_palette")?.("gray");
    expect(html.dataset.palette).toBe("gray");
    expect(localStorage.getItem("theme-palette")).toBe("gray");
    // And that is what the frame opens in next time, before the add-on answers.
    const again = await load("frame");
    expect(again.getTheme().frames.palette).toBe("gray");
    expect(html.dataset.palette).toBe("gray");
    // A remote that picked Gray keeps it too.
    localStorage.clear();
    localStorage.setItem("local-theme-palette", "gray");
    const remote = await load("controller");
    expect(remote.getTheme().local.palette).toBe("gray");
    expect(html.dataset.palette).toBe("gray");
  });

  it("puts a device that wore Sand, a palette until 0.169.0, back in Gray", async () => {
    stubSystem(false);
    // A frame: the frames' stored palette, and one the server still sends.
    localStorage.setItem("theme-palette", "sand");
    const frame = await load("frame");
    expect(frame.getTheme().frames.palette).toBe("gray");
    expect(html.dataset.palette).toBe("gray");
    sock.handlers.get("current_theme_palette")?.("sand");
    expect(html.dataset.palette).toBe("gray");
    // A remote: its own stored palette.
    localStorage.clear();
    localStorage.setItem("local-theme-mode", "dark");
    localStorage.setItem("local-theme-palette", "sand");
    const remote = await load("controller");
    expect(remote.getTheme().local.palette).toBe("gray");
    expect(html.dataset.palette).toBe("gray");
    // Not the default, which is for a device that kept nothing: a device
    // that wore Sand has been in Gray since, and a new default doesn't move it.
  });

  it("puts a device that wore Slate, a palette no more, back in Gray", async () => {
    stubSystem(false);
    localStorage.setItem("theme-palette", "slate");
    const frame = await load("frame");
    expect(frame.getTheme().frames.palette).toBe("gray");
    expect(html.dataset.palette).toBe("gray");
    sock.handlers.get("current_theme_palette")?.("slate");
    expect(html.dataset.palette).toBe("gray");
    localStorage.clear();
    localStorage.setItem("local-theme-mode", "dark");
    localStorage.setItem("local-theme-palette", "slate");
    const remote = await load("controller");
    expect(remote.getTheme().local.palette).toBe("gray");
    expect(html.dataset.palette).toBe("gray");
  });

  it("wears the skins, kept and sent", async () => {
    stubSystem(false);
    const { setThemePalette } = await load("frame");
    for (const palette of ["jurassic", "skynet"] as const) {
      setThemePalette(palette);
      expect(html.dataset.palette).toBe(palette);
      expect(localStorage.getItem("theme-palette")).toBe(palette);
      expect(sock.emit).toHaveBeenCalledWith("theme_palette", palette);
    }
  });

  it("ignores what isn't a mode or a palette, stored or sent", async () => {
    stubSystem(false);
    localStorage.setItem("theme-mode-preference", "sepia");
    localStorage.setItem("theme-palette", "neon");
    const { getTheme, setThemePalette } = await load("frame");
    expect(getTheme().frames).toEqual({ preference: "dark", palette: "gray" });
    sock.handlers.get("theme_mode")?.("sepia");
    setThemePalette("neon" as never);
    expect(getTheme().frames).toEqual({ preference: "dark", palette: "gray" });
  });
});

describe("a remote's own theme (0.148.0)", () => {
  it("is the one a remote wears; the frames' changes it keeps but doesn't wear", async () => {
    stubSystem(false);
    localStorage.setItem("local-theme-mode", "dark");
    localStorage.setItem("local-theme-palette", "gray");
    const { getTheme, setThemePalette, setLocalThemePalette, setLocalThemePreference } = await load("controller");
    expect(getTheme().own).toBe(true);
    // The frames' theme, from the Display card or the server: kept, sent, not worn.
    setThemePalette("outlines");
    sock.handlers.get("current_theme_mode")?.("bright");
    expect(sock.emit).toHaveBeenCalledWith("theme_palette", "outlines");
    expect(getTheme().frames).toEqual({ preference: "bright", palette: "outlines" });
    expect(html.dataset.palette).toBe("gray");
    expect(html.dataset.themeMode).toBe("dark");
    // Its own: worn, kept here, sent nowhere.
    sock.emit.mockClear();
    setLocalThemePalette("embossed");
    setLocalThemePreference("bright");
    expect(html.dataset.palette).toBe("embossed");
    expect(html.dataset.themeMode).toBe("bright");
    expect(localStorage.getItem("local-theme-palette")).toBe("embossed");
    expect(localStorage.getItem("local-theme-mode")).toBe("bright");
    expect(sock.emit).not.toHaveBeenCalled();
  });

  it("starts as what a device from before showed, and a new one's follows its system", async () => {
    stubSystem(true);
    localStorage.setItem("theme-mode-preference", "auto");
    localStorage.setItem("theme-palette", "outlines");
    const before = await load("controller");
    expect(before.getTheme().local).toEqual({ preference: "auto", palette: "outlines" });
    expect(localStorage.getItem("local-theme-mode")).toBe("auto");
    expect(localStorage.getItem("local-theme-palette")).toBe("outlines");

    localStorage.clear();
    const fresh = await load("controller");
    // A new device: its system's mode, in the default palette (Apple Home,
    // 0.189.0).
    expect(fresh.getTheme().local).toEqual({ preference: "device", palette: "apple" });
    expect(fresh.getTheme().effectiveMode).toBe("dark");
    expect(localStorage.getItem("local-theme-palette")).toBe("apple");
    // Saved, so the frames' theme arriving later doesn't become it.
    sock.handlers.get("current_theme_palette")?.("outlines");
    expect(fresh.getTheme().local.palette).toBe("apple");
  });

  it("is worn from the moment the device becomes a remote, and the frames' when it's a frame again", async () => {
    stubSystem(false);
    localStorage.setItem("local-theme-mode", "bright");
    localStorage.setItem("local-theme-palette", "embossed");
    localStorage.setItem("theme-mode-preference", "dark");
    localStorage.setItem("theme-palette", "outlines");
    const { getTheme, setDeviceMode } = await load("frame");
    expect(html.dataset.palette).toBe("outlines");
    setDeviceMode("controller");
    expect(getTheme().own).toBe(true);
    expect(html.dataset.palette).toBe("embossed");
    expect(html.dataset.themeMode).toBe("bright");
    setDeviceMode("frame");
    expect(html.dataset.palette).toBe("outlines");
    expect(html.dataset.themeMode).toBe("dark");
  });
});

// 0.177.0, the user: "Add a small transition for when the app changes from
// dark mode to light mode and vice versa". lib/themeTransition's crossfade:
// a view transition, stubbed here (jsdom has none) to keep its callback.
describe("turning from one mode to the other", () => {
  const pending: (() => void)[] = [];
  const start = vi.fn((callback: () => void) => {
    pending.push(callback);
    return {} as ViewTransition;
  });

  afterEach(() => {
    delete (document as { startViewTransition?: unknown }).startViewTransition;
    pending.length = 0;
    start.mockClear();
  });

  it("crossfades into the other mode, and shows nothing of it until the old page's picture is taken", async () => {
    stubSystem(false);
    const { getTheme, setThemePreference, setThemePalette, subscribeTheme } = await load("frame");
    Object.defineProperty(document, "startViewTransition", { value: start, configurable: true });
    const listener = vi.fn();
    subscribeTheme(listener);
    expect(html.dataset.themeMode).toBe("dark");

    setThemePreference("bright");
    expect(start).toHaveBeenCalledTimes(1);
    // Kept and sent at once, so what comes next builds on it…
    expect(getTheme().effectiveMode).toBe("bright");
    expect(localStorage.getItem("theme-mode-preference")).toBe("bright");
    expect(sock.emit).toHaveBeenCalledWith("theme_mode", "bright");
    // …but the page is as it was until the browser has its picture of it.
    expect(html.dataset.themeMode).toBe("dark");
    expect(html.classList.contains("dark")).toBe(true);
    expect(listener).not.toHaveBeenCalled();
    pending.splice(0).forEach((run) => run());
    expect(html.dataset.themeMode).toBe("bright");
    expect(html.classList.contains("dark")).toBe(false);
    // Written "only light"; read back in the property's own order, as a
    // browser's CSSOM serialises it (jsdom 31's CSS engine).
    expect(html.style.colorScheme).toBe("light only");
    expect(listener).toHaveBeenCalledTimes(1);

    // A palette alone: no crossfade, the change at once.
    setThemePalette("outlines");
    expect(start).toHaveBeenCalledTimes(1);
    expect(html.dataset.palette).toBe("outlines");
  });

  it("crossfades whatever turns it: the system's own switch, another frame's word", async () => {
    stubSystem(false);
    localStorage.setItem("theme-mode-preference", "device");
    const { getTheme } = await load("frame");
    Object.defineProperty(document, "startViewTransition", { value: start, configurable: true });
    expect(getTheme().effectiveMode).toBe("bright");

    // The system turns dark.
    system.dark = true;
    system.onChange?.();
    expect(start).toHaveBeenCalledTimes(1);
    pending.splice(0).forEach((run) => run());
    expect(html.dataset.themeMode).toBe("dark");

    // Another frame picks Bright.
    sock.handlers.get("theme_mode")?.("bright");
    expect(start).toHaveBeenCalledTimes(2);
    pending.splice(0).forEach((run) => run());
    expect(html.dataset.themeMode).toBe("bright");
  });
});
