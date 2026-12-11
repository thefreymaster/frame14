// Listening for the wake word (0.184.0): a device streams its microphone into
// a pipeline run from the `wake_word` stage, holding no lock while it waits;
// when Home Assistant hears the word the run becomes a turn like a tap's.
// ha-socket.js is mocked: the test plays Home Assistant's pipeline events, and
// a stand-in socket is the page.
import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connected: true,
  pipelines: null,
  wakeWords: null,
  runs: [],
  cancelled: [],
  audio: [],
  ended: [],
  nextRun: 100,
}));

vi.mock("../../config.js", async (orig) => ({
  ...(await orig()),
  HA_URL: "http://ha.local:8123",
  HA_TOKEN: "test-token",
  ASSIST_PIPELINE_ID: "",
  ASSIST_SPEAKER: "",
}));
vi.mock("../../ha-socket.js", () => ({
  isHaConnected: () => mocks.connected,
  getState: () => undefined,
  sendCommand: async (type, payload) => {
    if (type === "assist_pipeline/pipeline/list") return mocks.pipelines;
    if (type === "wake_word/info") {
      if (!mocks.wakeWords) throw new Error("no such engine");
      expect(payload).toEqual({ entity_id: "wake_word.openwakeword" });
      return { wake_words: mocks.wakeWords };
    }
    throw new Error(`unexpected ${type}`);
  },
  startPipelineRun: (opts) => {
    const run = { id: mocks.nextRun++, ...opts };
    mocks.runs.push(run);
    return run.id;
  },
  cancelPipelineRun: (id) => mocks.cancelled.push(id),
  forgetPipelineRun: () => {},
  sendAudioChunk: (handler, buf) => mocks.audio.push({ handler, bytes: buf.length }),
  endAudioStream: (handler) => mocks.ended.push(handler),
  callService: () => false,
}));

const PIPELINE = {
  id: "p1",
  name: "Jetson",
  language: "en",
  stt_engine: "stt.w",
  tts_engine: "tts.p",
  conversation_engine: "conversation.local_model",
  wake_word_entity: "wake_word.openwakeword",
  wake_word_id: "hey_jarvis",
};
const WAKE_WORDS = [
  { id: "okay_nabu", name: "Okay Nabu", phrase: "Okay Nabu" },
  { id: "hey_jarvis", name: "Hey Jarvis", phrase: "Hey Jarvis" },
];

let assist;
beforeEach(async () => {
  mocks.connected = true;
  mocks.pipelines = { pipelines: [PIPELINE], preferred_pipeline: "p1" };
  mocks.wakeWords = WAKE_WORDS;
  mocks.runs = [];
  mocks.cancelled = [];
  mocks.audio = [];
  mocks.ended = [];
  // A fresh module a case: the pipeline is cached a minute, and the lock and
  // the listeners are the module's.
  vi.resetModules();
  assist = await import("../../routes/assist.js");
});

/** The page's end of a Socket.IO socket: what it sends, and what it was sent. */
function page() {
  const handlers = new Map();
  const socket = {
    data: {},
    disconnected: false,
    sent: [],
    on: (event, fn) => handlers.set(event, fn),
    emit: (event, payload) => socket.sent.push({ event, payload }),
  };
  assist.attachAssistSocket(socket);
  return {
    socket,
    /** Emits with an ack and waits for it. */
    ask: (event, payload = {}) => new Promise((resolve) => handlers.get(event)(payload, resolve)),
    send: (event, payload) => handlers.get(event)(payload),
    heard: (event) => socket.sent.filter((m) => m.event === event).map((m) => m.payload),
  };
}

const pcm = (bytes = 2048) => Buffer.alloc(bytes);
const lastRun = () => mocks.runs.at(-1);
// A tap's turn leaves the stages to startPipelineRun's defaults, stt to tts.
const stageOf = (run) => run.startStage ?? "stt";
const play = (run, type, data = {}) => run.onEvent({ type, data });
const runStart = (run, handler = 7) => play(run, "run-start", { runner_data: { stt_binary_handler_id: handler, timeout: 3600 } });

