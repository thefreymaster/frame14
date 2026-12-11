import { Router } from "express";
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import {
  HA_URL,
  HA_TOKEN,
  ASSIST_PIPELINE_ID,
  ASSIST_SPEAKER,
} from "../config.js";
import {
  sendCommand,
  isHaConnected,
  getState,
  startPipelineRun,
  sendAudioChunk,
  endAudioStream,
  cancelPipelineRun,
  forgetPipelineRun,
  callService,
} from "../ha-socket.js";

const router = Router();

/**
 * Voice assist: microphone in, spoken answer out.
 *
 * The browser captures 16 kHz mono PCM and streams it here over Socket.IO; this
 * module relays it to Home Assistant's assist_pipeline over the one HA
 * WebSocket, and relays the pipeline's events back. Speech recognition, the
 * language model and the voice are all Home Assistant's — nothing is done here
 * beyond transport, framing and the TTS proxy below.
 */

// One run at a time across every client: whisper, Ollama and Piper are all
// single-instance, so a second run would queue behind the first while its panel
// sat on a stuck "listening" UI.
let activeSession = null;

const RUN_HARD_TIMEOUT_MS = 150_000; // backstop; HA's own run timeout is 120s
const SPEECH_START_TIMEOUT_MS = 8_000; // no speech at all -> give up
const MAX_CHUNK_BYTES = 16_384;
const MAX_AUDIO_BYTES = 960_000; // 30s of 16kHz 16-bit mono
const MAX_PENDING_BYTES = 65_536; // audio buffered before run-start lands

// ── TTS proxy ───────────────────────────────────────────────────────────────
//
// tts-end hands back a path on Home Assistant. The panel is on its own https
// origin and HA is elsewhere, so a direct fetch would be blocked as mixed
// content. We proxy it — but the client never names a URL: it gets an opaque id
// minted here, exactly like marquee.js refuses to forward a client-supplied
// path with the HA bearer token attached.

const ttsStreams = new Map(); // id -> { url, expiresAt }
const TTS_TTL_MS = 120_000;
const TTS_PATH_RE = /^\/api\/tts_proxy\/[A-Za-z0-9_.\-]{1,128}$/;

function mintTtsId(url) {
  if (typeof url !== "string" || !TTS_PATH_RE.test(url)) return null;
  const id = randomUUID();
  ttsStreams.set(id, { url, expiresAt: Date.now() + TTS_TTL_MS });
  return id;
}

setInterval(() => {
  const now = Date.now();
  for (const [id, entry] of ttsStreams) {
    if (entry.expiresAt <= now) ttsStreams.delete(id);
  }
}, 60_000).unref();

router.get("/tts/:id", async (req, res) => {
  const entry = ttsStreams.get(req.params.id);
  if (!entry || entry.expiresAt <= Date.now()) {
    res.status(404).json({ error: "Unknown or expired audio id" });
    return;
  }

  try {
    // /api/tts_proxy/<token> does not require auth, but sending it is harmless
    // and keeps this consistent with every other HA fetch in the addon.
    const upstream = await fetch(`${HA_URL}${entry.url}`, {
      headers: { Authorization: `Bearer ${HA_TOKEN}` },
    });
    if (!upstream.ok || !upstream.body) {
      res.status(502).json({ error: `HA responded with ${upstream.status}` });
      return;
    }
    res.set("Content-Type", upstream.headers.get("content-type") ?? "audio/mpeg");
    res.set("Cache-Control", "no-store");
    // Stream rather than buffer: HA renders the audio lazily on this request, so
    // piping lets playback start before Piper has finished the sentence.
    Readable.fromWeb(upstream.body).pipe(res);
  } catch (err) {
    console.error("[assist] TTS proxy error:", err.message);
    if (!res.headersSent) res.status(500).json({ error: "Failed to proxy TTS audio" });
  }
});

// ── Reply cue ───────────────────────────────────────────────────────────────
//
// A command that worked gets a chime instead of a sentence: "Turned on the
// kitchen lights" is noise when you can watch them come on. Anything that
// carries information — an answer, a question back, a partial failure — is
// still spoken.
//
// Local intents label their response honestly. The LLM agent does not: every
// reply it gives comes back as "action_done", "It's Wednesday" included. So
// for its turns the tool results streamed in intent-progress decide instead.

function isActionResult({ name, error, data }) {
  if (error) return false;
  // Intent tools return the intent response; scripts are actions by definition.
  return data?.response_type === "action_done" || name.startsWith("script__");
}

