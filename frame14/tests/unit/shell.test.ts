import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  appLoaded,
  checkShell,
  freshUrl,
  leave,
  reloadFresh,
  retryFromServer,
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
    expect(went).toHaveBeenCalledWith("/fresh/climate");
    window.history.replaceState(null, "", "/");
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
    expect(went).toHaveBeenCalledWith("/fresh/home");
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
    expect(went).toHaveBeenCalledWith("/fresh/lights");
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
