import { act, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "./helpers/render";

// A page's live states: each entity subscribed to once, however many parts
// of the page watch it, and the whole set again on every connect. Before
// 0.182.2 a launch's subscribes went out twice — socket.io-client sends what
// was emitted while it was down as it connects, and the connect handler sent
// them all again — so the server sent every state twice.
//
// The socket here does what socket.io-client does: what is emitted while
// it is down waits in a buffer, and a connect sends the buffer before its
// "connect" listeners run. useEntity keeps its subscriptions at module level,
// so each case loads it afresh, as a page load does.

interface Emitted {
  event: string;
  args: unknown[];
  ack?: () => void;
}

const io = vi.hoisted(() => {
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const state = { connected: false, buffer: [] as Emitted[], sent: [] as Emitted[] };
  const socket = {
    get connected() {
      return state.connected;
    },
    on(event: string, fn: (...args: unknown[]) => void) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(fn);
      return socket;
    },
    off(event: string, fn: (...args: unknown[]) => void) {
      listeners.get(event)?.delete(fn);
      return socket;
    },
    emit(event: string, ...args: unknown[]) {
      const ack = typeof args.at(-1) === "function" ? (args.pop() as () => void) : undefined;
      (state.connected ? state.sent : state.buffer).push({ event, args, ack });
      return socket;
    },
  };
  return {
    socket,
    state,
    connect() {
      state.connected = true;
      state.sent.push(...state.buffer.splice(0));
      listeners.get("connect")?.forEach((fn) => fn());
    },
    drop() {
      state.connected = false;
    },
    reset() {
      listeners.clear();
      state.connected = false;
      state.buffer = [];
      state.sent = [];
    },
  };
});
vi.mock("../../src/lib/socket", () => ({ socket: io.socket }));

const subscribes = () => io.state.sent.filter((e) => e.event === "entity:subscribe");
const subscribed = () => subscribes().map((e) => e.args[0]);
const answerAll = (list: Emitted[]) => act(() => list.forEach((e) => e.ack?.()));

const IDS = ["light.kitchen", "light.porch"];

/** A page with two parts watching the same light, and a third reading the acks. */
async function load() {
  vi.resetModules();
  const { useEntity, useEntities, useEntitiesAcked } = await import("../../src/hooks/useEntity");
  function Page() {
    useEntities(IDS);
    useEntity("light.kitchen");
    const acked = useEntitiesAcked(IDS);
    return <div data-testid="acked">{String(acked)}</div>;
  }
  const view = renderWithProviders(<Page />);
  return { view, acked: () => view.getByTestId("acked").textContent };
}

beforeEach(() => {
  io.reset();
});

describe("the live states' subscriptions (0.182.2)", () => {
  it("sends a launch's subscribes once each, as the socket connects", async () => {
    const { acked } = await load();
    act(() => io.connect());
    expect(subscribed()).toEqual(IDS);
    expect(subscribes().every((e) => e.ack)).toBe(true);
    answerAll(subscribes());
    await waitFor(() => expect(acked()).toBe("true"));
  });

  it("subscribes at once on a live socket, and once more after a drop, each answered", async () => {
    act(() => io.connect());
    const { acked } = await load();
    expect(subscribed()).toEqual(IDS);
    // The socket drops before the server answers: socket.io-client lets
    // those acks go. The reconnect's subscribes carry their own.
    act(() => io.drop());
    act(() => io.connect());
    expect(subscribed()).toEqual([...IDS, ...IDS]);
    expect(acked()).toBe("false");
    answerAll(subscribes().slice(IDS.length));
    await waitFor(() => expect(acked()).toBe("true"));
  });

  it("lets go of an entity while the socket is down without asking for it again", async () => {
    act(() => io.connect());
    const { view } = await load();
    act(() => io.drop());
    view.unmount();
    act(() => io.connect());
    expect(subscribed()).toEqual(IDS);
    expect(io.state.sent.filter((e) => e.event === "entity:unsubscribe")).toEqual([]);
  });
});
