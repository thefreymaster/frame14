// The reply's chime (lib/voiceCue): where the browser holds sound back for
// want of a tap, as after a turn the wake word began (0.184.0), the cue gives
// up rather than keep the turn — and the device's listening — waiting for ever.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("playCue", () => {
  it("ends without a sound when the browser never lets it go", async () => {
    const oscillators: unknown[] = [];
    vi.stubGlobal(
      "AudioContext",
      class {
        state = "suspended";
        currentTime = 0;
        resume = () => new Promise(() => {}); // what Chrome does without a tap
        createOscillator() {
          const o = { frequency: {}, connect: () => ({ connect: () => {} }), start() {}, stop() {} };
          oscillators.push(o);
          return o;
        }
      },
    );
    const { playCue } = await import("../../src/lib/voiceCue");
    let done = false;
    void playCue("success").then(() => (done = true));
    await vi.advanceTimersByTimeAsync(499);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
    expect(oscillators).toEqual([]);
  });

  it("plays and ends after its notes where the sound may go", async () => {
    let started = 0;
    vi.stubGlobal(
      "AudioContext",
      class {
        state = "suspended";
        currentTime = 0;
        destination = {};
        resume() {
          this.state = "running";
          return Promise.resolve();
        }
        createOscillator() {
          return { frequency: {}, connect: () => ({ connect: () => {} }), start: () => (started += 1), stop() {} };
        }
        createGain() {
          return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } };
        }
      },
    );
    const { playCue } = await import("../../src/lib/voiceCue");
    let done = false;
    void playCue("success").then(() => (done = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(started).toBeGreaterThan(0);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(done).toBe(true);
  });
});
