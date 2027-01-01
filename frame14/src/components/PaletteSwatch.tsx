import { Box } from "@chakra-ui/react";
import { SKINS } from "../lib/skins";
import {
  PALETTES,
  wallpaperImage,
  type ThemePalette,
} from "../lib/themePalettes";

/**
 * A palette as a round chip for the Display card's Colors control: a light
 * and a dark step of it, split on the diagonal. Mid steps (300 and 600), where
 * a palette's hue shows most — its page and its card are so near white and
 * black that the three chips looked alike. Its values are the palette's own
 * (lib/themePalettes), not tokens, since the tokens are the palette on screen.
 *
 * A glass one (Apple Home, gray's scale too) is its wallpaper, `data-glass`:
 * the day's, whose glows are its colours at their clearest. A skin (Jurassic
 * Park) is a small square of its own drawing (lib/skins' `swatch`),
 * `data-skin`: its corners are square.
 */
export function PaletteSwatch({ palette }: { palette: ThemePalette }) {
  const { scale, glass } = PALETTES[palette];
  const skinned = SKINS[palette];
  if (skinned)
    return (
      <Box
        aria-hidden
        data-palette-swatch={palette}
        data-skin=""
        boxSize="3.5"
        flexShrink={0}
        rounded="0"
        css={skinned.swatch}
      />
    );
  return (
    <Box
      aria-hidden
      data-palette-swatch={palette}
      data-glass={glass ? "" : undefined}
      boxSize="3.5"
      flexShrink={0}
      rounded="full"
      borderWidth="1px"
      borderColor="border.emphasized"
      bgImage={
        glass
          ? wallpaperImage(glass.wallpaper.light)
          : `linear-gradient(135deg, ${scale["300"]} 50%, ${scale["600"]} 50%)`
      }
    />
  );
}
