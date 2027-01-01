import { useEffect, useState } from "react";
import { HIDE_AFTER_MS, nowPlayingOf, type MediaAttributes, type NowPlaying } from "../lib/nowPlaying";
import { useEntitiesAcked, useEntity } from "./useEntity";

/**
 * The song on the player: at once as it starts, and the last one kept for
 * HIDE_AFTER_MS after it stops, through the gap between songs.
 *
 * Only a song the server has answered with is kept: the state restored from
 * the last launch (lib/persistedQueries) is shown until the live one lands,
 * and goes with it if the music has since stopped.
 */
export function useNowPlaying(entityId: string): NowPlaying | null {
  const { data } = useEntity<MediaAttributes>(entityId);
  const live = useEntitiesAcked([entityId]);
  const playing = nowPlayingOf(data);
  const isPlaying = playing !== null;
  const [held, setHeld] = useState<NowPlaying | null>(null);

  // Set while rendering, so the song is in hand the moment it stops.
  if (live && playing && (held?.title !== playing.title || held.artist !== playing.artist)) {
    setHeld(playing);
  }

  useEffect(() => {
    if (isPlaying || !held) return;
    const timer = setTimeout(() => setHeld(null), HIDE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [isPlaying, held]);

  return playing ?? held;
}
