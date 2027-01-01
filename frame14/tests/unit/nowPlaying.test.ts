import { describe, expect, it } from "vitest";
import type { HAState } from "../../src/hooks/useEntity";
import { nowPlayingOf, type MediaAttributes } from "../../src/lib/nowPlaying";

const state = (value: string, attributes: MediaAttributes): HAState<MediaAttributes> => ({
  entity_id: "media_player.dining_room_2",
  state: value,
  attributes,
  last_changed: "",
  last_updated: "",
});

const APPLE: MediaAttributes = {
  app_id: "com.apple.Music",
  source: "AirMusic",
  media_title: "Hold On",
  media_artist: "The California Honeydrops",
};
const SONG = { title: "Hold On", artist: "The California Honeydrops" };

describe("nowPlayingOf", () => {
  it("shows Apple Music playing: the HomePod's own, the moment a song starts, and one grouped with it", () => {
    expect(nowPlayingOf(state("playing", APPLE))).toEqual(SONG);
    expect(nowPlayingOf(state("playing", { ...APPLE, source: "com.apple.Music" }))).toEqual(SONG);
    expect(nowPlayingOf(state("playing", { ...APPLE, app_id: "com.apple.tvairplayd" }))).toEqual(SONG);
  });

  it("shows no TV sound carried by the HomePod", () => {
    for (const source of ["Plex", "YouTube"]) {
      expect(
        nowPlayingOf(state("playing", { app_id: "com.apple.tvairplayd", source, media_title: "The Whale" })),
        source,
      ).toBeNull();
    }
  });

  it("shows no ambient sounds, pause, idle queue or missing player", () => {
    expect(
      nowPlayingOf(
        state("playing", {
          app_id: "com.apple.SoundScapes",
          source: "Ambient Sounds",
          media_title: "White Noise",
          media_artist: "Ambient Sounds",
        }),
      ),
    ).toBeNull();
    expect(nowPlayingOf(state("paused", APPLE))).toBeNull();
    expect(nowPlayingOf(state("idle", { app_id: "music_assistant", source: "Music Assistant Queue" }))).toBeNull();
    expect(nowPlayingOf(state("unavailable", {}))).toBeNull();
    expect(nowPlayingOf(undefined)).toBeNull();
  });

  it("needs a title, does without an artist, and trims both", () => {
    expect(nowPlayingOf(state("playing", { ...APPLE, media_title: "" }))).toBeNull();
    expect(nowPlayingOf(state("playing", { ...APPLE, media_title: "   " }))).toBeNull();
    expect(nowPlayingOf(state("playing", { ...APPLE, media_title: undefined }))).toBeNull();
    expect(nowPlayingOf(state("playing", { ...APPLE, media_artist: undefined }))).toEqual({ title: "Hold On", artist: null });
    expect(nowPlayingOf(state("playing", { ...APPLE, media_title: " Hold On ", media_artist: " A " }))).toEqual({
      title: "Hold On",
      artist: "A",
    });
  });
});
