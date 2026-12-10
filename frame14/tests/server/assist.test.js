// POST /api/assist/chat (0.183.0): a typed question run through the voice
// pipeline from its text, the reply streamed back a JSON line at a time.
// ha-socket.js is mocked: the test plays Home Assistant's pipeline events.
import express from "express";
import http from "node:http";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  connected: true,
  pipelines: null,
  runs: [],
  cancelled: [],
  forgotten: [],
  nextRun: 100,
  refuseStart: false,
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
  getState: (id) =>
    id === "conversation.local_model"
      ? { entity_id: id, state: "x", attributes: { friendly_name: "Local Model" } }
      : undefined,
  sendCommand: async (type) => {
    if (type !== "assist_pipeline/pipeline/list") throw new Error(`unexpected ${type}`);
    return mocks.pipelines;
  },
  startPipelineRun: (opts) => {
    if (mocks.refuseStart) throw new Error("HA WebSocket not connected");
    const run = { id: mocks.nextRun++, ...opts };
    mocks.runs.push(run);
    return run.id;
  },
  cancelPipelineRun: (id) => mocks.cancelled.push(id),
  forgetPipelineRun: (id) => mocks.forgotten.push(id),
  sendAudioChunk: () => true,
  endAudioStream: () => true,
  callService: () => false,
}));

const PIPELINES = {
  pipelines: [{ id: "p1", name: "llama.cpp", language: "en", stt_engine: "stt.w", tts_engine: "tts.p", conversation_engine: "conversation.local_model" }],
  preferred_pipeline: "p1",
};

let router;
beforeEach(async () => {
  mocks.connected = true;
  mocks.pipelines = PIPELINES;
  mocks.runs = [];
  mocks.cancelled = [];
  mocks.forgotten = [];
  mocks.refuseStart = false;
  // A fresh module a case: the pipeline's resolution is cached a minute, and
  // the count of runs under way is the module's.
  vi.resetModules();
  router = (await import("../../routes/assist.js")).default;
});

function app() {
  const a = express();
  a.use(express.json());
  a.use("/api/assist", router);
  return a;
}

/** Waits for `check` to come true. */
async function until(check, ms = 2000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error("timed out waiting");
}

const lines = (text) => text.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));

/** Posts a question; `play(run)` is Home Assistant's side once the run starts. */
async function ask(body, play) {
  const pending = request(app())
    .post("/api/assist/chat")
    .send(body)
    .buffer(true)
    .parse((res, done) => {
      let text = "";
      res.setEncoding("utf8");
      res.on("data", (c) => (text += c));
      res.on("end", () => done(null, text));
    });
  const started = mocks.runs.length;
  const result = pending.then((r) => r);
  if (play) {
    await until(() => mocks.runs.length > started);
    play(mocks.runs[mocks.runs.length - 1]);
  }
  return result;
}

const progress = (delta) => ({ type: "intent-progress", data: { chat_log_delta: delta } });
const intentEnd = (speech, conversationId, responseType = "action_done") => ({
  type: "intent-end",
  data: {
    processed_locally: false,
    intent_output: {
      conversation_id: conversationId,
      response: { response_type: responseType, speech: { plain: { speech } } },
    },
  },
});

