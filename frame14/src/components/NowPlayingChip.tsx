import { HStack, Icon, Text } from "@chakra-ui/react";
import { IoMusicalNotes } from "react-icons/io5";
import { SURFACE_SHADOW } from "../lib/floatingSurface";
import type { NowPlaying } from "../lib/nowPlaying";

/**
 * The song playing, in a chip centred above Home's cards (0.195.0), drawn as
 * the cards and the navs are in each palette. Nothing to press, and no
 * entrance: a launch revealed from the kept screen is at rest.
 */
export function NowPlayingChip({ song }: { song: NowPlaying }) {
  return (
    <HStack
      data-now-playing=""
      width="fit-content"
      maxW="full"
      mx="auto"
      mb="gutter"
      gap="2"
      px="4"
      py="2"
      bg="bg.surface"
      borderWidth="1px"
      borderColor="border.surface"
      rounded="surface"
      boxShadow={SURFACE_SHADOW}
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
