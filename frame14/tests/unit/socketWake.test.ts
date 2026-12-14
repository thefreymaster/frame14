import { describe, expect, it, vi } from "vitest";
import {
  createSocketLife,
  ECHO_TIMEOUT_MS,
  FRESH_ATTEMPT_MS,
  LONG_AWAY_MS,
} from "../../src/lib/socketWake";

// The socket as socketWake sees it: connected or not, its connection's id,
// the timed echo's ack — answered by hand — and the manager's word that
// socket.io is trying again by itself.
function fakeSocket(connected: boolean) {
  const acks: Array<(err: Error | null) => void> = [];
  const retries: Array<() => void> = [];
  return {
    connected,
    id: "first" as string | undefined,
    connect: vi.fn(),
    disconnect: vi.fn(),
    timeout: vi.fn(() => ({
      emit: vi.fn((_event: string, ack: (err: Error | null) => void) => acks.push(ack)),
    })),
    io: { on: vi.fn((_event: string, fn: () => void) => retries.push(fn)) },
    acks,
    retries,
  };
}

// The clock on the wall, moved by hand.
function wallClock() {
  let t = 1_800_000_000_000;
  const now = () => t;
  return Object.assign(now, { pass: (ms: number) => void (t += ms) });
}

/** A life already joined, with the launch's own connection long behind it. */
function joined(connected: boolean) {
  const s = fakeSocket(connected);
  const now = wallClock();
  const life = createSocketLife(s, now);
  life.start();
  s.connect.mockClear();
  now.pass(FRESH_ATTEMPT_MS + 1);
  return { s, now, life };
}

const timedOut = new Error("operation has timed out");

describe("the socket joining (0.185.1)", () => {
  it("joins when the app has mounted, once", () => {
    const s = fakeSocket(false);
    const life = createSocketLife(s, wallClock());
    expect(s.connect).not.toHaveBeenCalled();
    life.start();
    life.start();
    expect(s.connect).toHaveBeenCalledTimes(1);
  });

  it("is left alone by the page's returns until it has been started", () => {
    const s = fakeSocket(false);
    const life = createSocketLife(s, wallClock());
    life.wake();
    life.wake(LONG_AWAY_MS);
    expect(s.connect).not.toHaveBeenCalled();
    expect(s.disconnect).not.toHaveBeenCalled();
  });

  it("leaves a launch's connection, still on its way, to arrive", () => {
    const s = fakeSocket(false);
    const now = wallClock();
    const life = createSocketLife(s, now);
    life.start();
    now.pass(150);
    life.wake();
    expect(s.disconnect).not.toHaveBeenCalled();
    expect(s.connect).toHaveBeenCalledTimes(1);
    // Still not there well after a handshake's time: a fresh one.
    now.pass(FRESH_ATTEMPT_MS);
    life.wake();
    expect(s.disconnect).toHaveBeenCalledTimes(1);
    expect(s.connect).toHaveBeenCalledTimes(2);
  });
});

describe("the socket on the page's return (0.139)", () => {
  it("opens a fresh connection when the socket is down", () => {
    const { s, life } = joined(false);
    life.wake();
    expect(s.disconnect).toHaveBeenCalledTimes(1);
    expect(s.connect).toHaveBeenCalledTimes(1);
    expect(s.timeout).not.toHaveBeenCalled();
  });

  it("doesn't start over a connection it has just asked for, or one socket.io is making", () => {
    const { s, now, life } = joined(false);
    life.wake();
    now.pass(200);
    life.wake();
    expect(s.connect).toHaveBeenCalledTimes(1);
    // socket.io's own next try, said by its manager, counts the same.
    now.pass(FRESH_ATTEMPT_MS + 1);
    s.retries[0]();
    now.pass(200);
    life.wake();
    expect(s.connect).toHaveBeenCalledTimes(1);
  });

  it("asks a connected socket for an echo, and reconnects only when none comes", () => {
    const { s, life } = joined(true);
    life.wake();
    expect(s.timeout).toHaveBeenCalledWith(ECHO_TIMEOUT_MS);
    expect(s.acks).toHaveLength(1);
    s.acks[0](null);
    expect(s.disconnect).not.toHaveBeenCalled();
    life.wake();
    s.acks[1](timedOut);
    expect(s.disconnect).toHaveBeenCalledTimes(1);
    expect(s.connect).toHaveBeenCalledTimes(1);
  });

  it("asks once at a time", () => {
    const { s, life } = joined(true);
    life.wake();
    life.wake();
    expect(s.acks).toHaveLength(1);
  });

  it("keeps a connection socket.io made while the echo was out", () => {
    const { s, life } = joined(true);
    life.wake();
    // The old connection went down with the echo in it; a new one is up.
    s.id = "second";
    s.acks[0](timedOut);
    expect(s.disconnect).not.toHaveBeenCalled();
    expect(s.connect).not.toHaveBeenCalled();
  });

  it("after a long absence opens a fresh connection at once, the old one not asked", () => {
    const { s, life } = joined(true);
    life.wake(LONG_AWAY_MS);
    expect(s.timeout).not.toHaveBeenCalled();
    expect(s.disconnect).toHaveBeenCalledTimes(1);
    expect(s.connect).toHaveBeenCalledTimes(1);
  });
});