describe("POST /api/assist/chat", () => {
  it("runs the pipeline from its text and streams the reply a line at a time", async () => {
    const res = await ask({ text: "  Is the garage open?  " }, (run) => {
      run.onEvent({ type: "run-start", data: {} });
      run.onEvent({ type: "intent-start", data: {} });
      run.onEvent(progress({ role: "assistant" }));
      run.onEvent(progress({ content: "No, " }));
      run.onEvent(progress({ thinking_content: "the door sensor says closed" }));
      run.onEvent(progress({ content: "it's closed." }));
      run.onEvent(intentEnd("No, it's closed.", "01JQ8Z3VJ7K5M4R0Y2C6W9T1BE"));
      run.onEvent({ type: "run-end", data: null });
    });

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/^application\/x-ndjson/);
    expect(res.headers["cache-control"]).toBe("no-store, no-transform");
    expect(lines(res.body)).toEqual([
      { type: "delta", text: "No, " },
      { type: "delta", text: "it's closed." },
      { type: "end", text: "No, it's closed.", conversationId: "01JQ8Z3VJ7K5M4R0Y2C6W9T1BE", startedOver: false, failed: false },
    ]);

    const [run] = mocks.runs;
    expect(run).toMatchObject({
      pipelineId: "",
      conversationId: null,
      startStage: "intent",
      endStage: "intent",
      input: { text: "Is the garage open?" },
    });
    // It ended by itself: forgotten, not cancelled.
    expect(mocks.forgotten).toEqual([run.id]);
    expect(mocks.cancelled).toEqual([]);
  });

  it("goes on with the conversation it is given, and says when Home Assistant began another", async () => {
    const same = await ask({ text: "And the porch?", conversationId: "01JQ8Z3VJ7K5M4R0Y2C6W9T1BE" }, (run) => {
      run.onEvent(intentEnd("It's off.", "01JQ8Z3VJ7K5M4R0Y2C6W9T1BE"));
      run.onEvent({ type: "run-end", data: null });
    });
    expect(mocks.runs[0].conversationId).toBe("01JQ8Z3VJ7K5M4R0Y2C6W9T1BE");
    expect(lines(same.body).at(-1)).toMatchObject({ type: "end", startedOver: false });

    // Forgotten after a quiet while: a new ULID comes back.
    const fresh = await ask({ text: "And the porch?", conversationId: "01JQ8Z3VJ7K5M4R0Y2C6W9T1BE" }, (run) => {
      run.onEvent(intentEnd("Which porch?", "01JQ9000000000000000000000"));
      run.onEvent({ type: "run-end", data: null });
    });
    expect(lines(fresh.body).at(-1)).toMatchObject({ conversationId: "01JQ9000000000000000000000", startedOver: true });
  });

  it("starts the reply over when the agent begins a new message after a tool call", async () => {
    const res = await ask({ text: "Turn on the porch light" }, (run) => {
      run.onEvent(progress({ role: "assistant", content: "Let me do that." }));
      run.onEvent(progress({ tool_calls: [{ id: "t1", tool_name: "HassTurnOn", tool_args: {} }] }));
      run.onEvent(progress({ role: "tool_result", tool_call_id: "t1", tool_name: "HassTurnOn", tool_result: { content: "x" } }));
      run.onEvent(progress({ role: "assistant" }));
      run.onEvent(progress({ content: "The porch light is on." }));
      run.onEvent(intentEnd("The porch light is on.", "01JQ8Z3VJ7K5M4R0Y2C6W9T1BE"));
      run.onEvent({ type: "run-end", data: null });
    });
    expect(lines(res.body).map((l) => l.type)).toEqual(["delta", "message", "delta", "end"]);
    expect(lines(res.body)[0].text).toBe("Let me do that.");
  });

  it("says so when Home Assistant's answer is an error, and when the run fails", async () => {
    const answered = await ask({ text: "Open the pod bay doors" }, (run) => {
      run.onEvent(intentEnd("Sorry, I couldn't understand that", "01JQ8Z3VJ7K5M4R0Y2C6W9T1BE", "error"));
      run.onEvent({ type: "run-end", data: null });
    });
    expect(lines(answered.body)).toEqual([
      { type: "end", text: "Sorry, I couldn't understand that", conversationId: "01JQ8Z3VJ7K5M4R0Y2C6W9T1BE", startedOver: false, failed: true },
    ]);

    const failed = await ask({ text: "Hello" }, (run) => {
      run.onEvent({ type: "error", data: { code: "intent-failed", message: "Unexpected error during intent recognition" } });
    });
    expect(lines(failed.body)).toEqual([
      { type: "error", code: "intent-failed", message: "Unexpected error during intent recognition" },
    ]);
    expect(mocks.cancelled).toEqual([mocks.runs[1].id]);

    const refused = await ask({ text: "Hello" }, (run) => run.onError(new Error("Pipeline not found")));
    expect(lines(refused.body)).toEqual([{ type: "error", code: "run-rejected", message: "Pipeline not found" }]);

    const dropped = await ask({ text: "Hello" }, (run) => run.onClose(new Error("HA WebSocket disconnected")));
    expect(lines(dropped.body)).toEqual([{ type: "error", code: "ha-disconnected", message: "HA WebSocket disconnected" }]);
  });

  it("cancels the run when the page goes before the reply is done", async () => {
    const server = http.createServer(app()).listen(0);
    const { port } = server.address();
    const controller = new AbortController();
    const res = await fetch(`http://127.0.0.1:${port}/api/assist/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "Tell me a long story" }),
      signal: controller.signal,
    });
    expect(res.status).toBe(200);
    await until(() => mocks.runs.length === 1);
    mocks.runs[0].onEvent(progress({ role: "assistant", content: "Once upon" }));
    const reader = res.body.getReader();
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toContain("Once upon");

    controller.abort();
    await until(() => mocks.cancelled.length === 1);
    expect(mocks.cancelled).toEqual([mocks.runs[0].id]);
    // Nothing more is written once it has gone.
    mocks.runs[0].onEvent(progress({ content: " a time" }));
    mocks.runs[0].onEvent({ type: "run-end", data: null });
    expect(mocks.forgotten).toEqual([]);
    await new Promise((r) => server.close(r));
  });

  it("refuses what isn't a question, and runs nothing", async () => {
    for (const body of [
      {},
      { text: "" },
      { text: "   " },
      { text: 42 },
      { text: "x".repeat(2001) },
      { text: "Hi", conversationId: "not one/of ours" },
      { text: "Hi", conversationId: 7 },
    ]) {
      const res = await request(app()).post("/api/assist/chat").send(body);
      expect(res.status, JSON.stringify(body).slice(0, 60)).toBe(400);
      expect(res.body.error).toBeTruthy();
    }
    expect(mocks.runs).toEqual([]);
  });

  it("is 503 without Home Assistant or without the configured pipeline", async () => {
    mocks.connected = false;
    const down = await request(app()).post("/api/assist/chat").send({ text: "Hi" });
    expect(down.status).toBe(503);
    expect(down.body.code).toBe("ha-disconnected");

    mocks.connected = true;
    mocks.pipelines = { pipelines: [], preferred_pipeline: "gone" };
    const none = await request(app()).post("/api/assist/chat").send({ text: "Hi" });
    expect(none.status).toBe(503);
    expect(none.body.code).toBe("unknown_pipeline");
    expect(mocks.runs).toEqual([]);
  });

  it("answers four at once and is busy for a fifth", async () => {
    const server = http.createServer(app()).listen(0);
    const { port } = server.address();
    const controllers = [];
    const post = () => {
      const c = new AbortController();
      controllers.push(c);
      return fetch(`http://127.0.0.1:${port}/api/assist/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "Hi" }),
        signal: c.signal,
      });
    };
    for (let i = 0; i < 4; i += 1) expect((await post()).status).toBe(200);
    const fifth = await post();
    expect(fifth.status).toBe(429);
    expect((await fifth.json()).code).toBe("busy");

    // One ends; there is room again.
    mocks.runs[0].onEvent({ type: "run-end", data: null });
    await until(() => mocks.forgotten.length === 1);
    expect((await post()).status).toBe(200);

    for (const c of controllers) c.abort();
    await until(() => mocks.cancelled.length === 4);
    await new Promise((r) => server.close(r));
  });

  it("names the agent in the config", async () => {
    const res = await request(app()).get("/api/assist/config");
    expect(res.body).toMatchObject({ enabled: true, name: "llama.cpp", agentName: "Local Model" });
  });
});
