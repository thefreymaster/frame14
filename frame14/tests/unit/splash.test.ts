import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// lib/splash reads the page as it loads (the splash, html's data-splash) and
// sets its deadline then: a fresh module per case, on fake timers.
const kept = vi.hoisted(() => ({ takeOver: vi.fn(), keepSoon: vi.fn() }));

const root = document.documentElement;
let seen: (string | undefined)[] = [];
let watcher: MutationObserver;

async function launch(splash: "up" | "pending") {
  document.body.innerHTML = '<div id="splash"></div><div id="root"></div>';
  root.dataset.splash = splash;
  seen = [];
  watcher = new MutationObserver(() => seen.push(root.dataset.splash));
  watcher.observe(root, { attributes: true, attributeFilter: ["data-splash"] });
  vi.resetModules();
  vi.doMock("../../src/lib/keptScreen", () => kept);
  return import("../../src/lib/splash");
}

/** The deadline passed, and whatever it set going played out. */
async function pastDeadline() {
  await vi.advanceTimersByTimeAsync(3000);
  await vi.advanceTimersByTimeAsync(3000);
}

describe("the launch splash at its deadline", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    kept.takeOver.mockClear();
    kept.keepSoon.mockClear();
    // jsdom has no Web Animations.
    Element.prototype.getAnimations = () => [];
  });
  afterEach(() => {
    watcher.disconnect();
    vi.useRealTimers();
    delete root.dataset.splash;
    delete (Element.prototype as Partial<Element>).getAnimations;
  });

  it("shows a launch still waiting without the logo still: the kept screen gives way, no logo, no rise", async () => {
    await launch("pending");
    await pastDeadline();
    expect(seen).not.toContain("out");
    expect(root.dataset.splash).toBeUndefined();
    expect(document.getElementById("splash")).toBeNull();
    expect(kept.takeOver).toHaveBeenCalledTimes(1);
    // Not a ready page: nothing of it is kept for the next launch.
    expect(kept.keepSoon).not.toHaveBeenCalled();
  });

  it("hands a launch with the logo up over as ever: the logo lifts and the cards rise", async () => {
    await launch("up");
    await pastDeadline();
    expect(seen).toEqual(["out", undefined]);
    expect(document.getElementById("splash")).toBeNull();
    expect(kept.takeOver).toHaveBeenCalledTimes(1);
  });

  it("shows a pending launch's page still when it is ready before the deadline", async () => {
    const splash = await launch("pending");
    splash.pageReady();
    expect(root.dataset.splash).toBeUndefined();
    await pastDeadline();
    expect(seen).not.toContain("out");
    expect(kept.takeOver).toHaveBeenCalledTimes(1);
    expect(kept.keepSoon).toHaveBeenCalledTimes(1);
  });
});
