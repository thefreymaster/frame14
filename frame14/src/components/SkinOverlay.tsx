import { useSyncExternalStore } from "react";
import { Box } from "@chakra-ui/react";
import { useThemeMode } from "../hooks/useThemeMode";
import { scanLinesNow, watchScanLines } from "../lib/scanLines";
import { drawsPart, skin } from "../lib/skins";

/** Over the modals and the toasts, under the kept screen and the splash. */
const OVERLAY_Z = 2147481000;

/**
 * What a skin lays over the whole screen (SKYNET's scan lines and vignette):
 * still, taking no tap, and nothing in any other palette.
 */
export function SkinOverlay() {
  const { palette } = useThemeMode();
  const [line, pitch] = useSyncExternalStore(watchScanLines, scanLinesNow).split(" ");
  if (!drawsPart(palette, "overlay")) return null;
  return (
    <Box
      aria-hidden
      data-skin-overlay=""
      position="fixed"
      inset="0"
      zIndex={OVERLAY_Z}
      pointerEvents="none"
      css={skin("overlay")}
      style={{ "--scan-line": line, "--scan-pitch": pitch } as React.CSSProperties}
    />
  );
}
