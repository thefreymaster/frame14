// lib/assistChat (0.183.0): the Chat page's conversation — a question posted,
// its reply read off the streamed lines, the conversation's id kept and sent
// with the next, and what the page shows when it goes wrong or is stopped.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Chat = typeof import("../../src/lib/assistChat");

/** An answer the test writes a line at a time, as routes/assist.js streams one. */
function answer(signal?: AbortSignal | null) {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c;
    },
  });
  // As a real fetch does: aborted, the body's read rejects.
  signal?.addEventListener("abort", () =>
    controller.error(new DOMException("The operation was aborted.", "AbortError")),
  );
  const encoder = new TextEncoder();
  return {
    response: new Response(body, {
      status: 200,
      headers: { "Content-Type": "application/x-ndjson" },
    }),
    line(value: unknown) {
      controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
    },
    raw(text: string) {
      controller.enqueue(encoder.encode(text));
    },
    close() {
      controller.close();
    },
  };
}

type Answer = ReturnType<typeof answer>;
let answers: Answer[];
let requests: { body: { text: string; conversationId: string | null }; signal: AbortSignal }[];
let fetchMock: ReturnType<typeof vi.fn>;

async function fresh(): Promise<Chat> {
  vi.resetModules();
  return import("../../src/lib/assistChat");
}

/** Waits for the store to say `check`. */
async function until(chat: Chat, check: (s: ReturnType<Chat["getChatSnapshot"]>) => boolean) {
  for (let i = 0; i < 200; i += 1) {
    if (check(chat.getChatSnapshot())) return;
    await new Promise((r) => setTimeout(r, 0));
  }
  throw new Error(`timed out: ${JSON.stringify(chat.getChatSnapshot())}`);
}

const reply = (chat: Chat) => chat.getChatSnapshot().messages.at(-1);

