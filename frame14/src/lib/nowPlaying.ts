import type { HAState } from "../hooks/useEntity";

/** The song Home shows at its top. */
export type NowPlaying = { title: string; artist: string | null };

/**
 * How long the last song is kept after the player stops qualifying.
 * Between songs the HomePod says `idle` (Music Assistant's queue) for
 * 0.2–0.9 s, and now and then `paused` for 1.7–6.8 s; a pause by its user
 * lasts 13 s or more (ten days of its history, December 2026). A chip coming
 * and going would reflow the whole board each time.
 */
export const HIDE_AFTER_MS = 10_000;

export interface MediaAttributes {
  app_id?: unknown;
  source?: unknown;
  media_title?: unknown;
  media_artist?: unknown;
}

/**
 * Apple Music, by what Music Assistant's HomePods report: the one playing it
 * says `app_id: com.apple.Music` with `source: AirMusic` (for a moment as a
 * song starts, `com.apple.Music`); one grouped with it says
 * `app_id: com.apple.tvairplayd` with `source: AirMusic`. Not Apple Music: a
 * TV's sound (`com.apple.tvairplayd`, source `Plex`, `YouTube`, …), the
 * ambient sounds (`com.apple.SoundScapes`) and Music Assistant's idle queue
 * (`music_assistant`).
 */
export function isAppleMusic(attributes: MediaAttributes) {
  return attributes.app_id === "com.apple.Music" || attributes.source === "AirMusic";
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** The song to show for a player's state, or null: only Apple Music, playing, with a title. */
export function nowPlayingOf(state: HAState<MediaAttributes> | undefined): NowPlaying | null {
  if (state?.state !== "playing" || !isAppleMusic(state.attributes)) return null;
  const title = text(state.attributes.media_title);
  if (!title) return null;
  return { title, artist: text(state.attributes.media_artist) || null };
}
