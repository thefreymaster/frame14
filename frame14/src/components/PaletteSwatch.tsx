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
 * An outlined palette (Outlines, whose scale is gray's) is what it draws: an
 * empty ring, `data-outlined`. An embossed one (Embossed, gray's scale too)
 * likewise: a dimple, `data-embossed` — one flat step with the shade inside
 * its top edge and the light inside its lower one. And a glass one (Apple
 * Home, gray's scale too) is its wallpaper, `data-glass`: the day's, whose
 * glows are its colours at their clearest. A skin (Jurassic Park, SKYNET) is
 * a small square of its own drawing (lib/skins' `swatch`), `data-skin`: their
 * corners are square.
 */
export function PaletteSwatch({ palette }: { palette: ThemePalette }) {
  const { scale, outlined, embossed, glass } = PALETTES[palette];
  const skinned = SKINS[palette];
  if (skinned)
    return (
      <Box
        aria-hidden
        data-hue="data"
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
      data-hue="data"
      data-palette-swatch={palette}
      data-outlined={outlined ? "" : undefined}
      data-embossed={embossed ? "" : undefined}
      data-glass={glass ? "" : undefined}
      boxSize="3.5"
      flexShrink={0}
      rounded="full"
      borderWidth={outlined ? "2px" : "1px"}
      borderColor={outlined ? scale["400"] : "border.emphasized"}
      bgColor={embossed ? scale["300"] : undefined}
      bgImage={
        glass
          ? wallpaperImage(glass.wallpaper.light)
          : outlined || embossed
            ? undefined
            : `linear-gradient(135deg, ${scale["300"]} 50%, ${scale["600"]} 50%)`
      }
      boxShadow={
        embossed
          ? `inset 0 0.125rem 0.125rem ${scale["600"]}, inset 0 -0.0625rem 0 ${scale["50"]}`
          : undefined
      }
    />
  );
}