beforeEach(() => {
  answers = [];
  requests = [];
  fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    requests.push({ body: JSON.parse(init.body as string), signal: init.signal! });
    const a = answer(init.signal);
    answers.push(a);
    return a.response;
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("sendChat", () => {
  it("posts the question, draws the reply as it is written, and keeps the conversation", async () => {
    const chat = await fresh();
    const done = chat.sendChat("  Is the garage open?  ");
    expect(chat.getChatSnapshot()).toMatchObject({ busy: true });
    expect(chat.getChatSnapshot().messages).toMatchObject([
      { role: "user", text: "Is the garage open?" },
      { role: "assistant", text: "", status: "waiting" },
    ]);

    await until(chat, () => answers.length === 1);
    expect(fetchMock).toHaveBeenCalledWith("/api/assist/chat", expect.objectContaining({ method: "POST" }));
    expect(requests[0].body).toEqual({ text: "Is the garage open?", conversationId: null });

    answers[0].line({ type: "delta", text: "No, " });
    await until(chat, () => reply(chat)?.text === "No, ");
    expect(reply(chat)).toMatchObject({ status: "streaming" });
    // A line can come in pieces.
    answers[0].raw('{"type":"delta","te');
    answers[0].raw('xt":"it\'s closed."}\n');
    await until(chat, () => reply(chat)?.text === "No, it's closed.");

    answers[0].line({ type: "end", text: "No, it is closed.", conversationId: "01A", startedOver: false, failed: false });
    answers[0].close();
    await done;
    expect(chat.getChatSnapshot()).toMatchObject({ busy: false, conversationId: "01A" });
    expect(reply(chat)).toMatchObject({ text: "No, it is closed.", status: "done" });

    // Kept on the device, and read back by a new page.
    expect(JSON.parse(localStorage.getItem(chat.CHAT_STORAGE_KEY)!)).toMatchObject({
      conversationId: "01A",
      messages: [{ role: "user" }, { role: "assistant", status: "done" }],
    });
    const again = await fresh();
    expect(again.getChatSnapshot()).toMatchObject({ conversationId: "01A", busy: false });
    expect(again.getChatSnapshot().messages).toHaveLength(2);
  });

  it("goes on with the conversation, and marks the question whose reply began a new one", async () => {
    const chat = await fresh();
    const first = chat.sendChat("One");
    await until(chat, () => answers.length === 1);
    answers[0].line({ type: "end", text: "1", conversationId: "01A", startedOver: false, failed: false });
    answers[0].close();
    await first;

    const second = chat.sendChat("Two");
    await until(chat, () => answers.length === 2);
    expect(requests[1].body).toEqual({ text: "Two", conversationId: "01A" });
    answers[1].line({ type: "end", text: "2", conversationId: "01B", startedOver: true, failed: false });
    answers[1].close();
    await second;

    const [one, , two] = chat.getChatSnapshot().messages;
    expect(one).not.toHaveProperty("startedOver");
    expect(two).toMatchObject({ role: "user", text: "Two", startedOver: true });
    expect(chat.getChatSnapshot().conversationId).toBe("01B");
  });

  it("starts the reply over when the agent begins a new message", async () => {
    const chat = await fresh();
    const done = chat.sendChat("Turn on the porch light");
    await until(chat, () => answers.length === 1);
    answers[0].line({ type: "delta", text: "Let me do that." });
    await until(chat, () => reply(chat)?.text === "Let me do that.");
    answers[0].line({ type: "message" });
    answers[0].line({ type: "delta", text: "It's on." });
    await until(chat, () => reply(chat)?.text === "It's on.");
    answers[0].close();
    await done;
  });

  it("asks one question at a time", async () => {
    const chat = await fresh();
    void chat.sendChat("One");
    void chat.sendChat("Two");
    await until(chat, () => answers.length === 1);
    expect(chat.getChatSnapshot().messages.filter((m) => m.role === "user")).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    void chat.sendChat("   ");
    expect(chat.getChatSnapshot().messages).toHaveLength(2);
  });

  it("says what went wrong: the run's failure, a refusal, no server, an answer cut off, Home Assistant's error", async () => {
    const chat = await fresh();
    const failed = chat.sendChat("Hello");
    await until(chat, () => answers.length === 1);
    answers[0].line({ type: "error", code: "intent-failed", message: "Unexpected error during intent recognition" });
    answers[0].close();
    await failed;
    expect(reply(chat)).toMatchObject({ status: "failed", text: "The assistant couldn't answer. Check that the model is running." });

    fetchMock.mockImplementationOnce(async () =>
      new Response(JSON.stringify({ code: "unknown_pipeline", error: "The voice pipeline isn't available." }), { status: 503 }),
    );
    await chat.sendChat("Hello");
    expect(reply(chat)).toMatchObject({ status: "failed", text: "The configured voice pipeline no longer exists." });

    fetchMock.mockImplementationOnce(async () => {
      throw new TypeError("Failed to fetch");
    });
    await chat.sendChat("Hello");
    expect(reply(chat)).toMatchObject({ status: "failed", text: "Couldn't reach Frame14's server." });

    const cut = chat.sendChat("Hello");
    await until(chat, () => answers.length === 2);
    answers[1].line({ type: "delta", text: "Half" });
    answers[1].close();
    await cut;
    expect(reply(chat)).toMatchObject({ status: "failed", text: "The answer was cut off." });

    const refused = chat.sendChat("Open the pod bay doors");
    await until(chat, () => answers.length === 3);
    answers[2].line({ type: "end", text: "Sorry, I couldn't understand that", conversationId: "01A", startedOver: false, failed: true });
    answers[2].close();
    await refused;
    expect(reply(chat)).toMatchObject({ status: "failed", text: "Sorry, I couldn't understand that" });
    expect(chat.getChatSnapshot().busy).toBe(false);
  });
});

describe("stopChat", () => {
  it("stops the reply on its way, keeping what had come", async () => {
    const chat = await fresh();
    const done = chat.sendChat("Tell me a long story");
    await until(chat, () => answers.length === 1);
    answers[0].line({ type: "delta", text: "Once upon" });
    await until(chat, () => reply(chat)?.text === "Once upon");
    chat.stopChat();
    await done;
    expect(requests[0].signal.aborted).toBe(true);
    expect(reply(chat)).toMatchObject({ status: "stopped", text: "Once upon" });
    expect(chat.getChatSnapshot().busy).toBe(false);
  });
});

describe("retryChat", () => {
  it("asks the last question again in place of its failed reply", async () => {
    const chat = await fresh();
    const failed = chat.sendChat("Hello");
    await until(chat, () => answers.length === 1);
    answers[0].line({ type: "error", code: "timeout" });
    answers[0].close();
    await failed;

    chat.retryChat();
    await until(chat, () => answers.length === 2);
    expect(requests[1].body.text).toBe("Hello");
    expect(chat.getChatSnapshot().messages).toMatchObject([
      { role: "user", text: "Hello" },
      { role: "assistant", status: "waiting" },
    ]);
    answers[1].line({ type: "end", text: "Hi!", conversationId: "01A", startedOver: false, failed: false });
    answers[1].close();
    await until(chat, () => !chat.getChatSnapshot().busy);
    expect(chat.getChatSnapshot().messages).toMatchObject([
      { role: "user", text: "Hello" },
      { role: "assistant", text: "Hi!", status: "done" },
    ]);
  });
});

describe("newChat", () => {
  it("forgets the conversation, stopping a reply on its way", async () => {
    const chat = await fresh();
    const first = chat.sendChat("One");
    await until(chat, () => answers.length === 1);
    answers[0].line({ type: "end", text: "1", conversationId: "01A", startedOver: false, failed: false });
    answers[0].close();
    await first;

    void chat.sendChat("Two");
    await until(chat, () => answers.length === 2);
    chat.newChat();
    expect(requests[1].signal.aborted).toBe(true);
    await until(chat, () => !chat.getChatSnapshot().busy);
    expect(chat.getChatSnapshot()).toMatchObject({ messages: [], conversationId: null });
    expect(JSON.parse(localStorage.getItem(chat.CHAT_STORAGE_KEY)!)).toEqual({ conversationId: null, messages: [] });

    const next = chat.sendChat("Three");
    await until(chat, () => answers.length === 3);
    expect(requests[2].body.conversationId).toBeNull();
    answers[2].close();
    await next;
  });
});

describe("what the device kept", () => {
  it("is read back with a reply that was on its way stopped, and anything else ignored", async () => {
    localStorage.setItem(
      "assist-chat",
      JSON.stringify({
        conversationId: "01A",
        messages: [
          { id: "a", role: "user", text: "Hi", at: 1 },
          { id: "b", role: "assistant", text: "Hel", at: 2, status: "streaming" },
          { id: "c", role: "system", text: "?", at: 3 },
          null,
        ],
      }),
    );
    const chat = await fresh();
    expect(chat.getChatSnapshot().messages).toEqual([
      { id: "a", role: "user", text: "Hi", at: 1 },
      { id: "b", role: "assistant", text: "Hel", at: 2, status: "stopped" },
    ]);

    localStorage.setItem("assist-chat", "{not json");
    expect((await fresh()).getChatSnapshot()).toMatchObject({ messages: [], conversationId: null });
  });

  it("keeps the last hundred messages", async () => {
    localStorage.setItem(
      "assist-chat",
      JSON.stringify({
        conversationId: null,
        messages: Array.from({ length: 100 }, (_, i) => ({ id: `m${i}`, role: "user", text: `${i}`, at: i })),
      }),
    );
    const chat = await fresh();
    const done = chat.sendChat("101");
    await until(chat, () => answers.length === 1);
    expect(chat.getChatSnapshot().messages).toHaveLength(chat.MAX_MESSAGES);
    expect(chat.getChatSnapshot().messages[0].text).toBe("2");
    answers[0].close();
    await done;
  });
});

describe("a slow reply", () => {
  it("says it is still thinking, then that the model is waking up, until the first word", async () => {
    vi.useFakeTimers();
    const chat = await fresh();
    void chat.sendChat("Hello");
    await vi.advanceTimersByTimeAsync(0);
    expect(chat.getChatSnapshot().slowHint).toBe("none");
    await vi.advanceTimersByTimeAsync(6_000);
    expect(chat.getChatSnapshot().slowHint).toBe("still-thinking");
    await vi.advanceTimersByTimeAsync(14_000);
    expect(chat.getChatSnapshot().slowHint).toBe("waking-model");
    answers[0].line({ type: "delta", text: "Hi" });
    await vi.advanceTimersByTimeAsync(0);
    expect(chat.getChatSnapshot().slowHint).toBe("none");
    answers[0].close();
    await vi.advanceTimersByTimeAsync(0);
    expect(chat.getChatSnapshot().busy).toBe(false);
  });
});
