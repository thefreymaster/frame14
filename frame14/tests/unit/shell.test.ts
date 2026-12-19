import fs from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  appLoaded,
  checkShell,
  freshUrl,
  leave,
  MAX_STEPS,
  nextStep,
  reloadFresh,
  retryFromServer,
  RUN_MS,
  SIGNIN_AGAIN_MS,
  watchShell,
  type ShellState,
} from "../../src/lib/shell";

// The service worker, as the page asks it: it answers the check on the port
// it is handed, with what the test says the check found.
function worker(answer: ShellState | null) {
  const asked: unknown[] = [];
  return {
    asked,
    postMessage(message: unknown, transfer: Transferable[]) {
      asked.push(message);
      if (answer) (transfer[0] as MessagePort).postMessage({ state: answer });
    },
  };
}

describe("the page's own copy (0.186.0)", () => {
  let went: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    went = vi.spyOn(leave, "to").mockImplementation(() => {});
    sessionStorage.clear();
  });
  afterEach(() => {
    went.mockRestore();
    vi.useRealTimers();
  });

  it("names this page under /fresh, with what followed its path", () => {
    expect(freshUrl({ pathname: "/lights", search: "", hash: "" })).toBe("/fresh/lights");
    expect(freshUrl({ pathname: "/control/display", search: "?a=1", hash: "#x" })).toBe("/fresh/control/display?a=1#x");
    expect(freshUrl({ pathname: "/", search: "", hash: "" })).toBe("/fresh");
  });

  it("reloads through /fresh, which the service worker passes to the server", () => {
    window.history.replaceState(null, "", "/climate");
    reloadFresh();
    expect(went).toHaveBeenCalledWith("/fresh/climate?step=1&why=tap");
    window.history.replaceState(null, "", "/");
  });

  // 0.187.3: the session-storage guards didn't hold on two devices after an
  // update, and each reloaded itself through /fresh dozens of times a second.
  it("says in the address how many of its own reloads in a row this is, and why", () => {
    expect(freshUrl({ pathname: "/lights", search: "?a=1", hash: "#x" }, { step: 2, why: "version" })).toBe(
      "/fresh/lights?a=1&step=2&why=version#x",
    );
    window.history.replaceState(null, "", "/lights");
    expect(reloadFresh("version", { step: 1, why: "version" }, 500)).toBe(true);
    expect(went).toHaveBeenLastCalledWith("/fresh/lights?step=2&why=version");
    window.history.replaceState(null, "", "/");
  });

  it(`stops reloading itself after ${MAX_STEPS} in a row, whatever the reason, and leaves the page as it is`, () => {
    window.history.replaceState(null, "", "/home");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      for (const why of ["version", "signin", "chunk", "restart", "refresh"] as const) {
        expect(reloadFresh(why, { step: MAX_STEPS, why: "version" }, 200)).toBe(false);
      }
      expect(went).not.toHaveBeenCalled();
      // The step before the last is still let through.
      expect(reloadFresh("version", { step: MAX_STEPS - 1, why: "version" }, 200)).toBe(true);
      expect(went).toHaveBeenCalledWith(`/fresh/home?step=${MAX_STEPS}&why=version`);
    } finally {
      warn.mockRestore();
      window.history.replaceState(null, "", "/");
    }
  });

  it("always reloads for a tap", () => {
    window.history.replaceState(null, "", "/home");
    expect(reloadFresh("tap", { step: MAX_STEPS + 4, why: "version" }, 200)).toBe(true);
    expect(went).toHaveBeenCalledWith(`/fresh/home?step=${MAX_STEPS + 5}&why=tap`);
    window.history.replaceState(null, "", "/");
  });

  it("starts a new run from a page that has been up a while", () => {
    expect(nextStep({ step: 3, why: "version" }, RUN_MS - 1)).toBe(4);
    expect(nextStep({ step: 3, why: "version" }, RUN_MS)).toBe(1);
    expect(nextStep({ step: 0, why: null }, 10)).toBe(1);
    window.history.replaceState(null, "", "/home");
    expect(reloadFresh("version", { step: MAX_STEPS, why: "version" }, RUN_MS + 5000)).toBe(true);
    expect(went).toHaveBeenCalledWith("/fresh/home?step=1&why=version");
    window.history.replaceState(null, "", "/");
  });

  it("holds index.html's own listener to the same number of reloads in a row", () => {
    const html = fs.readFileSync("index.html", "utf8");
    expect(html).toContain(`var MAX_STEPS = ${MAX_STEPS};`);
  });

  it("asks the worker whether its page is the server's, and leaves a current one alone", async () => {
    const sw = worker("current");
    const onUpdated = vi.fn();
    await expect(checkShell(onUpdated, sw)).resolves.toBe("current");
    expect(sw.asked).toEqual([{ type: "revalidate" }]);
    expect(onUpdated).not.toHaveBeenCalled();
    expect(went).not.toHaveBeenCalled();
  });

  it("says so when a new build's page has been kept", async () => {
    const onUpdated = vi.fn();
    await expect(checkShell(onUpdated, worker("updated"))).resolves.toBe("updated");
    expect(onUpdated).toHaveBeenCalledTimes(1);
    expect(went).not.toHaveBeenCalled();
  });

  it("goes to the server for the sign-in when the session has run out, once a minute at most", async () => {
    window.history.replaceState(null, "", "/home");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T12:00:00Z"));
    await checkShell(() => {}, worker("signin"));
    expect(went).toHaveBeenCalledTimes(1);
    expect(went).toHaveBeenCalledWith("/fresh/home?step=1&why=signin");
    // Still refused a moment later (a sign-in that failed): not again yet.
    vi.setSystemTime(Date.now() + SIGNIN_AGAIN_MS - 1000);
    await checkShell(() => {}, worker("signin"));
    expect(went).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + 2000);
    await checkShell(() => {}, worker("signin"));
    expect(went).toHaveBeenCalledTimes(2);
    window.history.replaceState(null, "", "/");
  });

  it("does nothing offline, or with no worker to ask", async () => {
    const onUpdated = vi.fn();
    await expect(checkShell(onUpdated, worker("offline"))).resolves.toBe("offline");
    await expect(checkShell(onUpdated, null)).resolves.toBeNull();
    expect(onUpdated).not.toHaveBeenCalled();
    expect(went).not.toHaveBeenCalled();
  });

  it("goes to the server once for a script that couldn't be had, and again only after the app has run", () => {
    window.history.replaceState(null, "", "/lights");
    expect(retryFromServer()).toBe(true);
    expect(went).toHaveBeenCalledWith("/fresh/lights?step=1&why=chunk");
    // The server's page failed the same way: it stops there.
    expect(retryFromServer()).toBe(false);
    expect(went).toHaveBeenCalledTimes(1);
    // The app came up: a script that fails some other day is tried for again.
    appLoaded();
    expect(retryFromServer()).toBe(true);
    expect(went).toHaveBeenCalledTimes(2);
    window.history.replaceState(null, "", "/");
  });

  it("shares its one try with index.html's own listener", () => {
    // The entry's script failed first, and the page's inline listener went
    // to /fresh under this key: the app's chunk failing there is not a second go.
    sessionStorage.setItem("shell-retried", "1");
    expect(retryFromServer()).toBe(false);
    expect(went).not.toHaveBeenCalled();
  });

  it("checks as the app starts, and each time the page comes back into view", async () => {
    const asked: unknown[] = [];
    const controller = {
      postMessage(message: unknown, transfer: Transferable[]) {
        asked.push(message);
        (transfer[0] as MessagePort).postMessage({ state: "updated" });
      },
    };
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: { controller } });
    try {
      const onUpdated = vi.fn();
      watchShell(onUpdated);
      // At once: no waiting for the launch to settle.
      expect(asked).toEqual([{ type: "revalidate" }]);
      await vi.waitFor(() => expect(onUpdated).toHaveBeenCalledTimes(1));
      document.dispatchEvent(new Event("visibilitychange"));
      expect(asked).toHaveLength(2);
      await vi.waitFor(() => expect(onUpdated).toHaveBeenCalledTimes(2));
    } finally {
      delete (navigator as unknown as { serviceWorker?: unknown }).serviceWorker;
    }
  });
});