function isTroubleResult({ error, data }) {
  return Boolean(error) || data?.response_type === "error" || data?.data?.failed?.length > 0;
}

function replyCue(intentEnd, toolResults) {
  const output = intentEnd?.intent_output;
  const response = output?.response;
  if (!response) return null;
  // The agent itself failed (API down, model refused) — there is no answer.
  if (response.response_type === "error") return "failure";
  // It asked something back; the question has to be heard.
  if (output.continue_conversation) return null;

  if (intentEnd.processed_locally) {
    // Sentence triggers and timers come back with no success targets and a
    // custom sentence worth speaking.
    const { success = [], failed = [] } = response.data ?? {};
    return response.response_type === "action_done" && success.length && !failed.length
      ? "success"
      : null;
  }

  // A retry after a wrong guess also lands here, and is spoken: a chime would
  // hide the one turn where something did go wrong.
  const acted = toolResults.some(isActionResult);
  const troubled = toolResults.some(isTroubleResult);
  return acted && !troubled ? "success" : null;
}

// ── Config ──────────────────────────────────────────────────────────────────
//
// Resolves the configured pipeline id to a name so a typo surfaces on /control
// instead of failing opaquely at the first tap.

let configCache = null;
let configCachedAt = 0;
const CONFIG_TTL_MS = 60_000;

/** "hey_jarvis_v0.1" as it is said: "Hey Jarvis". */
const spokenName = (id) =>
  id
    .replace(/_v\d[\w.]*$/, "")
    .split("_")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");

/**
 * The pipeline's wake word (0.184.0): its engine, the word's id and how it is
 * said, as the engine names it (`wake_word/info`: openWakeWord's "Hey
 * Jarvis"), else from the id. None without an engine set on the pipeline —
 * Home Assistant would fall back to a default engine, but nothing here could
 * say which word that listens for.
 */
async function wakeWordOf(pipeline) {
  const entity = pipeline.wake_word_entity || null;
  if (!entity) return null;
  const id = pipeline.wake_word_id || null;
  let words = [];
  try {
    words = (await sendCommand("wake_word/info", { entity_id: entity }, 8_000))?.wake_words ?? [];
  } catch (err) {
    console.warn(`[assist] wake_word/info for ${entity} failed:`, err.message);
  }
  const word = id ? words.find((w) => w.id === id) : words[0];
  const wordId = word?.id ?? id;
  return {
    entity,
    id: wordId,
    name: word?.name || word?.phrase || (wordId ? spokenName(wordId) : null),
  };
}

async function resolveConfig() {
  if (configCache && Date.now() - configCachedAt < CONFIG_TTL_MS) return configCache;
  if (!HA_TOKEN || !isHaConnected()) return { enabled: false, error: "ha_unreachable" };

  try {
    const result = await sendCommand("assist_pipeline/pipeline/list", {}, 8_000);
    const pipelines = result?.pipelines ?? [];
    const wantedId = ASSIST_PIPELINE_ID || result?.preferred_pipeline;
    const match = pipelines.find((p) => p.id === wantedId);

    if (!match) {
      configCache = {
        enabled: false,
        error: "unknown_pipeline",
        configuredId: ASSIST_PIPELINE_ID,
        available: pipelines.map((p) => ({ id: p.id, name: p.name })),
      };
    } else {
      configCache = {
        enabled: true,
        pipelineId: match.id,
        name: match.name,
        language: match.language,
        sttEngine: match.stt_engine,
        ttsEngine: match.tts_engine,
        conversationEngine: match.conversation_engine,
        // The agent by Home Assistant's name for it, for the chat page
        // (0.183.0): an entity's friendly name, where the engine is one.
        agentName:
          getState(match.conversation_engine)?.attributes?.friendly_name ??
          null,
        usingPreferred: !ASSIST_PIPELINE_ID,
        speaker: ASSIST_SPEAKER || null,
        // What a device listening for the wake word listens for (0.184.0).
        wakeWord: await wakeWordOf(match),
      };
    }
    configCachedAt = Date.now();
    return configCache;
  } catch (err) {
    console.error("[assist] pipeline list failed:", err.message);
    return { enabled: false, error: "ha_unreachable" };
  }
}

router.get("/config", async (_req, res) => {
  res.json(await resolveConfig());
});


