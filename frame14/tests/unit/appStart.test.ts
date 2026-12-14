import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NO_FRAME_MS, startApp } from "../../src/lib/appStart";

// When the app's own chunk is asked for (0.186.0): at once — or, with a kept
// screen up, only once that screen has been painted. A window whose frames
// the test hands out.
function frames() {
  const callbacks: FrameRequestCallback[] = [];
  return {
    win: {
      requestAnimationFrame: (fn: FrameRequestCallback) => callbacks.push(fn),
      setTimeout: ((fn: () => void, ms?: number) => setTimeout(fn, ms)) as typeof window.setTimeout,
      clearTimeout: ((id: number) => clearTimeout(id)) as typeof window.clearTimeout,
    },
    /** The browser's next frame: its callbacks run, then it is painted. */
    frame: () => callbacks.splice(0).forEach((fn) => fn(performance.now())),
  };
}

describe("asking for the app", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("is at once on a launch with no kept screen", () => {
    const load = vi.fn();
    const { win } = frames();
    startApp(false, load, win);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("waits, with a kept screen up, until a frame has been drawn", () => {
    const load = vi.fn();
    const { win, frame } = frames();
    startApp(true, load, win);
    expect(load).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(load).not.toHaveBeenCalled();
    // The frame's callbacks run before it is painted: not yet.
    frame();
    expect(load).not.toHaveBeenCalled();
    // The task after it: the kept screen is on the glass.
    vi.advanceTimersByTime(1);
    expect(load).toHaveBeenCalledTimes(1);
    // Once: the timer for a page with no frames is gone.
    vi.advanceTimersByTime(NO_FRAME_MS * 4);
    frame();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("doesn't wait for ever on a page that is given no frames", () => {
    const load = vi.fn();
    const { win, frame } = frames();
    startApp(true, load, win);
    vi.advanceTimersByTime(NO_FRAME_MS - 1);
    expect(load).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(load).toHaveBeenCalledTimes(1);
    // A frame that comes after all changes nothing.
    frame();
    vi.advanceTimersByTime(50);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
