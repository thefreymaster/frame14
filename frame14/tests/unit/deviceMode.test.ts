import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getAdvanced,
  getDeviceMode,
  blursModalBackdrop,
  isMobileUserAgent,
  setAdvanced,
  setDeviceMode,
  useAdvanced,
  useDeviceMode,
} from "../../src/lib/deviceMode";

const DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/141.0 Safari/537.36";
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
const TABLET = "Mozilla/5.0 (Linux; Android 14; NXTPAPER 14) AppleWebKit/537.36 Chrome/129.0 Safari/537.36";

function userAgent(value: string) {
  Object.defineProperty(navigator, "userAgent", { value, configurable: true });
}

afterEach(() => {
  userAgent(DESKTOP);
});

describe("isMobileUserAgent", () => {
  it("is a phone or any Android device", () => {
    userAgent(DESKTOP);
    expect(isMobileUserAgent()).toBe(false);
    userAgent(PHONE);
    expect(isMobileUserAgent()).toBe(true);
    userAgent(TABLET);
    expect(isMobileUserAgent()).toBe(true);
  });
});

describe("getDeviceMode", () => {
  // 0.189.0, the user: "Default to remote" — without Settings' Advanced
  // switch, which a new device hasn't turned on.
  it("is a remote on a new device, a desktop's too, and remembers it", () => {
    for (const agent of [DESKTOP, PHONE, TABLET]) {
      localStorage.clear();
      userAgent(agent);
      expect(getDeviceMode(), agent).toBe("controller");
      expect(localStorage.getItem("device-mode")).toBe("controller");
      expect(getAdvanced()).toBe(false);
    }
  });

  describe("with Advanced on", () => {
    beforeEach(() => localStorage.setItem("advanced-settings", "on"));

    it("picks a mode from the user agent on the first visit and remembers it", () => {
      userAgent(PHONE);
      expect(getDeviceMode()).toBe("controller");
      expect(localStorage.getItem("device-mode")).toBe("controller");
      userAgent(DESKTOP);
      expect(getDeviceMode()).toBe("controller");
    });

    it("a desktop is a frame", () => {
      userAgent(DESKTOP);
      expect(getDeviceMode()).toBe("frame");
    });

    it("ignores a stored value that isn't a mode", () => {
      localStorage.setItem("device-mode", "toaster");
      userAgent(DESKTOP);
      expect(getDeviceMode()).toBe("frame");
    });
  });
});

