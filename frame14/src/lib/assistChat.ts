/**
 * The Chat page's conversation (0.183.0): questions typed to the voice
 * pipeline's own assistant, the local model the mic talks to, and its replies
 * as it writes them.
 *
 * A module-level store, as lib/voiceAssist is: `sendChat` is the one writer of
 * a reply, components subscribe (useAssistChat). A question is one
 * `POST /api/assist/chat`, whose answer is streamed a JSON line at a time
 * (routes/assist.js): pieces of the reply, then the reply whole with the
 * conversation it belongs to. This device keeps the conversation — its words
 * and Home Assistant's id for it — in localStorage, so it is there after a
 * reload or a visit to another page; Home Assistant keeps what the assistant
 * remembers, and forgets it after a few quiet minutes: a reply that comes
 * back in a new conversation marks its question (`startedOver`), and the
 * page says so above it.
 */

export type AssistantStatus =
  /** Asked; nothing written yet. */
  | "waiting"
  /** Being written. */
  | "streaming"
  | "done"
  /** No reply, or Home Assistant's answer was an error: `text` says what. */
  | "failed"
  /** Stopped from the page before it was done: `text` is what had come. */
  | "stopped";

export interface UserMessage {
  id: string;
  role: "user";
  text: string;
  at: number;
  /** The reply came in a new conversation: the assistant forgot what came before. */
  startedOver?: boolean;
}

export interface AssistantMessage {
  id: string;
  role: "assistant";
  text: string;
  at: number;
  status: AssistantStatus;
}

export type ChatMessage = UserMessage | AssistantMessage;

export type ChatSlowHint = "none" | "still-thinking" | "waking-model";

export interface ChatSnapshot {
  messages: ChatMessage[];
  /** Home Assistant's id for the conversation, once a reply has named one. */
  conversationId: string | null;
  /** A reply is on its way: one question at a time. */
  busy: boolean;
  /** Nothing has come for a while (the voice overlay's hints). */
  slowHint: ChatSlowHint;
}

/** A line of the streamed answer (routes/assist.js). */
type ChatLine =
  | { type: "message" }
  | { type: "delta"; text: string }
  | {
      type: "end";
      text: string;
      conversationId: string | null;
      startedOver: boolean;
      failed: boolean;
    }
  | { type: "error"; code: string; message?: string };

export const CHAT_STORAGE_KEY = "assist-chat";
/** The most messages kept: the oldest go first. */
export const MAX_MESSAGES = 100;
/** The server's limit on a question (routes/assist.js's CHAT_MAX_TEXT). */
export const MAX_QUESTION = 2_000;
const STILL_THINKING_MS = 6_000;
const WAKING_MODEL_MS = 20_000;

const ERROR_TEXT: Record<string, string> = {
  busy: "The assistant is answering too many questions at once. Try again in a moment.",
  "ha-disconnected": "Lost the connection to Home Assistant.",
  timeout: "The assistant took too long to answer.",
  unknown_pipeline: "The configured voice pipeline no longer exists.",
  ha_unreachable: "Home Assistant isn't reachable.",
  "run-rejected": "Home Assistant refused to start the voice pipeline.",
  // Home Assistant's own words for it ("Unexpected error during intent
  // recognition") say nothing a person can act on.
  "intent-failed":
    "The assistant couldn't answer. Check that the model is running.",
  network: "Couldn't reach Frame14's server.",
  "cut-off": "The answer was cut off.",
};

export function describeChatError(code: string, message?: string): string {
  return ERROR_TEXT[code] ?? (message || "Something went wrong.");
}

let seq = 0;
/** Unique on this page: crypto.randomUUID needs https, and the frame may be on http. */
const newId = () => `${Date.now().toString(36)}-${(seq += 1)}`;

function load(): Pick<ChatSnapshot, "messages" | "conversationId"> {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return { messages: [], conversationId: null };
    const saved = JSON.parse(raw) as Partial<ChatSnapshot>;
    const messages = Array.isArray(saved.messages)
      ? saved.messages.filter(
          (m): m is ChatMessage =>
            m != null &&
            typeof m.id === "string" &&
            typeof m.text === "string" &&
            (m.role === "user" || m.role === "assistant"),
        )
      : [];
    return {
      // A reply the page was reading when it went is over.
      messages: messages.map((m) =>
        m.role === "assistant" &&
        (m.status === "waiting" || m.status === "streaming")
          ? { ...m, status: "stopped" }
          : m,
      ),
      conversationId:
        typeof saved.conversationId === "string" ? saved.conversationId : null,
    };
  } catch {
    return { messages: [], conversationId: null };
  }
}

let snapshot: ChatSnapshot = { ...load(), busy: false, slowHint: "none" };
const listeners = new Set<() => void>();
let controller: AbortController | null = null;
let timers: ReturnType<typeof setTimeout>[] = [];

export function getChatSnapshot(): ChatSnapshot {
  return snapshot;
}