describe("a command as the page comes back (0.185.1)", () => {
  it("goes at once while nothing is being asked", () => {
    const { life } = joined(true);
    const send = vi.fn();
    life.whenChecked(send);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("waits for the echo's answer, then goes", async () => {
    const { s, life } = joined(true);
    life.wake();
    const send = vi.fn();
    life.whenChecked(send);
    expect(send).not.toHaveBeenCalled();
    s.acks[0](null);
    await Promise.resolve();
    expect(send).toHaveBeenCalledTimes(1);
    // And the next one doesn't wait.
    life.whenChecked(send);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("goes after the fresh connection has been asked for when no answer comes", async () => {
    const { s, life } = joined(true);
    life.wake();
    const order: string[] = [];
    s.connect.mockImplementation(() => order.push("connect"));
    life.whenChecked(() => order.push("send"));
    s.acks[0](timedOut);
    await Promise.resolve();
    // socket.io keeps what is sent while it connects, and sends it then.
    expect(order).toEqual(["connect", "send"]);
  });
});

describe("listening for the page's returns", () => {
  function listening(connected: boolean) {
    const { s, now, life } = joined(connected);
    const doc = { addEventListener: vi.fn(), visibilityState: "visible" as DocumentVisibilityState };
    const win = { addEventListener: vi.fn() };
    const handlers = life.install(doc, win);
    return { s, now, doc, win, ...handlers };
  }

  it("listens for the page showing again, a restored page and the network", () => {
    const { doc, win, onVisibility, onPageShow, onOnline } = listening(true);
    expect(doc.addEventListener).toHaveBeenCalledWith("visibilitychange", onVisibility);
    expect(win.addEventListener).toHaveBeenCalledWith("pageshow", onPageShow);
    expect(win.addEventListener).toHaveBeenCalledWith("online", onOnline);
  });

  it("asks a socket that was out of sight a moment, and replaces one that was away long", () => {
    const { s, now, doc, onVisibility } = listening(true);
    doc.visibilityState = "hidden";
    onVisibility();
    expect(s.timeout).not.toHaveBeenCalled();
    now.pass(4_000);
    doc.visibilityState = "visible";
    onVisibility();
    expect(s.acks).toHaveLength(1);
    expect(s.disconnect).not.toHaveBeenCalled();
    s.acks[0](null);

    doc.visibilityState = "hidden";
    onVisibility();
    now.pass(LONG_AWAY_MS);
    doc.visibilityState = "visible";
    onVisibility();
    expect(s.acks).toHaveLength(1);
    expect(s.disconnect).toHaveBeenCalledTimes(1);
    expect(s.connect).toHaveBeenCalledTimes(1);
  });

  it("takes a page's first pageshow for no return, and a restored page for a long one", () => {
    const { s, onPageShow } = listening(true);
    // Right after `load`, on every launch: until 0.185.1 this dropped the
    // launch's handshake and began another.
    onPageShow({ persisted: false });
    expect(s.timeout).not.toHaveBeenCalled();
    expect(s.disconnect).not.toHaveBeenCalled();
    onPageShow({ persisted: true });
    expect(s.disconnect).toHaveBeenCalledTimes(1);
    expect(s.connect).toHaveBeenCalledTimes(1);
  });

  it("checks when the network comes back, while the page is in sight", () => {
    const { s, doc, onOnline } = listening(true);
    doc.visibilityState = "hidden";
    onOnline();
    expect(s.timeout).not.toHaveBeenCalled();
    doc.visibilityState = "visible";
    onOnline();
    expect(s.acks).toHaveLength(1);
  });
});