// ── Chat ────────────────────────────────────────────────────────────────────
//
// The Chat page (0.183.0): a typed question to the same pipeline the mic
// uses, run from its text — `intent` to `intent` — so it is answered by the
// same agent (the local model, with the house's tools and its
// prefer_local_intents) and nothing is transcribed or spoken. The reply is
// streamed back as the model writes it, one JSON object a line:
//
//   { type: "message" }                  a new message from the agent begins:
//                                        what came before was its preamble to
//                                        a tool call, and the reply starts over
//   { type: "delta", text }              the next piece of the reply
//   { type: "end", text, conversationId, startedOver, failed }
//                                        the reply whole, as Home Assistant
//                                        settled it; `startedOver` when the
//                                        conversation asked for had been
//                                        forgotten and a new one began
//   { type: "error", code, message }     no reply: the run failed
//
// The browser holds the conversation id and sends it with each question. A
// request is one run: the page aborting it (Stop, leaving) cancels the run.

const CHAT_MAX_TEXT = 2_000;
// A household's devices, a question each; past it the model is already busy.
const CHAT_MAX_RUNS = 4;
// Home Assistant's ids are ULIDs; anything else is no id of a conversation.
const CONVERSATION_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

let chatRuns = 0;

/** The question, or why it isn't one. */
function chatRequest(body) {
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text) return { error: "Say something: `text` is empty." };
  if (text.length > CHAT_MAX_TEXT)
    return { error: `\`text\` is longer than ${CHAT_MAX_TEXT} characters.` };
  const cid = body?.conversationId ?? null;
  if (cid !== null && (typeof cid !== "string" || !CONVERSATION_ID_RE.test(cid)))
    return { error: "`conversationId` isn't a conversation's id." };
  return { text, conversationId: cid };
}

