import { Field, Stack, VStack } from "@chakra-ui/react";
import { PHONE_MEDIA } from "../lib/homeLayout";
import type { ThemeChoice, ThemeModePreference } from "../lib/themeMode";
import {
  isThemePalette,
  PALETTES,
  THEME_PALETTES,
  type ThemePalette,
} from "../lib/themePalettes";
import { skin } from "../lib/skins";
import { PaletteSwatch } from "./PaletteSwatch";
import { SegmentedControl } from "./ui/segmented-control";

// Auto follows the daylight window (07:00–19:00), Device the system's light /
// dark setting — each panel its own (lib/themeMode).
const THEME_MODES: { value: ThemeModePreference; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "device", label: "Device" },
  { value: "bright", label: "Bright" },
  { value: "dark", label: "Dark" },
];

// The palettes (lib/themePalettes), each its swatch over its name. Side by
// side — swatch, then name — five were wider than any card they sit in: a
// desktop's half-width one, the frame's, a phone's (0.168.0, with Embossed;
// four again since Sand went in 0.169.0, five with Apple Home in 0.188.0,
// and still one way on every device).
const PALETTE_ITEMS = THEME_PALETTES.map((value) => ({
  value,
  label: (
    <VStack gap="1" textStyle="sm" data-palette-label>
      <PaletteSwatch palette={value} />
      <span data-palette-name="">{PALETTES[value].label}</span>
    </VStack>
  ),
}));

// An item is as tall as its swatch and name, not the control's one line. Six
// share the card's width, closer together than the Appearance control's, and a
// two-word name takes two lines where the card is narrow — a phone's, in
// smaller type, down to a 360px screen.
const PALETTE_CONTROL_CSS = {
  display: "flex",
  width: "full",
  minWidth: "0",
  "& [data-part=item]": {
    flex: "1 1 auto",
    minWidth: "0",
    height: "auto",
    py: "1.5",
    px: "1.5",
    // A two-word name may break: six don't fit on one line each.
    whiteSpace: "normal",
    textAlign: "center",
  },
  [PHONE_MEDIA]: {
    "& [data-part=item]": { px: "0.5" },
    "& [data-palette-label]": { textStyle: "2xs" },
  },
};

/**
 * A theme's two controls: Appearance (Auto · Device · Bright · Dark) over
 * Theme (Gray · Outlines · Embossed · Apple Home · Jurassic Park · SKYNET) — Theme and Colors
 * until 0.189.0 (the user: "Change the title of Colors that changes the
 * theme … to Theme", and Appearance for the row above, their pick). The
 * Display card's for the frames' theme and the Appearance card's for this
 * device's own (0.148.0); `helper` says whose.
 */
export function ThemeFields({
  value,
  onPreference,
  onPalette,
  helper,
}: {
  value: ThemeChoice;
  onPreference: (pref: ThemeModePreference) => void;
  onPalette: (palette: ThemePalette) => void;
  helper?: string;
}) {
  return (
    <Stack gap="5">
      <Field.Root>
        <Field.Label>Appearance</Field.Label>
        <SegmentedControl
          items={THEME_MODES}
          value={value.preference}
          aria-label="Appearance"
          onValueChange={(e) => {
            if (e.value) onPreference(e.value as ThemeModePreference);
          }}
        />
      </Field.Root>
      <Field.Root>
        <Field.Label>Theme</Field.Label>
        <SegmentedControl
          items={PALETTE_ITEMS}
          value={value.palette}
          aria-label="Theme"
          css={{ ...PALETTE_CONTROL_CSS, ...skin("themeSegments") }}
          onValueChange={(e) => {
            if (isThemePalette(e.value)) onPalette(e.value);
          }}
        />
        {helper && <Field.HelperText>{helper}</Field.HelperText>}
      </Field.Root>
    </Stack>
  );
}
