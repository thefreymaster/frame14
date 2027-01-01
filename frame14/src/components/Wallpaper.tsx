import { Box } from "@chakra-ui/react";
import { useThemeMode } from "../hooks/useThemeMode";
import { PALETTES } from "../lib/themePalettes";

/**
 * What lies behind the page where the palette draws it on a wallpaper
 * (Apple Home, 0.188.0, as the Home app does): the theme's `wallpaper`
 * image, fixed to the screen under everything, so the page and its glass
 * cards move over it and it shows through them. The image is a token, by
 * day and by night, so it turns with the mode — inside the crossfade — and
 * a kept screen (lib/keptScreen), which holds this markup, draws it in the
 * mode of the moment. Nothing in
 * any other palette.
 */
export function Wallpaper() {
  const { palette } = useThemeMode();
  if (!PALETTES[palette].glass) return null;
  return (
    <Box
      aria-hidden
      data-wallpaper=""
      position="fixed"
      inset="0"
      zIndex="-1"
      pointerEvents="none"
      bgImage="wallpaper"
    />
  );
}
