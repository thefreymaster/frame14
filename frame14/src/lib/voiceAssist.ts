/**
 * Voice assist session state.
 *
 * A module-level store in the same shape as navVisibility.ts / themeMode.ts:
 * the socket is the only writer, components subscribe. Deliberately not React
 * state for the audio level — that arrives ~16 times a second and is handled
 * separately in VoiceLevelRing.
 *
 * A turn begins with a tap on the mic, or (0.184.0) with the wake word: a
 * device that listens for it (`setWakeListening`) keeps its microphone open
 * and streams it to Home Assistant, which listens for the word; when it is
 * heard the turn goes on as a tap's would, on the same microphone. See "The
 * wake word" below.
 *
 * The Frame14 app for Android listens itself, with the screen off as well
 * (`appListens`). There this module only tells it whether to, and shows the
 * turns it sends; see "The app's listening" at the end.
 */

import { appListens } from "./kiosk";
import { socket } from "./socket";
import { MicError, startRecording, type Recorder } from "./voiceRecorder";
import { playCue, type ReplyCue } from "./voiceCue";

export type VoiceState =
  | "idle"
  | "arming"
  | "listening"
  | "transcribing"
  | "thinking"
  | "speaking"
  | "done"
  | "error";

export type SlowHint = "none" | "still-thinking" | "waking-model";

export interface VoiceSnapshot {
  state: VoiceState;
  transcript: string;
  reply: string;
  errorMessage: string | null;
  audioUrl: string | null;
  audioBlocked: boolean;
  slowHint: SlowHint;
}

const IDLE: VoiceSnapshot = {
  state: "idle",
  transcript: "",
  reply: "",
  errorMessage: null,
  audioUrl: null,
  audioBlocked: false,
  slowHint: "none",
};

// How long the panel keeps talking into the same conversation. Long enough for
// a natural follow-up, short enough that a stranger's turn doesn't inherit it.
const CONVERSATION_TTL_MS = 5 * 60_000;
const MAX_RECORD_MS = 20_000;
const STILL_THINKING_MS = 6_000;
const WAKING_MODEL_MS = 20_000;
const DISMISS_AFTER_MS = 2_500;
// A device that listens for the wake word puts a failed turn away by itself,
// to listen again: nobody may be there to tap it closed.
const WAKE_ERROR_DISMISS_MS = 8_000;

let snapshot: VoiceSnapshot = IDLE;
const listeners = new Set<(s: VoiceSnapshot) => void>();

let recorder: Recorder | null = null;
let audioEl: HTMLAudioElement | null = null;
let timers: ReturnType<typeof setTimeout>[] = [];
let conversationExpiry = 0;
// The turn on the screen is the app's: its sound and its run are not ours.
let appTurn = false;

export function getVoiceSnapshot() {
  return snapshot;
}

