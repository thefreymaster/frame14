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

// The Frame14 app for Android listens itself (window.fully.listenForWakeWord):
// the page tells it whether to, and shows the turns it sends.
describe("a page whose app listens", () => {
  let said: string[];
  let heardOn: EventListenerOrEventListenerObject[];
  let players: { src: string; paused: boolean; onended: (() => void) | null; fail: (e: unknown) => void }[];

  beforeEach(() => {
    said = [];
    players = [];
    window.fully = {
      turnScreenOn() {},
      turnScreenOff() {},
      listenForWakeWord: (on) => void said.push(`listen ${on}`),
      voiceOver: () => void said.push("over"),
      cancelVoice: () => void said.push("cancel"),
    };
    // Each case has a module of its own; the last one's listener must not stay.
    heardOn = [];
    const add = window.addEventListener.bind(window);
    vi.spyOn(window, "addEventListener").mockImplementation((type, fn, options) => {
      if (type === "frame14-app") heardOn.push(fn);
      add(type, fn, options);
    });
    vi.stubGlobal(
      "Audio",
      class {
        src = "";
        paused = false;
        onended: (() => void) | null = null;
        fail: (e: unknown) => void = () => {};
        constructor() {
          players.push(this);
        }
        play() {
          return new Promise<void>((_, reject) => (this.fail = reject));
        }
        pause() {
          this.paused = true;
        }
      },
    );
  });

  afterEach(() => {
    for (const fn of heardOn) window.removeEventListener("frame14-app", fn);
    delete window.fully;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const app = (detail: unknown) => window.dispatchEvent(new CustomEvent("frame14-app", { detail }));
  const event = (type: string, data?: unknown) => app({ type: "event", event: { type, data } });
  const state = () => voice.getVoiceSnapshot().state;
  const reply = () => event("tts-end", { tts_output: { audioUrl: "/api/assist/tts/1" } });

  it("opens no microphone and says nothing on its socket", async () => {
    voice.setWakeListening(true);
    await vi.advanceTimersByTimeAsync(0);
    setVisibility("hidden");
    setVisibility("visible");
    fire("connect");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fake.recorders).toHaveLength(0);
    expect(fake.sent).toEqual([]);
    expect(said).toEqual(["listen true"]);
  });

  it("tells the app the first answer, a no too, and after that only changes", () => {
    voice.setWakeListening(false);
    voice.setWakeListening(false);
    expect(said).toEqual(["listen false"]);
    voice.setWakeListening(true);
    voice.setWakeListening(true);
    voice.setWakeListening(false);
    expect(said).toEqual(["listen false", "listen true", "listen false"]);
  });

  it("hears an answer given during its first call", () => {
    window.fully!.listenForWakeWord = () => app({ type: "listening", status: "listening" });
    voice.setWakeListening(true);
    expect(status()).toBe("listening");
  });

  it("shows the turn the app sends, and says once that it is over", async () => {
    voice.setWakeListening(true);
    app({ type: "heard" });
    expect(state()).toBe("listening");
    event("stt-vad-end");
    expect(state()).toBe("transcribing");
    event("stt-end", { stt_output: { text: "lights on" } });
    expect(voice.getVoiceSnapshot().transcript).toBe("lights on");
    event("intent-end", { cue: "success" });
    event("run-end");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(state()).toBe("idle");
    expect(said).toEqual(["listen true", "over"]);
    expect(fake.sent).toEqual([]);
    expect(fake.recorders).toHaveLength(0);
  });

  it("moves on after twenty seconds of speech without ending the app's sound", async () => {
    voice.setWakeListening(true);
    app({ type: "heard" });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(state()).toBe("transcribing");
    expect(fake.sent).toEqual([]);
  });

  it("drops the app's run when the turn is tapped away, and ignores what was still coming", () => {
    voice.setWakeListening(true);
    app({ type: "heard" });
    voice.cancelVoiceTurn();
    expect(state()).toBe("idle");
    event("intent-start");
    app({ type: "error", error: { code: "timeout" } });
    expect(state()).toBe("idle");
    expect(said).toEqual(["listen true", "cancel", "over"]);
    expect(fake.sent).toEqual([]);
  });

  it("puts a failed turn away by itself, and then says it is over", async () => {
    voice.setWakeListening(true);
    app({ type: "heard" });
    app({ type: "error", error: { code: "disconnected", message: "gone" } });
    expect(voice.getVoiceSnapshot()).toMatchObject({
      state: "error",
      errorMessage: "The Frame14 app has lost its connection to the add-on.",
    });
    await vi.advanceTimersByTimeAsync(7_999);
    expect(said).toEqual(["listen true"]);
    await vi.advanceTimersByTimeAsync(1);
    expect(state()).toBe("idle");
    expect(said).toEqual(["listen true", "over"]);
  });

  it("says a failed turn is over before the mic's own begins", async () => {
    voice.setWakeListening(true);
    app({ type: "heard" });
    app({ type: "error", error: { code: "no-speech" } });
    const tap = voice.startVoiceTurn();
    expect(said).toEqual(["listen true", "over"]);
    await tap;
    expect(events()).toEqual(["assist:start"]);
    // A run-end still on its way must not put the tap's turn away.
    event("run-end");
    await vi.advanceTimersByTimeAsync(5_000);
    expect(state()).toBe("arming");
    voice.cancelVoiceTurn();
    expect(events()).toEqual(["assist:start", "assist:cancel"]);
    expect(said).toEqual(["listen true", "over"]);
  });

  it("takes over from a reply still playing, which is stopped for good", async () => {
    await voice.startVoiceTurn();
    fire("assist:event", { type: "run-start" });
    fire("assist:event", { type: "stt-vad-end" });
    fire("assist:event", { type: "tts-end", data: { tts_output: { audioUrl: "/api/assist/tts/0" } } });
    const [old] = players;
    voice.setWakeListening(true);
    app({ type: "heard" });
    expect(state()).toBe("listening");
    expect(old.paused).toBe(true);
    expect(old.onended).toBeNull();
    // The pause fails the old play, which must not put the new turn away.
    old.fail(new Error("AbortError"));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(state()).toBe("listening");
    expect(voice.getVoiceSnapshot().audioBlocked).toBe(false);
    reply();
    expect(players).toHaveLength(2);
    players[1].onended!();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(state()).toBe("idle");
    expect(said).toEqual(["listen true", "over"]);
  });

  it("says how the app's listening is going, and why it isn't", () => {
    voice.setWakeListening(true);
    expect(status()).toBe("starting");
    for (const s of ["starting", "listening", "paused"]) {
      app({ type: "listening", status: s });
      expect(voice.getWakeSnapshot()).toEqual({ status: s, message: null });
    }
    app({ type: "listening", status: "off" });
    expect(status()).toBe("starting");
    const why = (code: string, message?: string) => {
      app({ type: "listening", status: "error", code, message });
      expect(status()).toBe("error");
      return voice.getWakeSnapshot().message;
    };
    expect(why("denied")).toBe(
      "Android hasn't let the Frame14 app use the microphone. Five taps in the top left corner open the app's settings.",
    );
    expect(why("no-device")).toBe("The Frame14 app can't open this tablet's microphone.");
    expect(why("no-answer")).toBe("The add-on didn't answer the Frame14 app.");
    expect(why("disconnected")).toBe("The Frame14 app has lost its connection to the add-on.");
    expect(why("listeners")).toBe("Three displays are listening already.");
    expect(why("run-rejected", "No engine")).toBe("Home Assistant wouldn't listen: No engine");
    voice.setWakeListening(false);
    app({ type: "listening", status: "listening" });
    expect(status()).toBe("off");
  });
});
