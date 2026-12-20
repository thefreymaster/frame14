import { useSyncExternalStore } from "react";

const STORAGE_KEY = "device-mode";

export type DeviceMode = "controller" | "frame";

/**
 * A phone or an Android device by its user agent — the kitchen frame (an
 * Android tablet in Fully Kiosk) is one. Decides the first-visit device mode,
 * and keeps those devices out of useDesktop.
 */
export function isMobileUserAgent(): boolean {
  return /Mobi|Android/i.test(navigator.userAgent);
}

/**
 * Whether the page behind a modal may be blurred here (0.150.0): anything but
 * Android — an iPhone, an iPad, and every desktop browser, Chrome, Edge and
 * Firefox as well as Safari (0.149.0 had Safari's engine alone; the user:
 * "Can we have the blur behind dialogs and drawers on desktop chrome also?
 * Exclude android"). The frame, an Android tablet in Fully Kiosk, recomputed a
 * full-screen backdrop-filter on every frame of a drawer's slide (0.135.1),
 * so no Android device gets it, a phone neither.
 */
export function blursModalBackdrop(userAgent = navigator.userAgent): boolean {
  return !/Android/i.test(userAgent);
}

const ADVANCED_KEY = "advanced-settings";

/**
 * lib/keptScreen's key: the Home screen kept for the next launch (0.186.0),
 * which a launch from the icon shows until the app takes its place.
 */
const KEPT_SCREEN_KEY = "kept-screen";

/**
 * A change of mode or of Advanced changes what Home's header holds (the
 * chat, refresh and power buttons), so the screen kept from before it is
 * dropped: the next launch would show the old header for the moment until
 * the app takes over — Advanced looking as if it had been lost on the load
 * (0.189.1, the user: "Advanced mode should persist on loads"; it was kept
 * all along). Home keeps a new one once it is up.
 */
function forgetKeptScreen() {
  try {
    localStorage.removeItem(KEPT_SCREEN_KEY);
  } catch {
    // No storage: nothing kept either.
  }
}

/**
 * Settings' Advanced switch (0.189.0), this device's alone: off by default,
 * and while it is off the device is a plain remote — Settings keeps only
 * this device's own cards (no Frame / Remote switch, no Views or Display
 * tab, no Software or Navigation card, no test notification, no one else on
 * the Account card), the header has no chat, refresh or power button, and
 * the connection menu says only the status. On, everything is as it was.
 *
 * A device already set up as a frame (the kitchen tablet) counts as
 * Advanced until it is turned off there, so an update changes nothing on a
 * frame (the user's choice). Kept as "on" / "off" once the switch is used —
 * in localStorage, so it holds through every reload and launch.
 */
export function getAdvanced(): boolean {
  const kept = localStorage.getItem(ADVANCED_KEY);
  if (kept === "on") return true;
  if (kept === "off") return false;
  return localStorage.getItem(STORAGE_KEY) === "frame";
}

export function getDeviceMode(): DeviceMode {
  // Not Advanced: a remote (the user: "Default to remote"), and the switch
  // that would make it a frame is hidden.
  if (!getAdvanced()) {
    if (localStorage.getItem(STORAGE_KEY) !== "controller") {
      localStorage.setItem(STORAGE_KEY, "controller");
    }
    return "controller";
  }
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === "controller" || stored === "frame") return stored;

  // Auto-detect on first visit
  const mode: DeviceMode = isMobileUserAgent() ? "controller" : "frame";
  localStorage.setItem(STORAGE_KEY, mode);
  return mode;
}

const listeners = new Set<() => void>();

/** Calls `cb` whenever /control switches this device's mode or its Advanced switch. */
export function subscribeDeviceMode(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function setDeviceMode(mode: DeviceMode) {
  // A frame Advanced by being one stays Advanced as it becomes a remote: the
  // switch is only reachable from Advanced, and turning it off is the
  // Advanced switch's.
  if (localStorage.getItem(ADVANCED_KEY) == null && getAdvanced()) {
    localStorage.setItem(ADVANCED_KEY, "on");
  }
  if (localStorage.getItem(STORAGE_KEY) !== mode) forgetKeptScreen();
  localStorage.setItem(STORAGE_KEY, mode);
  listeners.forEach((cb) => cb());
}

/**
 * Turns Settings' Advanced switch on or off here. Off makes a frame a
 * remote: kept so, it stays one if Advanced is turned on again.
 */
export function setAdvanced(on: boolean) {
  if (getAdvanced() !== on) forgetKeptScreen();
  localStorage.setItem(ADVANCED_KEY, on ? "on" : "off");
  if (!on) localStorage.setItem(STORAGE_KEY, "controller");
  listeners.forEach((cb) => cb());
}

/** This device's mode, re-rendering when /control switches it. */
export function useDeviceMode(): DeviceMode {
  return useSyncExternalStore(subscribeDeviceMode, getDeviceMode, getDeviceMode);
}

/** Settings' Advanced switch on this device, re-rendering when it changes. */
export function useAdvanced(): boolean {
  return useSyncExternalStore(subscribeDeviceMode, getAdvanced, getAdvanced);
}