export function subscribeVoice(fn: (s: VoiceSnapshot) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function set(patch: Partial<VoiceSnapshot>) {
  const was = snapshot.state;
  snapshot = { ...snapshot, ...patch };
  for (const fn of listeners) fn(snapshot);
  // A turn over: a device that listens for the wake word listens again.
  if (was !== "idle" && snapshot.state === "idle") {
    endAppTurn();
    if (wakeWanted) scheduleListen(0);
  }
}

function endAppTurn() {
  if (!appTurn) return;
  appTurn = false;
  window.fully?.voiceOver?.();
}

function clearTimers() {
  for (const t of timers) clearTimeout(t);
  timers = [];
}

function later(fn: () => void, ms: number) {
  timers.push(setTimeout(fn, ms));
}

function stopRecorder() {
  recorder?.stop();
  recorder = null;
  // The wake word's microphone stays open; its audio stops going anywhere.
  forwarding = false;
}

function finish(delayMs = DISMISS_AFTER_MS) {
  clearTimers();
  stopRecorder();
  later(() => {
    if (snapshot.state !== "idle") set(IDLE);
  }, delayMs);
}

function fail(message: string) {
  // After the chime there is nothing left to spoil, and after a first error the
  // first message is the one worth keeping.
  if (snapshot.state === "done" || snapshot.state === "error") return;
  clearTimers();
  stopRecorder();
  set({ state: "error", errorMessage: message, slowHint: "none" });
  void playCue("failure");
  if (wakeWanted || appTurn)
    later(() => {
      if (snapshot.state === "error") set(IDLE);
    }, WAKE_ERROR_DISMISS_MS);
}

const ERROR_TEXT: Record<string, string> = {
  busy: "The display is already listening.",
  "ha-disconnected": "Lost the connection to Home Assistant.",
  "no-speech": "I didn't hear anything.",
  timeout: "The assistant took too long to answer.",
  unknown_pipeline: "The configured voice pipeline no longer exists.",
  ha_unreachable: "Home Assistant isn't reachable.",
  "run-rejected": "Home Assistant refused to start the voice pipeline.",
  disconnected: "The Frame14 app has lost its connection to the add-on.",
};

/**
 * Ollama's failure when its model directory goes unreadable is a bare client
 * error, not a Home Assistant one, so it arrives as opaque text. Name it, or the
 * panel just says "something went wrong" for a week.
 */
function describeError(code: string, message?: string): string {
  if (message && /model is required|status code: 400/i.test(message)) {
    return "The language model isn't responding. Check that Ollama can read its model files.";
  }
  return ERROR_TEXT[code] ?? message ?? "Something went wrong.";
}

function play(url: string) {
  if (!audioEl) audioEl = new Audio();
  const el = audioEl;
  el.src = url;
  el.onended = () => finish();
  void el.play().catch(() => {
    // Stopped for a newer turn, which this must not put away.
    if (el !== audioEl) return;
    // Autoplay should be permitted — the origin has microphone permission and
    // the turn began with a tap — but never lose the answer if it isn't.
    set({ audioBlocked: true });
    finish(6_000);
  });
}

function onEvent(event: { type: string; data?: Record<string, unknown> }) {
  const { type, data } = event;

  switch (type) {
    case "run-start":
      set({ state: "listening" });
      break;

    case "stt-vad-end":
      // Speech ended: close the mic immediately so the model isn't waiting on us.
      endSpeech();
      break;

    case "stt-end": {
      const text = (data?.stt_output as { text?: string })?.text ?? "";
      set({ transcript: text });
      break;
    }

    case "intent-start":
      set({ state: "thinking" });
      later(() => {
        if (snapshot.state === "thinking") set({ slowHint: "still-thinking" });
      }, STILL_THINKING_MS);
      later(() => {
        if (snapshot.state === "thinking") set({ slowHint: "waking-model" });
      }, WAKING_MODEL_MS);
      break;

    case "intent-end": {
      const output = data?.intent_output as
        | { response?: { speech?: { plain?: { speech?: string } } } }
        | undefined;
      const speech = output?.response?.speech?.plain?.speech;
      if (speech) set({ reply: speech, slowHint: "none" });
      conversationExpiry = Date.now() + CONVERSATION_TTL_MS;

      // The server decides when a tone says it better than a sentence.
      const cue = data?.cue as ReplyCue | null | undefined;
      if (cue === "success") {
        set({ state: "done", slowHint: "none" });
        void playCue("success").then(() => {
          if (snapshot.state === "done") finish();
        });
      } else if (cue === "failure") {
        set({ reply: "" });
        fail(speech || "Something went wrong.");
      }
      break;
    }

    case "tts-end": {
      // A cue already answered; this reply was never meant to be heard.
      if (snapshot.state === "done" || snapshot.state === "error") break;
      const url = (data?.tts_output as { audioUrl?: string })?.audioUrl ?? null;
      set({ state: "speaking", audioUrl: url, slowHint: "none" });
      if (url) play(url);
      else finish(6_000);
      break;
    }

    case "error": {
      const code = (data?.code as string) ?? "unknown";
      fail(describeError(code, data?.message as string));
      break;
    }

    case "run-end":
      // Terminal for the pipeline, but the reply may still be playing — and
      // a turn at its end may already be on its way out: a chime that ended
      // first set finish's timer, a failure its own (0.184.0). Clearing those
      // left the overlay up for good, and a device listening for the wake
      // word deaf until someone tapped it away.
      if (snapshot.state !== "done" && snapshot.state !== "speaking" && snapshot.state !== "error")
        clearTimers();
      stopRecorder();
      if (snapshot.state === "thinking" || snapshot.state === "arming") finish();
      break;
  }
}

let wired = false;
function wire() {
  if (wired) return;
  wired = true;
  socket.on("assist:event", onEvent);
  socket.on("assist:error", (payload: { code: string; message?: string }) => {
    fail(describeError(payload?.code ?? "unknown", payload?.message));
  });
}

function micErrorText(err: unknown): string {
  const code = (err as MicError)?.code;
  return code === "denied"
    ? "Microphone access is blocked. Allow it for this site in the browser's settings."
    : code === "no-device"
      ? "No microphone found on this display."
      : "Could not open the microphone.";
}

/** What was said is all there is. The app ends its own sound. */
function endSpeech() {
  stopRecorder();
  if (!appTurn) socket.emit("assist:audio_end");
  set({ state: "transcribing" });
}

function limitSpeech() {
  later(() => {
    if (snapshot.state === "listening") endSpeech();
  }, MAX_RECORD_MS);
}

export async function startVoiceTurn() {
  if (snapshot.state !== "idle" && snapshot.state !== "error") return;
  wire();
  clearTimers();
  // Over an app's failed turn: it is told before ours begins.
  endAppTurn();
  set({ ...IDLE, state: "arming" });

  if (wakeMic) {
    // Listening for the wake word already: the tap's turn on the same
    // microphone, in place of the run waiting for the word. A tap lets the
    // browser's held-back audio go, too.
    stopListening();
    wakeMic.resume();
    forwarding = true;
  } else {
    // getUserMedia first, while the tap is still the active user gesture.
    try {
      recorder = await startRecording({
        onChunk: (pcm) => socket.emit("assist:audio", pcm),
      });
    } catch (err) {
      fail(micErrorText(err));
      return;
    }
  }

  // The server holds the conversation id; the panel only decides when it has
  // gone stale, so a stranger's turn doesn't inherit the last one's context.
  const reset = Date.now() >= conversationExpiry;
  if (reset) conversationExpiry = 0;

  socket.emit("assist:start", { reset }, (ack: { ok: boolean; code?: string }) => {
    if (ack?.ok) return;
    stopRecorder();
    fail(describeError(ack?.code ?? "unknown"));
  });

  limitSpeech();
}

export function cancelVoiceTurn() {
  clearTimers();
  stopRecorder();
  if (audioEl) {
    audioEl.pause();
    audioEl.onended = null;
  }
  if (appTurn) window.fully?.cancelVoice?.();
  else socket.emit("assist:cancel");
  set(IDLE);
}

// ── The wake word (0.184.0) ─────────────────────────────────────────────────
//
// A device that listens (`setWakeListening(true)`: the Voice card's switch,
// with a pipeline that has a wake word) keeps a microphone open while the page
// is on screen, and while no turn is under way streams it to the server
// (`assist:listen`, then `assist:audio`), which runs the pipeline from its
// wake word stage: Home Assistant's engine does the listening. When it hears
// the word the server says so (`assist:wake` heard) and the run goes on as a
// turn: the overlay opens, listening, on the same audio. When the turn is
// over — or a tap's turn, which takes the microphone over — the device listens
// again. A listening run that ends (`assist:wake` ended) is listened again at
// once when it ran its course, and after a wait, doubling, when something was
// wrong. Hidden, the page stops listening and closes the microphone.

export type WakeStatus = "off" | "starting" | "listening" | "waiting-for-tap" | "paused" | "error";

export interface WakeSnapshot {
  status: WakeStatus;
  /** Why it isn't listening, where status is "error". */
  message: string | null;
}

const WAKE_OFF: WakeSnapshot = { status: "off", message: null };
// A run's own ends: no word in an hour of quiet, the run's hour up, its end.
const ROUTINE_ENDS = new Set(["wake-word-timeout", "timeout", "run-end", "busy"]);
const RELISTEN_MIN_MS = 2_000;
const RELISTEN_MAX_MS = 60_000;

let wake: WakeSnapshot = WAKE_OFF;
const wakeListeners = new Set<(s: WakeSnapshot) => void>();
let wakeWanted = false;
let wakeMic: Recorder | null = null;
let wakeOpening = false;
let wakeRunUp = false; // a listening run asked for, and not yet ended
let wakeError: string | null = null;
let forwarding = false; // the wake microphone's audio goes to the server
let relistenTimer: ReturnType<typeof setTimeout> | null = null;
let relistenWait = 0;

export function getWakeSnapshot() {
  return wake;
}

export function subscribeWake(fn: (s: WakeSnapshot) => void) {
  wakeListeners.add(fn);
  return () => wakeListeners.delete(fn);
}

function showWake() {
  const next: WakeSnapshot = !wakeWanted
    ? WAKE_OFF
    : appListens()
      ? appWake
      : document.visibilityState !== "visible"
        ? { status: "paused", message: null }
        : wakeError
          ? { status: "error", message: wakeError }
          : wakeMic?.waiting
            ? { status: "waiting-for-tap", message: null }
            : wakeMic && (wakeRunUp || snapshot.state !== "idle")
              ? { status: "listening", message: null }
              : { status: "starting", message: null };
  if (next.status === wake.status && next.message === wake.message) return;
  wake = next;
  for (const fn of wakeListeners) fn(wake);
}

const WAKE_ERROR_TEXT: Record<string, string> = {
  "no-wake-word": "The voice pipeline has no wake word. Pick one for it in Home Assistant's Voice assistants settings.",
  listeners: "Three displays are listening already.",
  denied:
    "Android hasn't let the Frame14 app use the microphone. Five taps in the top left corner open the app's settings.",
  "no-device": "The Frame14 app can't open this tablet's microphone.",
  "no-answer": "The add-on didn't answer the Frame14 app.",
  "ha-disconnected": "Home Assistant isn't reachable.",
  ha_unreachable: "Home Assistant isn't reachable.",
};

function wakeErrorText(code: string, message?: string): string {
  if (code === "run-rejected")
    return `Home Assistant wouldn't listen${message ? `: ${message}` : "."}`;
  return WAKE_ERROR_TEXT[code] ?? describeError(code, message);
}

function clearRelisten() {
  if (relistenTimer) clearTimeout(relistenTimer);
  relistenTimer = null;
}

function scheduleListen(ms: number) {
  clearRelisten();
  relistenTimer = setTimeout(() => {
    relistenTimer = null;
    listen();
  }, ms);
}

function listen() {
  clearRelisten();
  // A turn is under way: listening comes back when it is over.
  if (!wakeMic || wakeRunUp || !socket.connected || snapshot.state !== "idle") return;
  wakeRunUp = true;
  forwarding = true;
  const reset = Date.now() >= conversationExpiry;
  if (reset) conversationExpiry = 0;
  socket.emit("assist:listen", { reset }, (ack: { ok: boolean; code?: string; message?: string }) => {
    if (ack?.ok) {
      wakeError = null;
      showWake();
      return;
    }
    listeningEnded(ack?.code ?? "unknown", ack?.message);
  });
  showWake();
}

/** The listening run is over: listen again, at once or after a wait. */
function listeningEnded(code: string, message?: string) {
  wakeRunUp = false;
  forwarding = false;
  if (ROUTINE_ENDS.has(code)) {
    relistenWait = 0;
    wakeError = null;
    scheduleListen(code === "busy" ? RELISTEN_MIN_MS : 0);
  } else {
    relistenWait = Math.min(RELISTEN_MAX_MS, Math.max(RELISTEN_MIN_MS, relistenWait * 2));
    wakeError = wakeErrorText(code, message);
    scheduleListen(relistenWait);
  }
  showWake();
}

/** Stops the listening run, if there is one; the microphone stays open. */
function stopListening() {
  clearRelisten();
  if (wakeRunUp) socket.emit("assist:listen_stop");
  wakeRunUp = false;
  forwarding = false;
}

function onWake(msg: { type: string; code?: string; message?: string }) {
  if (msg?.type === "heard") {
    // The run is a turn now, and this is its start: as a tap's, listening.
    wakeRunUp = false;
    relistenWait = 0;
    if (!wakeMic) return;
    clearTimers();
    set({ ...IDLE, state: "listening" });
    limitSpeech();
    showWake();
    return;
  }
  if (msg?.type === "ended" && wakeRunUp) listeningEnded(msg.code ?? "unknown", msg.message);
}

/** A tap anywhere on the page lets held-back audio go. */
function onTapForAudio() {
  wakeMic?.resume();
}

async function openWake() {
  if (!wakeWanted || wakeMic || wakeOpening || document.visibilityState !== "visible") return;
  wakeOpening = true;
  showWake();
  try {
    const mic = await startRecording({
      onChunk: (pcm) => {
        if (forwarding) socket.emit("assist:audio", pcm);
      },
      fromTap: false,
      onWaiting: () => showWake(),
    });
    // Turned off or hidden while the microphone opened.
    if (!wakeWanted || document.visibilityState !== "visible") {
      mic.stop();
      return;
    }
    wakeMic = mic;
    wakeError = null;
    listen();
  } catch (err) {
    wakeError = micErrorText(err);
  } finally {
    wakeOpening = false;
    showWake();
  }
}

function closeWake() {
  stopListening();
  // A turn the word began is cut short: what was said so far is all there is.
  if (wakeMic && snapshot.state === "listening") socket.emit("assist:audio_end");
  wakeMic?.stop();
  wakeMic = null;
  wakeError = null;
  showWake();
}

let wakeWired = false;
function wireWake() {
  if (wakeWired) return;
  wakeWired = true;
  wire();
  socket.on("assist:wake", onWake);
  // The server let the listening run go with the connection; a new one
  // listens again.
  socket.on("disconnect", () => {
    clearRelisten();
    wakeRunUp = false;
    forwarding = false;
    showWake();
  });
  socket.on("connect", () => {
    if (wakeMic) scheduleListen(0);
  });
  document.addEventListener("visibilitychange", () => {
    if (!wakeWanted) return;
    if (document.visibilityState === "visible") void openWake();
    else closeWake();
  });
  document.addEventListener("pointerdown", onTapForAudio, { capture: true });
  document.addEventListener("keydown", onTapForAudio, { capture: true });
}

/**
 * Listen for the wake word, or stop (0.184.0). Layout calls it with this
 * device's setting, where there is a microphone and the pipeline has a word.
 * In an app that listens, the app is told instead.
 */
export function setWakeListening(on: boolean) {
  if (appListens()) {
    tellApp(on);
    return;
  }
  if (on === wakeWanted) return;
  wakeWanted = on;
  wireWake();
  if (on) void openWake();
  else closeWake();
  showWake();
}

// ── The app's listening ─────────────────────────────────────────────────────
//
// The app holds the microphone and the run, so nothing here opens one or says
// anything on this page's socket for its turns. It is told whether to listen,
// when its turn has left the screen and when somebody tapped it away; it
// sends `frame14-app` events: how the listening goes, the word heard, and
// the turn's events as the add-on sent them.

type AppMessage =
  | { type: "listening"; status: Exclude<WakeStatus, "waiting-for-tap">; code?: string; message?: string }
  | { type: "heard" }
  | { type: "event"; event: { type: string; data?: Record<string, unknown> } }
  | { type: "error"; error: { code: string; message?: string } };

const APP_STARTING: WakeSnapshot = { status: "starting", message: null };
let appWake = APP_STARTING;
// Null until this page has said: the app must hear the first answer, a "no"
// too, which is where wakeWanted starts.
let appTold: boolean | null = null;

function onApp(e: Event) {
  const msg = (e as CustomEvent<AppMessage>).detail;
  switch (msg?.type) {
    case "listening":
      appWake =
        msg.status === "error"
          ? { status: "error", message: wakeErrorText(msg.code ?? "unknown", msg.message) }
          : msg.status === "off"
            ? APP_STARTING
            : { status: msg.status, message: null };
      showWake();
      break;
    case "heard":
      heardByApp();
      break;
    // A turn tapped away, or given up to a tap on the mic, may still have
    // something on its way.
    case "event":
      if (appTurn) onEvent(msg.event);
      break;
    case "error":
      if (appTurn) fail(describeError(msg.error?.code ?? "unknown", msg.error?.message));
      break;
  }
}

function heardByApp() {
  clearTimers();
  // An earlier turn's reply may still be playing: this one takes over.
  if (audioEl) {
    audioEl.pause();
    audioEl.onended = null;
    audioEl = null;
  }
  stopRecorder();
  appTurn = true;
  set({ ...IDLE, state: "listening" });
  limitSpeech();
}

function tellApp(on: boolean) {
  if (on === appTold) return;
  appTold = wakeWanted = on;
  // Before the call: the app answers it.
  window.addEventListener("frame14-app", onApp);
  window.fully?.listenForWakeWord?.(on);
  showWake();
}
