// Listening for the wake word (0.184.0), lib/voiceAssist's side: a microphone
// opened with no tap, streamed to the server only while a listening run is up;
// the word heard opening the overlay on the same microphone; listening again
// after a turn, after a run's end at once and after a refusal later and later;
// a tap taking the microphone over; hidden, off, the connection lost. The
// socket, the recorder and the chime are fakes.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ack = (reply: unknown) => void;
type FakeRecorder = {
  opts: { onChunk: (pcm: ArrayBuffer) => void; fromTap?: boolean; onWaiting?: (w: boolean) => void };
  stopped: boolean;
  resumed: number;
  waiting: boolean;
  stop(): void;
  resume(): void;
};

const fake = vi.hoisted(() => ({
  sent: [] as { event: string; payload?: unknown; ack?: Ack }[],
  handlers: new Map<string, ((payload?: unknown) => void)[]>(),
  connected: true,
  recorders: [] as FakeRecorder[],
  waiting: false,
  micError: null as null | { code: string },
}));

vi.mock("../../src/lib/socket", () => ({
  socket: {
    get connected() {
      return fake.connected;
    },
    on(event: string, fn: (payload?: unknown) => void) {
      fake.handlers.set(event, [...(fake.handlers.get(event) ?? []), fn]);
    },
    emit(event: string, payload?: unknown, ack?: Ack) {
      fake.sent.push({ event, payload, ack });
    },
  },
}));
vi.mock("../../src/lib/voiceRecorder", () => ({
  MicError: class MicError extends Error {},
  startRecording: async (opts: FakeRecorder["opts"]) => {
    if (fake.micError) throw fake.micError;
    const recorder: FakeRecorder = {
      opts,
      stopped: false,
      resumed: 0,
      waiting: opts.fromTap === false && fake.waiting,
      stop() {
        recorder.stopped = true;
      },
      resume() {
        recorder.resumed += 1;
        if (!recorder.waiting) return;
        recorder.waiting = false;
        opts.onWaiting?.(false);
      },
    };
    fake.recorders.push(recorder);
    opts.onWaiting?.(recorder.waiting);
    return recorder;
  },
}));
vi.mock("../../src/lib/voiceCue", () => ({ playCue: async () => {} }));

type Voice = typeof import("../../src/lib/voiceAssist");
let voice: Voice;

beforeEach(async () => {
  vi.useFakeTimers();
  fake.sent = [];
  fake.handlers = new Map();
  fake.connected = true;
  fake.recorders = [];
  fake.waiting = false;
  fake.micError = null;
  vi.resetModules();
  voice = await import("../../src/lib/voiceAssist");
});

afterEach(() => {
  // The module's document listeners outlive it: leave them nothing to do.
  voice.setWakeListening(false);
  setVisibility("visible");
  vi.useRealTimers();
});

const fire = (event: string, payload?: unknown) => {
  for (const fn of fake.handlers.get(event) ?? []) fn(payload);
};
const sentOf = (event: string) => fake.sent.filter((m) => m.event === event);
const events = () => fake.sent.map((m) => m.event).filter((e) => e !== "assist:audio");
const chunk = (recorder = fake.recorders.at(-1)!) => recorder.opts.onChunk(new ArrayBuffer(2048));
const audioSent = () => sentOf("assist:audio").length;
const status = () => voice.getWakeSnapshot().status;

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

/** Turns listening on and lets the microphone open and the run be asked for. */
async function listening() {
  voice.setWakeListening(true);
  await vi.advanceTimersByTimeAsync(0);
  sentOf("assist:listen").at(-1)!.ack!({ ok: true });
}