router.post("/chat", async (req, res) => {
  const ask = chatRequest(req.body);
  if (ask.error) {
    res.status(400).json({ error: ask.error });
    return;
  }
  if (!HA_TOKEN || !isHaConnected()) {
    res.status(503).json({ code: "ha-disconnected", error: "Home Assistant isn't reachable." });
    return;
  }
  const config = await resolveConfig();
  if (!config.enabled) {
    res.status(503).json({ code: config.error ?? "unavailable", error: "The voice pipeline isn't available." });
    return;
  }
  // The page went while the pipeline was looked up: nobody to answer.
  if (res.destroyed || res.writableEnded) return;
  if (chatRuns >= CHAT_MAX_RUNS) {
    res.status(429).json({ code: "busy", error: "The assistant is answering too many questions at once." });
    return;
  }

  chatRuns += 1;
  let runId = null;
  let finished = false;
  const sent = { message: false };

  res.status(200);
  res.set({
    "Content-Type": "application/x-ndjson; charset=utf-8",
    // Never cached, never compressed or held by a proxy on the way (the
    // tunnel): each line is wanted as it is written.
    "Cache-Control": "no-store, no-transform",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();

  const write = (line) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(`${JSON.stringify(line)}\n`);
  };

  const timer = setTimeout(() => {
    write({ type: "error", code: "timeout", message: "The assistant took too long to answer." });
    finish(true);
  }, RUN_HARD_TIMEOUT_MS);

  function finish(cancel) {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    chatRuns -= 1;
    if (runId != null) {
      if (cancel) cancelPipelineRun(runId);
      else forgetPipelineRun(runId);
    }
    if (!res.writableEnded && !res.destroyed) res.end();
  }

  // The page went (Stop, another page, the tab closed): the run goes too.
  res.on("close", () => finish(true));

  const onEvent = (event) => {
    if (finished || !event) return;
    const { type, data } = event;

    if (type === "intent-progress") {
      const delta = data?.chat_log_delta;
      if (!delta) return;
      if (delta.role === "assistant") {
        // The first message needs no word: the reply starts empty anyway.
        if (sent.message) write({ type: "message" });
        sent.message = true;
      }
      // Tool results and thinking carry no reply text.
      if (delta.role !== "tool_result" && typeof delta.content === "string" && delta.content) {
        sent.message = true;
        write({ type: "delta", text: delta.content });
      }
      return;
    }

    if (type === "intent-end") {
      const output = data?.intent_output;
      const response = output?.response;
      const conversationId = output?.conversation_id ?? null;
      write({
        type: "end",
        text: response?.speech?.plain?.speech ?? "",
        conversationId,
        startedOver: ask.conversationId != null && conversationId !== ask.conversationId,
        failed: response?.response_type === "error",
      });
      return;
    }

    if (type === "error") {
      write({ type: "error", code: data?.code ?? "unknown", message: data?.message ?? "" });
      finish(true);
      return;
    }

    if (type === "run-end") finish(false);
  };

  try {
    runId = startPipelineRun({
      pipelineId: ASSIST_PIPELINE_ID,
      conversationId: ask.conversationId,
      startStage: "intent",
      endStage: "intent",
      input: { text: ask.text },
      onEvent,
      onError: (err) => {
        // Home Assistant refused the run: it is no longer a subscription.
        runId = null;
        write({ type: "error", code: "run-rejected", message: err.message });
        finish(false);
      },
      onClose: (err) => {
        write({ type: "error", code: "ha-disconnected", message: err.message });
        finish(true);
      },
    });
  } catch (err) {
    write({ type: "error", code: "ha-disconnected", message: err.message });
    finish(false);
  }
});

// ── Session ─────────────────────────────────────────────────────────────────
//
// A spoken turn: the mic's audio in, the reply out — one at a time across
// every client (activeSession). Or, since 0.184.0, a device listening for the
// wake word: a run from the `wake_word` stage, the page's microphone streamed
// into it for as long as it listens — a listener, one a socket, which holds no
// lock while it waits, and says nothing to the page. When Home Assistant hears
// the word the same run goes on into speech-to-text on the same audio, and the
// listener becomes a turn: it takes the lock — or, with another device's turn
// under way, gives up — tells the page (`assist:wake` heard), and is a turn
// like a tap's from there. A listener that ends — its run's time up, Home
// Assistant refusing or gone — says so (`assist:wake` ended), and the page
// listens again.

// The wake stage's own limit counts seconds in which nobody speaks (Home
// Assistant's VAD), and its default is three: an hour, so a quiet kitchen
// isn't a new run every few seconds. The run's limit is the whole run's, the
// turn after the word included; at an hour, a turn rarely meets it.
const WAKE_SILENCE_S = 3_600;
const WAKE_RUN_TIMEOUT_S = 3_600;
// Each streams its microphone to Home Assistant's wake word engine all day.
const MAX_LISTENERS = 3;
const listeners = new Map(); // socket -> its listening session

function makeSession(socket, { wake = false } = {}) {
  const session = {
    socket,
    phase: wake ? "wake" : "turn",
    runId: null,
    handlerId: null,
    pending: [],
    pendingBytes: 0,
    bytesSent: 0,
    audioClosed: false,
    finished: false,
    hardTimer: null,
    speechTimer: null,
    toolResults: [],
    cue: null,
  };

  function clearTimers() {
    if (session.hardTimer) clearTimeout(session.hardTimer);
    if (session.speechTimer) clearTimeout(session.speechTimer);
    session.hardTimer = null;
    session.speechTimer = null;
  }

  function release() {
    if (session.finished) return;
    session.finished = true;
    clearTimers();
    if (activeSession === session) activeSession = null;
    if (listeners.get(socket) === session) listeners.delete(socket);
  }

  function startHardTimer() {
    session.hardTimer = setTimeout(
      () => session.fail("timeout", "The assistant took too long to answer"),
      RUN_HARD_TIMEOUT_MS,
    );
  }

  function startSpeechTimer() {
    session.speechTimer = setTimeout(
      () => session.fail("no-speech", "No speech detected"),
      SPEECH_START_TIMEOUT_MS,
    );
  }

  session.fail = (code, message) => {
    if (session.finished) return;
    if (session.runId != null) cancelPipelineRun(session.runId);
    release();
    // A turn's failure is the page's error; a listener's end only that it
    // isn't listening, and why.
    if (session.phase === "wake") socket.emit("assist:wake", { type: "ended", code, message });
    else socket.emit("assist:error", { code, message });
  };

  session.abort = () => {
    if (session.finished) return;
    if (session.runId != null) cancelPipelineRun(session.runId);
    release();
  };

  /** Home Assistant heard the wake word: the listener is a turn now. */
  function heard(output) {
    if (activeSession && activeSession !== session) {
      session.fail("busy", "Another display is already listening.");
      return;
    }
    activeSession = session;
    session.phase = "turn";
    startHardTimer();
    startSpeechTimer();
    socket.emit("assist:wake", {
      type: "heard",
      wakeWord: output.wake_word_phrase || output.wake_word_id || null,
    });
  }

  session.onEvent = (event) => {
    if (session.finished || !event) return;
    const { type, data } = event;

    if (type === "run-start") {
      session.handlerId = data?.runner_data?.stt_binary_handler_id ?? null;
      // The TTS stream is minted before the model runs, so the URL is usually
      // known here already.
      const earlyId = mintTtsId(data?.tts_output?.url);
      if (earlyId) session.ttsId = earlyId;
      flushPending();
      if (session.phase === "turn") startSpeechTimer();
    }

    if (session.phase === "wake") {
      if (type === "wake_word-end") {
        // Empty when the stage ended without the word (the audio stopped).
        const output = data?.wake_word_output;
        if (output?.wake_word_id) heard(output);
      } else if (type === "error") {
        session.fail(data?.code ?? "unknown", data?.message ?? "");
      } else if (type === "run-end") {
        if (session.runId != null) forgetPipelineRun(session.runId);
        release();
        socket.emit("assist:wake", { type: "ended", code: "run-end" });
      }
      // Nothing else of a listener's reaches the page: it waits unseen.
      return;
    }

    if (type === "stt-vad-start" && session.speechTimer) {
      clearTimeout(session.speechTimer);
      session.speechTimer = null;
    }

    const delta = data?.chat_log_delta;
    if (type === "intent-progress" && delta?.role === "tool_result") {
      session.toolResults.push({
        name: delta.tool_name ?? "",
        error: delta.result?.error ?? false,
        data: delta.result?.data ?? delta.tool_result,
      });
    }

    let payload = data;
    if (type === "intent-end") {
      // Carry the conversation forward so "turn it off" after "turn on the lamp"
      // resolves against the same context.
      const cid = data?.intent_output?.conversation_id;
      if (cid) socket.data.assistConversationId = cid;
      session.cue = replyCue(data, session.toolResults);
      payload = { ...data, cue: session.cue };
    }

    if (type === "tts-end") {
      const url = data?.tts_output?.url;
      // A cue replaces the speech: no audio for the panel, none for the speaker.
      const id = session.cue ? null : (mintTtsId(url) ?? session.ttsId ?? null);
      // Never hand the raw HA path or token to the browser.
      payload = { ...data, tts_output: { ...data?.tts_output, url: undefined, audioUrl: id ? `/api/assist/tts/${id}` : null } };
      if (id && ASSIST_SPEAKER) playOnSpeaker(url);
    }

    socket.emit("assist:event", { type, data: payload });

    if (type === "run-end") {
      if (session.runId != null) forgetPipelineRun(session.runId);
      release();
    }
  };

  function flushPending() {
    if (session.handlerId == null) return;
    for (const chunk of session.pending) sendAudioChunk(session.handlerId, chunk);
    session.pending = [];
    session.pendingBytes = 0;
    if (session.audioClosed) endAudioStream(session.handlerId);
  }

  session.pushAudio = (chunk) => {
    if (session.finished || session.audioClosed) return;
    // A turn's audio is capped; a listener's runs all day until the word, and
    // what is said after it is the turn's.
    if (session.phase === "turn") {
      session.bytesSent += chunk.length;
      if (session.bytesSent > MAX_AUDIO_BYTES) {
        session.closeAudio();
        return;
      }
    }
    if (session.handlerId == null) {
      // run-start has not landed yet. Buffer rather than drop, so the opening
      // syllable of the sentence survives.
      if (session.pendingBytes + chunk.length > MAX_PENDING_BYTES) return;
      session.pending.push(chunk);
      session.pendingBytes += chunk.length;
      return;
    }
    sendAudioChunk(session.handlerId, chunk);
  };

  session.closeAudio = () => {
    if (session.finished || session.audioClosed) return;
    session.audioClosed = true;
    if (session.handlerId != null) endAudioStream(session.handlerId);
  };

  if (!wake) startHardTimer();

  return session;
}

function playOnSpeaker(ttsUrl) {
  // Optional extra output. Best-effort: the panel has already been handed its
  // own copy, so a failure here must never break the turn.
  const ok = callService({
    domain: "media_player",
    service: "play_media",
    entity_id: ASSIST_SPEAKER,
    media_content_id: `${HA_URL}${ttsUrl}`,
    media_content_type: "music",
  });
  if (!ok) {
    console.warn(`[assist] could not play reply on ${ASSIST_SPEAKER}`);
  }
}

export function attachAssistSocket(socket) {
  /** This socket's session the audio is for: its turn, else its listener. */
  const sessionOf = () =>
    (activeSession?.socket === socket ? activeSession : listeners.get(socket)) ?? null;

  socket.on("assist:start", async (payload, ack) => {
    const reply = typeof ack === "function" ? ack : () => {};

    // The panel decides when the conversation has gone stale.
    if (payload?.reset) socket.data.assistConversationId = null;

    if (activeSession) {
      reply({ ok: false, code: "busy" });
      return;
    }
    if (!HA_TOKEN || !isHaConnected()) {
      reply({ ok: false, code: "ha-disconnected" });
      return;
    }

    const config = await resolveConfig();
    if (!config.enabled) {
      reply({ ok: false, code: config.error ?? "unavailable" });
      return;
    }

    // A tap on a device that listens for the wake word: the tap's turn in
    // place of the run waiting for the word (the page stops it first too).
    const waiting = listeners.get(socket);
    if (waiting?.phase === "wake") waiting.abort();

    const session = makeSession(socket);
    activeSession = session;

    try {
      session.runId = startPipelineRun({
        pipelineId: ASSIST_PIPELINE_ID,
        conversationId: socket.data?.assistConversationId ?? null,
        onEvent: session.onEvent,
        onError: (err) => session.fail("run-rejected", err.message),
        onClose: (err) => session.fail("ha-disconnected", err.message),
      });
    } catch (err) {
      session.abort();
      reply({ ok: false, code: "ha-disconnected", message: err.message });
      return;
    }

    reply({ ok: true });
  });

  // Listen for the wake word (0.184.0): the page streams its microphone with
  // `assist:audio` from here on, and hears `assist:wake` when the word is
  // heard or the listening ends.
  socket.on("assist:listen", async (payload, ack) => {
    const reply = typeof ack === "function" ? ack : () => {};

    if (payload?.reset) socket.data.assistConversationId = null;

    if (listeners.has(socket)) {
      reply({ ok: true });
      return;
    }
    if (activeSession?.socket === socket) {
      reply({ ok: false, code: "busy" });
      return;
    }
    if (listeners.size >= MAX_LISTENERS) {
      reply({ ok: false, code: "listeners" });
      return;
    }
    if (!HA_TOKEN || !isHaConnected()) {
      reply({ ok: false, code: "ha-disconnected" });
      return;
    }

    const config = await resolveConfig();
    if (!config.enabled) {
      reply({ ok: false, code: config.error ?? "unavailable" });
      return;
    }
    if (!config.wakeWord) {
      reply({ ok: false, code: "no-wake-word" });
      return;
    }
    // Asked twice, or the page went, while the pipeline was looked up.
    if (listeners.has(socket) || socket.disconnected) {
      reply({ ok: listeners.has(socket) });
      return;
    }

    const session = makeSession(socket, { wake: true });
    listeners.set(socket, session);

    try {
      session.runId = startPipelineRun({
        pipelineId: ASSIST_PIPELINE_ID,
        conversationId: socket.data?.assistConversationId ?? null,
        timeoutSec: WAKE_RUN_TIMEOUT_S,
        startStage: "wake_word",
        endStage: "tts",
        input: { sample_rate: 16_000, timeout: WAKE_SILENCE_S },
        onEvent: session.onEvent,
        onError: (err) => session.fail("run-rejected", err.message),
        onClose: (err) => session.fail("ha-disconnected", err.message),
      });
    } catch (err) {
      session.abort();
      reply({ ok: false, code: "ha-disconnected", message: err.message });
      return;
    }

    reply({ ok: true });
  });

  // The page stopped listening: turned off, hidden, or a tap's turn instead.
  socket.on("assist:listen_stop", () => {
    listeners.get(socket)?.abort();
  });

  socket.on("assist:audio", (chunk) => {
    const session = sessionOf();
    if (!session) return;
    if (!Buffer.isBuffer(chunk) && !ArrayBuffer.isView(chunk)) return;
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    if (buf.length === 0 || buf.length > MAX_CHUNK_BYTES || buf.length % 2 !== 0) return;
    session.pushAudio(buf);
  });

  socket.on("assist:audio_end", () => {
    sessionOf()?.closeAudio();
  });

  socket.on("assist:cancel", () => {
    const session = activeSession;
    if (!session || session.socket !== socket) return;
    session.abort();
    socket.emit("assist:event", { type: "run-end", data: {} });
  });

  socket.on("disconnect", () => {
    if (activeSession?.socket === socket) activeSession.abort();
    listeners.get(socket)?.abort();
  });
}

export default router;
