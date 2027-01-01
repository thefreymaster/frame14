import { act, renderHook } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HAState } from "../../src/hooks/useEntity";
import { HIDE_AFTER_MS, type MediaAttributes } from "../../src/lib/nowPlaying";

// The player's live state as a small store the hook subscribes to (the
// compiler memoises, so a static mock wouldn't re-render it).
const live = vi.hoisted(() => ({
  state: undefined as unknown,
  acked: true,
  listeners: new Set<() => void>(),
  subscribe(fn: () => void) {
    live.listeners.add(fn);
    return () => {
      live.listeners.delete(fn);
    };
  },
}));

vi.mock("../../src/hooks/useEntity", () => ({
  useEntity: (id: string) => ({
    data: useSyncExternalStore(live.subscribe, () => (id ? live.state : undefined)),
  }),
  useEntitiesAcked: () => useSyncExternalStore(live.subscribe, () => live.acked),
}));

import { useNowPlaying } from "../../src/hooks/useNowPlaying";

const player = (state: string, attributes: MediaAttributes = {}): HAState<MediaAttributes> => ({
  entity_id: "media_player.dining_room_2",
  state,
  attributes,
  last_changed: "",
  last_updated: "",
});
const song = (title: string, artist = "The California Honeydrops") =>
  player("playing", { app_id: "com.apple.Music", source: "AirMusic", media_title: title, media_artist: artist });
const paused = player("paused", { app_id: "com.apple.Music", source: "AirMusic", media_title: "Hold On" });
const idle = player("idle", { app_id: "music_assistant", source: "Music Assistant Queue" });
const HOLD_ON = { title: "Hold On", artist: "The California Honeydrops" };

function set(state: unknown, acked = true) {
  act(() => {
    live.state = state;
    live.acked = acked;
    live.listeners.forEach((fn) => fn());
  });
}
const pass = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const listen = (id = "media_player.dining_room_2") => renderHook(() => useNowPlaying(id)).result;

beforeEach(() => {
  vi.useFakeTimers();
  live.state = undefined;
  live.acked = true;
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useNowPlaying", () => {
  it("has the song and the artist while playing", () => {
    live.state = song("Hold On");
    expect(listen().current).toEqual(HOLD_ON);
  });

  it("has nothing when the page loads on a pause, or on a TV show", () => {
    live.state = paused;
    const result = listen();
    expect(result.current).toBeNull();
    set(player("playing", { app_id: "com.apple.tvairplayd", source: "Plex", media_title: "The Whale" }));
    expect(result.current).toBeNull();
  });

  it("keeps the song through the gap between songs, then has the next one", () => {
    live.state = song("Hold On");
    const result = listen();
    set(idle);
    pass(1000);
    expect(result.current).toEqual(HOLD_ON);
    set(song("Ripple"));
    expect(result.current?.title).toBe("Ripple");
    // The wait was called off with it.
    pass(HIDE_AFTER_MS * 2);
    expect(result.current?.title).toBe("Ripple");
  });

  it("drops it once paused for longer than the wait, counted from when it stopped", () => {
    live.state = song("Hold On");
    const result = listen();
    set(idle);
    pass(HIDE_AFTER_MS / 2);
    // Another state that doesn't qualify starts nothing over.
    set(paused);
    pass(HIDE_AFTER_MS / 2 - 1);
    expect(result.current).toEqual(HOLD_ON);
    pass(1);
    expect(result.current).toBeNull();
  });

  it("doesn't hold a song restored from the last launch once the live state says paused", () => {
    live.state = song("Hold On");
    live.acked = false;
    const result = listen();
    expect(result.current).toEqual(HOLD_ON);
    set(paused);
    expect(result.current).toBeNull();
  });

  it("has nothing without a player", () => {
    live.state = song("Hold On");
    expect(listen("").current).toBeNull();
  });
});