describe("listening for the wake word", () => {
  it("opens the microphone with no tap and streams it only while a listening run is up", async () => {
    voice.setWakeListening(true);
    expect(status()).toBe("starting");
    await vi.advanceTimersByTimeAsync(0);
    expect(fake.recorders).toHaveLength(1);
    expect(fake.recorders[0].opts.fromTap).toBe(false);
    expect(sentOf("assist:listen")).toHaveLength(1);
    expect(sentOf("assist:listen")[0].payload).toEqual({ reset: true });

    sentOf("assist:listen")[0].ack!({ ok: true });
    expect(status()).toBe("listening");
    chunk();
    chunk();
    expect(audioSent()).toBe(2);
    // Nothing on the screen while it waits for the word.
    expect(voice.getVoiceSnapshot().state).toBe("idle");
  });

  it("opens the overlay on the same microphone when the word is heard, and listens again once the turn is over", async () => {
    await listening();
    fire("assist:wake", { type: "heard", wakeWord: "Hey Jarvis" });
    expect(voice.getVoiceSnapshot().state).toBe("listening");
    chunk();
    expect(audioSent()).toBe(1);

    // Speech over: its audio stops going, the microphone stays open.
    fire("assist:event", { type: "stt-vad-end" });
    expect(sentOf("assist:audio_end")).toHaveLength(1);
    expect(voice.getVoiceSnapshot().state).toBe("transcribing");
    chunk();
    expect(audioSent()).toBe(1);
    expect(fake.recorders[0].stopped).toBe(false);

    fire("assist:event", { type: "intent-end", data: { cue: "success", intent_output: { response: { speech: { plain: { speech: "Done." } } } } } });
    fire("assist:event", { type: "run-end" });
    expect(voice.getVoiceSnapshot().state).toBe("done");
    expect(sentOf("assist:listen")).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(3_000);
    expect(voice.getVoiceSnapshot().state).toBe("idle");
    // Listening again, in the same conversation.
    expect(sentOf("assist:listen")).toHaveLength(2);
    expect(sentOf("assist:listen")[1].payload).toEqual({ reset: false });
    expect(fake.recorders).toHaveLength(1);
  });

  it("listens again at once after a run's own end, and after a refusal later and later, saying why", async () => {
    await listening();
    fire("assist:wake", { type: "ended", code: "wake-word-timeout", message: "Wake word was not detected" });
    chunk();
    expect(audioSent()).toBe(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(sentOf("assist:listen")).toHaveLength(2);

    sentOf("assist:listen")[1].ack!({ ok: false, code: "no-wake-word" });
    expect(voice.getWakeSnapshot()).toEqual({
      status: "error",
      message: "The voice pipeline has no wake word. Pick one for it in Home Assistant's Voice assistants settings.",
    });
    await vi.advanceTimersByTimeAsync(1_999);
    expect(sentOf("assist:listen")).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(sentOf("assist:listen")).toHaveLength(3);

    sentOf("assist:listen")[2].ack!({ ok: true });
    fire("assist:wake", { type: "ended", code: "run-rejected", message: "No wake word engine" });
    expect(voice.getWakeSnapshot().message).toBe("Home Assistant wouldn't listen: No wake word engine");
    await vi.advanceTimersByTimeAsync(3_999);
    expect(sentOf("assist:listen")).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(sentOf("assist:listen")).toHaveLength(4);

    // Listening again clears the word of what was wrong.
    sentOf("assist:listen")[3].ack!({ ok: true });
    expect(voice.getWakeSnapshot()).toEqual({ status: "listening", message: null });
  });

  it("gives a tap's turn the microphone in place of the listening run, and listens again after it", async () => {
    await listening();
    await voice.startVoiceTurn();
    expect(events()).toEqual(["assist:listen", "assist:listen_stop", "assist:start"]);
    expect(fake.recorders).toHaveLength(1);
    expect(fake.recorders[0].resumed).toBe(1);
    chunk();
    expect(audioSent()).toBe(1);

    voice.cancelVoiceTurn();
    await vi.advanceTimersByTimeAsync(0);
    expect(sentOf("assist:listen")).toHaveLength(2);
  });

  it("puts the turn away though its chime ended before the run did", async () => {
    await listening();
    fire("assist:wake", { type: "heard" });
    fire("assist:event", { type: "stt-vad-end" });
    fire("assist:event", { type: "intent-end", data: { cue: "success" } });
    // The chime over (its promise settled) before Home Assistant's run-end.
    await vi.advanceTimersByTimeAsync(0);
    fire("assist:event", { type: "tts-end", data: { tts_output: { audioUrl: null } } });
    fire("assist:event", { type: "run-end" });
    await vi.advanceTimersByTimeAsync(2_500);
    expect(voice.getVoiceSnapshot().state).toBe("idle");
    await vi.advanceTimersByTimeAsync(1);
    expect(sentOf("assist:listen")).toHaveLength(2);
  });

  it("puts a turn Home Assistant failed away, though its run-end came after", async () => {
    await listening();
    fire("assist:wake", { type: "heard" });
    fire("assist:event", { type: "error", data: { code: "stt-no-text-recognized", message: "No text recognized" } });
    fire("assist:event", { type: "run-end" });
    expect(voice.getVoiceSnapshot().state).toBe("error");
    await vi.advanceTimersByTimeAsync(8_000);
    expect(voice.getVoiceSnapshot().state).toBe("idle");
  });

  it("puts a failed turn away by itself, and listens again", async () => {
    await listening();
    fire("assist:wake", { type: "heard" });
    fire("assist:error", { code: "no-speech" });
    expect(voice.getVoiceSnapshot()).toMatchObject({ state: "error", errorMessage: "I didn't hear anything." });
    await vi.advanceTimersByTimeAsync(7_999);
    expect(voice.getVoiceSnapshot().state).toBe("error");
    await vi.advanceTimersByTimeAsync(1);
    expect(voice.getVoiceSnapshot().state).toBe("idle");
    // Asked for within a tick, a timer of no delay is the fake clock's 1 ms.
    await vi.advanceTimersByTimeAsync(1);
    expect(sentOf("assist:listen")).toHaveLength(2);
  });

  it("stops and closes the microphone while hidden, and listens again on the screen", async () => {
    await listening();
    setVisibility("hidden");
    expect(sentOf("assist:listen_stop")).toHaveLength(1);
    expect(fake.recorders[0].stopped).toBe(true);
    expect(status()).toBe("paused");

    setVisibility("visible");
    await vi.advanceTimersByTimeAsync(0);
    expect(fake.recorders).toHaveLength(2);
    expect(sentOf("assist:listen")).toHaveLength(2);
  });

  it("stops and closes the microphone when turned off", async () => {
    await listening();
    voice.setWakeListening(false);
    expect(sentOf("assist:listen_stop")).toHaveLength(1);
    expect(fake.recorders[0].stopped).toBe(true);
    expect(voice.getWakeSnapshot()).toEqual({ status: "off", message: null });
    chunk(fake.recorders[0]);
    expect(audioSent()).toBe(0);
  });

  it("listens again on a new connection", async () => {
    await listening();
    fake.connected = false;
    fire("disconnect");
    chunk();
    expect(audioSent()).toBe(0);
    fake.connected = true;
    fire("connect");
    await vi.advanceTimersByTimeAsync(0);
    expect(sentOf("assist:listen")).toHaveLength(2);
  });

  it("says when the browser holds the sound back until a tap, and a tap lets it go", async () => {
    fake.waiting = true;
    await listening();
    expect(status()).toBe("waiting-for-tap");
    document.dispatchEvent(new Event("pointerdown"));
    expect(fake.recorders[0].resumed).toBe(1);
    expect(status()).toBe("listening");
  });

  it("says why when the microphone won't open", async () => {
    fake.micError = { code: "denied" };
    voice.setWakeListening(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(voice.getWakeSnapshot()).toEqual({
      status: "error",
      message: "Microphone access is blocked. Allow it for this site in the browser's settings.",
    });
    expect(sentOf("assist:listen")).toHaveLength(0);
  });
});
