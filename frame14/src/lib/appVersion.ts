import { useSyncExternalStore } from "react";
import { socket } from "./socket";
import { reloadFresh, watchShell, type ReloadReason } from "./shell";
import { toaster } from "../components/ui/toaster";

/**
 * Whether this page is the version the add-on has installed. The bundle
 * knows the version it was built as; the server says which one is installed
 * (/api). They differ once the add-on updates under an open page: the server
 * restarts, the socket reconnects, and the page is still the old one. A
 * phone's home-screen app keeps that old page until it's closed out, so the
 * page reloads itself into the new one — every device, without asking
 * (0.172.0, the user: "remove the auto refresh toggle, just make it default
 * to always refresh a device on a new install"; until then a switch on
 * /control's Updates card, off unless turned on, chose between that and
 * being asked). Once per version: a reload that somehow still comes up old
 * falls back to asking — a toast with a Refresh button, once per version,
 * and an Update button beside the status on /control — rather than
 * reloading forever.
 *
 * It checks on every socket connect (the first, and each one after a
 * restart) and when the page comes back into view.
 */

/** The version this page was built as. */
export const RUNNING_VERSION = __APP_VERSION__;

let installed = "";
let toasted = "";
const listeners = new Set<() => void>();

/**
 * Load the page again — from the server (lib/shell's /fresh, 0.186.0): the
 * service worker answers an ordinary reload with the page it has kept, which
 * after an update is the old one. A tap's: never refused.
 */
export function reloadApp() {
  reloadFresh("tap");
}

/**
 * The app reloading itself — for a new version, the server's restart,
 * another device's Refresh. False when it has done so MAX_STEPS times in a
 * row already (lib/shell, 0.187.3): the page stays as it is.
 */
export function autoReload(why: Exclude<ReloadReason, "tap">): boolean {
  return reloadFresh(why);
}

const outdated = (version: string) =>
  version !== "" && RUNNING_VERSION !== "" && version !== RUNNING_VERSION;

// The version this tab last reloaded itself for. Session storage survives
// the reload and nothing else, which is exactly the loop guard's scope.
const REFRESHED_KEY = "auto-refreshed-for";

function refreshedFor(): string {
  try {
    return sessionStorage.getItem(REFRESHED_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Reload for `version` now, unless this tab already did. */
function autoRefresh(version: string): boolean {
  if (refreshedFor() === version) return false;
  try {
    sessionStorage.setItem(REFRESHED_KEY, version);
  } catch {
    return false; // Without the guard, don't risk the loop.
  }
  // Refused after too many in a row (lib/shell): the toast asks instead.
  return autoReload("version");
}

async function check() {
  let version: unknown;
  try {
    const res = await fetch("/api", { cache: "no-store" });
    version = (await res.json()).version;
  } catch {
    return; // Offline: the next connect checks again.
  }
  if (typeof version !== "string" || version === installed) return;
  installed = version;
  listeners.forEach((l) => l());

  if (!outdated(version) || autoRefresh(version)) return;
  if (toasted !== version) {
    toasted = version;
    toaster.create({
      id: "app-update",
      type: "info",
      title: "New version available",
      description: `Frame14 ${version} is installed. Refresh to update from ${RUNNING_VERSION}.`,
      duration: Infinity,
      closable: true,
      action: { label: "Refresh", onClick: reloadApp },
    });
  }
}

socket.on("connect", check);
if (socket.connected) check();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") check();
});
// And when the service worker finds the server's page isn't the one it had
// kept (0.186.0): a new build is installed, whatever the socket has said yet.
watchShell(() => void check());

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * The running and installed versions, and whether they differ. `installed`
 * is "" until the server has answered.
 */
export function useAppVersion() {
  const version = useSyncExternalStore(subscribe, () => installed);
  return {
    running: RUNNING_VERSION,
    installed: version,
    outdated: outdated(version),
  };
}
