import { Flex, type StackProps } from "@chakra-ui/react";
import { TILE_EDGE_WIDTH } from "../lib/floatingSurface";
import type { NowPlaying } from "../lib/nowPlaying";
import { MoonLine } from "./MoonLine";
import { NowPlayingChip } from "./NowPlayingChip";

/**
 * How much taller the song's tag is than its words, above and below: its
 * padding and edge. Taken back as margin, so beside the moon it adds nothing
 * to the row and the card it is in stays the height it was.
 */
const OVERHANG = `calc(-1 * (var(--chakra-spacing-1) + ${TILE_EDGE_WIDTH}))`;

/**
 * The moon's line on Home's weather card with the song playing at its right
 * end (0.196.1, the user: "lets move the music tag there, keep it in the
 * tag"). Where less than 12rem is left beside the moon the tag takes a line of
 * its own under it. With no song it is the MoonLine alone, and `moon={false}`
 * (no weather to put it with) is the song alone. `wide` is a phone's: the tag
 * always on its own line and as wide as the card's content (0.196.2, the user:
 * "make the music tag full width on mobile"). `textStyle` is the moon's line's
 * and `songTextStyle` the tag's, which must be no taller; the rest places the
 * row.
 */
export function MoonAndSong({
  song,
  moon = true,
  wide = false,
  textStyle,
  songTextStyle = "sm",
  ...props
}: StackProps & {
  song?: NowPlaying | null;
  moon?: boolean;
  wide?: boolean;
  songTextStyle?: StackProps["textStyle"];
}) {
  if (!song) return moon ? <MoonLine textStyle={textStyle} {...props} /> : null;

  return (
    // The `data-tb`s are for a skin's title block.
    <Flex
      data-tb="moon-row"
      wrap="wrap"
      align="center"
      columnGap="3"
      // Room for the tag's overhang where it is on a line of its own.
      rowGap="2.5"
      minW="0"
      {...props}
    >
      {moon && <MoonLine textStyle={textStyle} />}
      <Flex data-tb="song" flex={wide ? "1 0 100%" : "1 1 12rem"} minW="0" justify="flex-end">
        {/* Raised, as a card header's buttons are: a cut card's foot lies
            over what is under its last row, the tag's overhang with it. */}
        <NowPlayingChip
          song={song}
          width={wide ? "full" : "fit-content"}
          textStyle={songTextStyle}
          my={OVERHANG}
          position="relative"
          zIndex={1}
        />
      </Flex>
    </Flex>
  );
}