// Settings' Advanced switch (0.189.0): off by default; a device already a
// frame (the kitchen tablet) counts as on until it is turned off there.
describe("getAdvanced", () => {
  it("is off on a new device and on a remote that never turned it on", () => {
    expect(getAdvanced()).toBe(false);
    localStorage.setItem("device-mode", "controller");
    expect(getAdvanced()).toBe(false);
  });

  it("is on for a device kept as a frame, which stays a frame", () => {
    localStorage.setItem("device-mode", "frame");
    expect(getAdvanced()).toBe(true);
    userAgent(TABLET);
    expect(getDeviceMode()).toBe("frame");
  });

  it("is what the switch kept, once it has been used", () => {
    localStorage.setItem("device-mode", "frame");
    localStorage.setItem("advanced-settings", "off");
    expect(getAdvanced()).toBe(false);
    // Not Advanced: a remote, whatever was kept.
    expect(getDeviceMode()).toBe("controller");
    localStorage.setItem("advanced-settings", "on");
    expect(getAdvanced()).toBe(true);
  });

  it("turned off makes a frame a remote, and it stays one when turned on again", () => {
    localStorage.setItem("device-mode", "frame");
    setAdvanced(false);
    expect(localStorage.getItem("advanced-settings")).toBe("off");
    expect(getDeviceMode()).toBe("controller");
    setAdvanced(true);
    expect(getAdvanced()).toBe(true);
    expect(getDeviceMode()).toBe("controller");
  });

  it("stays on for a frame switched to a remote", () => {
    localStorage.setItem("device-mode", "frame");
    setDeviceMode("controller");
    expect(getAdvanced()).toBe(true);
    expect(getDeviceMode()).toBe("controller");
    expect(localStorage.getItem("advanced-settings")).toBe("on");
  });

  // 0.189.1, the user: "Advanced mode should persist on loads". It was kept
  // all along; a launch from the icon showed Home's screen kept from before
  // the change — its header without the chat, refresh and power buttons —
  // until the app took over.
  it("is kept through a reload, as it was set", async () => {
    setAdvanced(true);
    vi.resetModules();
    const fresh = await import("../../src/lib/deviceMode");
    expect(fresh.getAdvanced()).toBe(true);
    fresh.setAdvanced(false);
    vi.resetModules();
    expect((await import("../../src/lib/deviceMode")).getAdvanced()).toBe(false);
  });

  it("drops the Home screen kept for the next launch when it changes, and only then", () => {
    localStorage.setItem("kept-screen", "{}");
    setAdvanced(false);
    expect(localStorage.getItem("kept-screen")).toBe("{}");
    setAdvanced(true);
    expect(localStorage.getItem("kept-screen")).toBeNull();
    localStorage.setItem("kept-screen", "{}");
    setAdvanced(true);
    expect(localStorage.getItem("kept-screen")).toBe("{}");
    // And a change of mode, which changes the header too.
    setDeviceMode("frame");
    expect(localStorage.getItem("kept-screen")).toBeNull();
    localStorage.setItem("kept-screen", "{}");
    setDeviceMode("frame");
    expect(localStorage.getItem("kept-screen")).toBe("{}");
  });
});

describe("useAdvanced", () => {
  it("re-renders when the switch is turned", () => {
    const { result } = renderHook(() => useAdvanced());
    expect(result.current).toBe(false);
    act(() => setAdvanced(true));
    expect(result.current).toBe(true);
    act(() => setAdvanced(false));
    expect(result.current).toBe(false);
  });
});

describe("useDeviceMode", () => {
  it("re-renders when the mode is switched", () => {
    localStorage.setItem("advanced-settings", "on");
    userAgent(DESKTOP);
    const { result } = renderHook(() => useDeviceMode());
    expect(result.current).toBe("frame");
    act(() => setDeviceMode("controller"));
    expect(result.current).toBe("controller");
    expect(localStorage.getItem("device-mode")).toBe("controller");
  });
});

describe("blursModalBackdrop (0.150.0: everywhere but Android)", () => {
  const AGENTS = {
    iPhoneSafari: PHONE,
    iPhoneHomeScreen: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
    iPhoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/141.0 Mobile/15E148 Safari/604.1",
    iPad: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
    macChrome: DESKTOP,
    macEdge: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36 Edg/141.0",
    macFirefox: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:144.0) Gecko/20100101 Firefox/144.0",
    windowsChrome: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36",
    linuxChrome: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36",
    frame: TABLET,
    fullyKiosk: "Mozilla/5.0 (Linux; Android 14; NXTPAPER 14 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/129.0 Safari/537.36",
    androidPhone: "Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36",
    androidFirefox: "Mozilla/5.0 (Android 15; Mobile; rv:144.0) Gecko/144.0 Firefox/144.0",
  };

  it("is every browser on an iPhone or iPad, and every desktop browser", () => {
    for (const name of [
      "iPhoneSafari",
      "iPhoneHomeScreen",
      "iPhoneChrome",
      "iPad",
      "macChrome",
      "macEdge",
      "macFirefox",
      "windowsChrome",
      "linuxChrome",
    ] as const) {
      expect(blursModalBackdrop(AGENTS[name]), name).toBe(true);
    }
  });

  it("is never anything on Android — the frame least of all", () => {
    for (const name of ["frame", "fullyKiosk", "androidPhone", "androidFirefox"] as const) {
      expect(blursModalBackdrop(AGENTS[name]), name).toBe(false);
    }
  });
});
