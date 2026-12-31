// The skins: palettes whose components are restyled beyond their colour
// tokens (themePalettes' `skin`). A component says which part it is —
// `css={skin("card")}` — and names no palette, as `onGlass` does for a glass
// one; the part's styles lie under each skin's own conditions.

import type { SystemStyleObject } from "@chakra-ui/react";
import { PALETTES, SKIN_PALETTES, type ThemePalette } from "../themePalettes";
import { jurassicPark } from "./jurassicPark";
import { skynet } from "./skynet";
import type { Skin, SkinPartName } from "./types";

export type { Skin, SkinPart, SkinPartName, SkinValue } from "./types";

export const SKINS: Partial<Record<ThemePalette, Skin>> = {
  jurassic: jurassicPark,
  skynet,
};

/**
 * A part's styles under each skin's conditions: `_<id>` for its base,
 * `_<id>Light` and `_<id>Dark` for what differs by mode. Nothing for a palette
 * without a skin.
 */
export function skin(part: SkinPartName): SystemStyleObject {
  const styles: Record<string, SystemStyleObject> = {};
  for (const id of SKIN_PALETTES) {
    const { base, light, dark } = SKINS[id]!.parts[part] ?? {};
    if (base) styles[`_${id}`] = base;
    if (light) styles[`_${id}Light`] = light;
    if (dark) styles[`_${id}Dark`] = dark;
  }
  return styles as SystemStyleObject;
}

/** Whether the palette draws this part itself (something to render at all). */
export const drawsPart = (palette: ThemePalette, part: SkinPartName) =>
  PALETTES[palette].skin === true && SKINS[palette]?.parts[part] != null;