export function subscribeChat(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function set(patch: Partial<ChatSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  for (const fn of listeners) fn();
}

function save() {
  try {
    localStorage.setItem(
      CHAT_STORAGE_KEY,
      JSON.stringify({
        conversationId: snapshot.conversationId,
        messages: snapshot.messages,
      }),
    );
  } catch {
    // Storage full or refused: the conversation lasts as long as the page.
  }
}

function update(
  id: string,
  patch: Partial<AssistantMessage> | Partial<UserMessage>,
) {
  set({
    messages: snapshot.messages.map((m) =>
      m.id === id ? ({ ...m, ...patch } as ChatMessage) : m,
    ),
  });
}

function clearTimers() {
  for (const t of timers) clearTimeout(t);
  timers = [];
}

/** The answer's lines as they arrive; a line that isn't JSON is skipped. */
async function* readLines(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<ChatLine> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const parse = (line: string): ChatLine | null => {
    try {
      return JSON.parse(line) as ChatLine;
    } catch {
      return null;
    }
  };
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let end;
    while ((end = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, end).trim();
      buffer = buffer.slice(end + 1);
      const parsed = line ? parse(line) : null;
      if (parsed) yield parsed;
    }
  }
  const rest = (buffer + decoder.decode()).trim();
  const parsed = rest ? parse(rest) : null;
  if (parsed) yield parsed;
}

class ChatError extends Error {
  code: string;
  constructor(code: string, message?: string) {
    super(message);
    this.code = code;
  }
}

/**
 * Asks the assistant `text`, going on with this device's conversation. One
 * question at a time: while a reply is on its way this does nothing.
 */
export async function sendChat(text: string): Promise<void> {
  const question = text.trim().slice(0, MAX_QUESTION);
  if (!question || snapshot.busy) return;

  const asked: UserMessage = {
    id: newId(),
    role: "user",
    text: question,
    at: Date.now(),
  };
  const reply: AssistantMessage = {
    id: newId(),
    role: "assistant",
    text: "",
    at: Date.now(),
    status: "waiting",
  };
  set({
    messages: [...snapshot.messages, asked, reply].slice(-MAX_MESSAGES),
    busy: true,
    slowHint: "none",
  });
  save();

  const abort = new AbortController();
  controller = abort;
  clearTimers();
  const hint = (slowHint: ChatSlowHint) => () => {
    const now = snapshot.messages.find((m) => m.id === reply.id);
    if (now?.role === "assistant" && now.status === "waiting")
      set({ slowHint });
  };
  timers.push(setTimeout(hint("still-thinking"), STILL_THINKING_MS));
  timers.push(setTimeout(hint("waking-model"), WAKING_MODEL_MS));

  let written = "";
  let ended = false;
  try {
    let res: Response;
    try {
      res = await fetch("/api/assist/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: question,
          conversationId: snapshot.conversationId,
        }),
        signal: abort.signal,
      });
    } catch (err) {
      if (abort.signal.aborted) throw err;
      throw new ChatError("network");
    }
    if (!res.ok || !res.body) {
      const body = (await res.json().catch(() => ({}))) as {
        code?: string;
        error?: string;
      };
      throw new ChatError(body.code ?? "unknown", body.error);
    }

    for await (const line of readLines(res.body)) {
      if (line.type === "message") {
        // The agent starts a new message (after a tool call): what it wrote
        // before was its preamble, and the reply starts over.
        written = "";
        update(reply.id, { text: "", status: "streaming" });
      } else if (line.type === "delta") {
        written += line.text;
        if (snapshot.slowHint !== "none") set({ slowHint: "none" });
        update(reply.id, { text: written, status: "streaming" });
      } else if (line.type === "end") {
        ended = true;
        update(reply.id, {
          text: line.text || written || "Done.",
          status: line.failed ? "failed" : "done",
        });
        if (line.startedOver) update(asked.id, { startedOver: true });
        set({ conversationId: line.conversationId ?? snapshot.conversationId });
      } else if (line.type === "error") {
        throw new ChatError(line.code, line.message);
      }
    }
    if (!ended) throw new ChatError("cut-off");
  } catch (err) {
    if (abort.signal.aborted) {
      update(reply.id, { text: written, status: "stopped" });
    } else {
      const { code, message } =
        err instanceof ChatError
          ? err
          : { code: "cut-off", message: undefined };
      update(reply.id, {
        text: describeChatError(code, message),
        status: "failed",
      });
    }
  } finally {
    clearTimers();
    if (controller === abort) controller = null;
    set({ busy: false, slowHint: "none" });
    save();
  }
}

/** Stops the reply on its way: the server cancels the run. */
export function stopChat(): void {
  controller?.abort();
}

/**
 * Asks the last question again, in place of its failed or stopped reply: the
 * two go, and come back as a new question at the end (where they were).
 */
export function retryChat(): void {
  if (snapshot.busy) return;
  const n = snapshot.messages.length;
  const reply = snapshot.messages[n - 1];
  const asked = snapshot.messages[n - 2];
  if (reply?.role !== "assistant" || asked?.role !== "user") return;
  set({ messages: snapshot.messages.slice(0, -2) });
  void sendChat(asked.text);
}

/** A new conversation: this one's words go, and the assistant starts afresh. */
export function newChat(): void {
  controller?.abort();
  set({ messages: [], conversationId: null });
  save();
}
