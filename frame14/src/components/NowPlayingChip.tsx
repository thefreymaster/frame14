import { HStack, Icon, Text, type StackProps } from "@chakra-ui/react";
import { IoMusicalNotes } from "react-icons/io5";
import { TILE_CAPSULE, TILE_WELL } from "../lib/floatingSurface";
import type { NowPlaying } from "../lib/nowPlaying";

/**
 * The song playing, in a tag (0.195.0; in Home's weather card since 0.196.1,
 * MoonAndSong), drawn as a tile that is read: a capsule in Apple Home.
 * Nothing to press, and no entrance: a launch revealed from the kept screen is
 * at rest.
 */
export function NowPlayingChip({ song, ...props }: { song: NowPlaying } & StackProps) {
  return (
    <HStack
      data-now-playing=""
      width="fit-content"
      maxW="full"
      minW="0"
      gap="2"
      px="3"
      py="1"
      textStyle="sm"
      {...TILE_WELL}
      rounded="sm"
      css={TILE_CAPSULE}
      {...props}
    >
      <Icon color="fg.muted" flexShrink={0}>
        <IoMusicalNotes />
      </Icon>
      <Text truncate minW="0">
        <Text as="span" fontWeight="semibold" data-now-playing-title="">
          {song.title}
        </Text>
        {song.artist && (
          <Text as="span" color="fg.muted">
            {" · "}
            <span data-now-playing-artist="">{song.artist}</span>
          </Text>
        )}
      </Text>
    </HStack>
  );
}