describe("GET /config", () => {
  function app() {
    const a = express();
    a.use("/api/assist", assist.default);
    return a;
  }

  it("names the pipeline's wake word as its engine says it", async () => {
    const res = await request(app()).get("/api/assist/config");
    expect(res.body.wakeWord).toEqual({ entity: "wake_word.openwakeword", id: "hey_jarvis", name: "Hey Jarvis" });
  });

  it("says it from the id when the engine can't, and has none without an engine", async () => {
    mocks.wakeWords = null;
    mocks.pipelines = { pipelines: [{ ...PIPELINE, wake_word_id: "hey_jetson" }], preferred_pipeline: "p1" };
    expect((await request(app()).get("/api/assist/config")).body.wakeWord).toEqual({
      entity: "wake_word.openwakeword",
      id: "hey_jetson",
      name: "Hey Jetson",
    });

    vi.resetModules();
    assist = await import("../../routes/assist.js");
    mocks.pipelines = { pipelines: [{ ...PIPELINE, wake_word_entity: null, wake_word_id: null }], preferred_pipeline: "p1" };
    expect((await request(app()).get("/api/assist/config")).body.wakeWord).toBeNull();
  });
});

describe("assist:listen", () => {
  it("runs the pipeline from the wake word, the page's audio streamed into it, and tells the page nothing while it waits", async () => {
    const p = page();
    // Audio before the run is up is buffered, as a turn's is.
    expect(await p.ask("assist:listen")).toEqual({ ok: true });
    const run = lastRun();
    expect(run).toMatchObject({
      startStage: "wake_word",
      endStage: "tts",
      timeoutSec: 3600,
      input: { sample_rate: 16000, timeout: 3600 },
      conversationId: null,
    });
    p.send("assist:audio", pcm());
    expect(mocks.audio).toEqual([]);
    runStart(run);
    play(run, "wake_word-start", { entity_id: "wake_word.openwakeword", timeout: 3600 });
    expect(mocks.audio).toEqual([{ handler: 7, bytes: 2048 }]);

    // All day: far past a turn's 30 seconds of audio.
    for (let i = 0; i < 600; i += 1) p.send("assist:audio", pcm(2048));
    expect(mocks.audio).toHaveLength(601);
    expect(p.socket.sent).toEqual([]);

    // Asked again, the same run.
    expect(await p.ask("assist:listen")).toEqual({ ok: true });
    expect(mocks.runs).toHaveLength(1);
  });

  it("holds no lock: another device's tap is a turn while it listens", async () => {
    const kitchen = page();
    await kitchen.ask("assist:listen");
    const phone = page();
    expect(await phone.ask("assist:start")).toEqual({ ok: true });
    expect(stageOf(lastRun())).toBe("stt");
  });

  it("becomes a turn when the word is heard: the page told, the lock taken, the rest of the run the page's", async () => {
    const p = page();
    await p.ask("assist:listen");
    const run = lastRun();
    runStart(run);
    play(run, "wake_word-end", { wake_word_output: { wake_word_id: "hey_jarvis", wake_word_phrase: "Hey Jarvis", timestamp: 1200 } });
    expect(p.heard("assist:wake")).toEqual([{ type: "heard", wakeWord: "Hey Jarvis" }]);

    // The turn holds the lock now.
    const phone = page();
    expect(await phone.ask("assist:start")).toEqual({ ok: false, code: "busy" });

    play(run, "stt-start", {});
    play(run, "stt-vad-start", {});
    play(run, "stt-end", { stt_output: { text: "turn on the lamp" } });
    p.send("assist:audio_end");
    expect(mocks.ended).toEqual([7]);
    play(run, "intent-end", { intent_output: { conversation_id: "01ABC", response: { response_type: "query_answer", speech: { plain: { speech: "It's on." } } } } });
    play(run, "run-end", null);
    expect(p.heard("assist:event").map((e) => e.type)).toEqual(["stt-start", "stt-vad-start", "stt-end", "intent-end", "run-end"]);
    expect(p.socket.data.assistConversationId).toBe("01ABC");

    // Over: the lock is free, and the page listens again — in the same conversation.
    expect(await phone.ask("assist:start")).toEqual({ ok: true });
    phone.send("assist:cancel");
    expect(await p.ask("assist:listen")).toEqual({ ok: true });
    expect(lastRun()).toMatchObject({ startStage: "wake_word", conversationId: "01ABC" });
  });

  it("gives up a word heard while another device's turn is under way", async () => {
    const kitchen = page();
    await kitchen.ask("assist:listen");
    const run = lastRun();
    runStart(run);
    const phone = page();
    await phone.ask("assist:start");
    play(run, "wake_word-end", { wake_word_output: { wake_word_id: "hey_jarvis", wake_word_phrase: "Hey Jarvis" } });
    expect(kitchen.heard("assist:wake")).toEqual([
      { type: "ended", code: "busy", message: "Another display is already listening." },
    ]);
    expect(mocks.cancelled).toContain(run.id);
    expect(kitchen.heard("assist:error")).toEqual([]);
  });

  it("says when its run ends without the word, and listens again when asked", async () => {
    const p = page();
    await p.ask("assist:listen");
    const first = lastRun();
    runStart(first);
    play(first, "error", { code: "wake-word-timeout", message: "Wake word was not detected" });
    expect(p.heard("assist:wake")).toEqual([{ type: "ended", code: "wake-word-timeout", message: "Wake word was not detected" }]);
    expect(mocks.cancelled).toContain(first.id);
    // Its audio goes nowhere now.
    p.send("assist:audio", pcm());
    expect(mocks.audio).toEqual([]);

    expect(await p.ask("assist:listen")).toEqual({ ok: true });
    const second = lastRun();
    expect(second.id).not.toBe(first.id);
    play(second, "run-end", null);
    expect(p.heard("assist:wake").at(-1)).toEqual({ type: "ended", code: "run-end" });
  });

  it("says why Home Assistant refused or went, never as the page's error", async () => {
    const p = page();
    await p.ask("assist:listen");
    lastRun().onError(new Error("No wake word engine"));
    expect(p.heard("assist:wake")).toEqual([{ type: "ended", code: "run-rejected", message: "No wake word engine" }]);
    await p.ask("assist:listen");
    lastRun().onClose(new Error("HA WebSocket closed"));
    expect(p.heard("assist:wake").at(-1)).toEqual({ type: "ended", code: "ha-disconnected", message: "HA WebSocket closed" });
    expect(p.heard("assist:error")).toEqual([]);
  });

  it("is refused without a wake word, without Home Assistant, past three devices, or mid-turn", async () => {
    mocks.pipelines = { pipelines: [{ ...PIPELINE, wake_word_entity: null }], preferred_pipeline: "p1" };
    expect(await page().ask("assist:listen")).toEqual({ ok: false, code: "no-wake-word" });

    vi.resetModules();
    assist = await import("../../routes/assist.js");
    mocks.pipelines = { pipelines: [PIPELINE], preferred_pipeline: "p1" };
    mocks.connected = false;
    expect(await page().ask("assist:listen")).toEqual({ ok: false, code: "ha-disconnected" });
    mocks.connected = true;

    for (let i = 0; i < 3; i += 1) expect(await page().ask("assist:listen")).toEqual({ ok: true });
    expect(await page().ask("assist:listen")).toEqual({ ok: false, code: "listeners" });

    vi.resetModules();
    assist = await import("../../routes/assist.js");
    const p = page();
    await p.ask("assist:start");
    expect(await p.ask("assist:listen")).toEqual({ ok: false, code: "busy" });
  });

  it("stops when the page stops it, taps instead, or goes", async () => {
    const p = page();
    await p.ask("assist:listen");
    const first = lastRun();
    p.send("assist:listen_stop");
    expect(mocks.cancelled).toEqual([first.id]);

    // A tap: the listener's run gives way to the tap's.
    await p.ask("assist:listen");
    const second = lastRun();
    expect(await p.ask("assist:start")).toEqual({ ok: true });
    expect(mocks.cancelled).toEqual([first.id, second.id]);
    expect(stageOf(lastRun())).toBe("stt");
    p.send("assist:cancel");

    const q = page();
    await q.ask("assist:listen");
    const third = lastRun();
    q.send("disconnect");
    expect(mocks.cancelled).toContain(third.id);
    // Its place is free again.
    expect(await page().ask("assist:listen")).toEqual({ ok: true });
  });
});
