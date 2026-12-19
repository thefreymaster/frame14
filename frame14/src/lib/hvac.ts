import { IoFlame, IoPowerOutline, IoSnow } from "react-icons/io5";
import { PiFanFill } from "react-icons/pi";
import type { HomeClimate } from "../hooks/useHomeData";
import {
  LIT_FACE,
  LIT_INK,
  TILE_DROP,
  TILE_EDGE,
  TILE_EDGE_WIDTH,
  TILE_FACE,
  TILE_CORNER,
  TILE_RING_MS,
  tileFace,
} from "./floatingSurface";
import type { Tween } from "./press";

/** The thermostat model shared by the climate card and its modal. */
export type ClimateVisualMode = "heat" | "cool" | "fan_only" | "off";

// Each hvac key maps to one of Chakra's colour palettes. `accent` and `ring`
// are CSS colours for the dialog's hand-drawn dial (its SVG strokes), taken
// from the palette's semantic `solid` token; `palette` feeds library parts
// (colorPalette on the home card's badges and the slider).
const HVAC_PALETTE: Record<string, string> = {
  cool: "blue",
  cooling: "blue",
  heat: "orange",
  heating: "orange",
  fan_only: "teal",
  fan: "teal",
  auto: "green",
};

const LIVE_HVAC_KEYS = new Set(["heating", "cooling", "fan"]);

export type HvacPalette = { accent: string; ring: string; palette: string };

/** Accent + ring colours (CSS) and the Chakra palette for an hvac key. */
export function hvacPalette(key: string): HvacPalette {
  const palette = HVAC_PALETTE[key];
  if (!palette) {
    return {
      accent: "var(--chakra-colors-fg-muted)",
      ring: "var(--chakra-colors-border-emphasized)",
      palette: "gray",
    };
  }
  const accent = `var(--chakra-colors-${palette}-solid)`;
  const ring = LIVE_HVAC_KEYS.has(key)
    ? accent
    : `color-mix(in srgb, ${accent} 70%, transparent)`;
  return { accent, ring, palette };
}

/**
 * A thermostat's name as the pages show it (0.169.2, the user: "Remove the
 * word AC from the names"): "1st Floor AC" is "1st Floor", "Garage A/C"
 * "Garage" — the card and the page say Climate already, as a light's name
 * drops Light (lightsConfig's displayLightName). Whichever name it is, a
 * climate_names label or Home Assistant's own; a name that is only that word
 * keeps it.
 */
export function displayClimateName(name: string): string {
  const trimmed = name
    .replace(/\s*\bA\/?C\b\s*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return trimmed || name;
}

/**
 * How wide the ring is that a thermostat or fan tile wears while it's on:
 * the theme's `ring` border width, 0.25rem — and none in Apple Home
 * (0.188.5), whose lit tile is white and needs no ring to say so.
 */
export const TILE_RING_WIDTH = "var(--chakra-border-widths-ring)";

/**
 * A tile's ring while it's on (ClimateTiles, FanSection): the outline's
 * border (1px, or none where buttons stand up: Embossed, TILE_EDGE) plus an
 * inset shadow, TILE_RING_WIDTH in all, so a lit tile is
 * exactly the size of an off one — and its corner the ring's width rounder
 * than an off tile's `sm`, so the ring's inner edge is `sm` too and the ring
 * keeps its width round the corner (0.149.0, the user: "Is it possible to
 * round the inner corners too?" — on a `sm` corner the inner edge of a ring
 * as wide was square). Off, the plain `sm` outline card.
 *
 * Where the theme presses the cards in (Embossed) the tile stands up out of
 * its card, on or off (0.171.1; pressed in for a version before, 0.170.0),
 * with the ring as its rim (lib/floatingSurface's tileFace): the bevelled
 * face on `_before`, from the ring's inner edge in, and the shadow the tile
 * casts after the ring in the tile's own shadow (TILE_DROP). Off, the ring
 * is still listed — no width, no colour — so the two states are one list of
 * shadows and one fades into the other.
 *
 * Where the theme draws a tile that is on as the Home app does (Apple Home,
 * 0.188.0) an on tile is white with dark words: LIT_FACE and LIT_INK, a
 * tile's own face and words in every other palette — and since 0.188.5 with
 * no ring there (the user: "remove the borders for the thermostat and fan
 * cards when in Apple home theme"): TILE_RING_WIDTH is none, so the rim is
 * nothing and the corner no rounder than an off tile's.
 *
 * The corner is TILE_CORNER, not `sm` (0.188.5): the one that lies
 * concentric in the card around the tile (Board's `--tile-corner`, the
 * card's corner less its gap, never under `sm`) — rounder than `sm` only in
 * Apple Home on a phone, where the gap is narrower than elsewhere.
 *
 * The tile animates all of it: hand TILE_RING_TWEENS to its `pressable`.
 */
export function tileRing(on: boolean, ring: string) {
  const rim = on ? `calc(${TILE_RING_WIDTH} - ${TILE_EDGE_WIDTH})` : "0px";
  return {
    bg: on ? LIT_FACE : TILE_FACE,
    ...(on ? LIT_INK : {}),
    borderWidth: TILE_EDGE,
    borderColor: on ? ring : undefined,
    boxShadow: `inset 0 0 0 ${rim} ${on ? ring : "transparent"}, ${TILE_DROP}`,
    borderRadius: on ? `calc(${TILE_CORNER} + ${TILE_RING_WIDTH})` : TILE_CORNER,
    isolation: "isolate",
    _before: tileFace(rim, on ? TILE_CORNER : `calc(${TILE_CORNER} - ${TILE_EDGE_WIDTH})`),
  } as const;
}

/**
 * What a ringed tile animates as its ring comes and goes — and its face and
 * words, which change with it where an on tile is white (Apple Home) and
 * stay as they are everywhere else.
 */
export const TILE_RING_TWEENS: readonly Tween[] = [
  ["box-shadow", TILE_RING_MS],
  ["border-color", TILE_RING_MS],
  ["border-radius", TILE_RING_MS],
  ["background-color", TILE_RING_MS],
  ["color", TILE_RING_MS],
];

const ACTIVE_HVAC_ACTION: Record<string, ClimateVisualMode> = {
  heating: "heat",
  cooling: "cool",
  fan: "fan_only",
};

export const HVAC_MODES: { key: ClimateVisualMode; label: string }[] = [
  { key: "heat", label: "Heat" },
  { key: "cool", label: "Cool" },
  { key: "fan_only", label: "Fan" },
  { key: "off", label: "Off" },
];

export function normalizeClimateMode(
  mode: string | null | undefined,
): ClimateVisualMode {
  if (mode === "heat" || mode === "cool" || mode === "fan_only") return mode;
  return "off";
}

const NOT_ON = new Set(["off", "unavailable", "unknown"]);

/**
 * Whether a thermostat is on in any mode. Wider than normalizeClimateMode: a
 * unit in auto or dry counts, though its tile draws it as off.
 */
export function isClimateOn(unit: HomeClimate): boolean {
  const mode = unit.hvacMode ?? unit.state;
  return mode != null && !NOT_ON.has(mode);
}

export function fmtClimateTemp(temp: number | null | undefined) {
  return temp == null ? null : Math.round(temp);
}

/**
 * The rooms' temperatures as a range, coolest to warmest — "64–75°", or
 * "68°" when they agree — as the Home card's header says it beside the
 * title (0.131), so it reads collapsed. Null when no unit reports one.
 */
export function climateTempRange(climate: HomeClimate[]): string | null {
  const temps = climate
    .map((unit) => fmtClimateTemp(unit.currentTemp))
    .filter((t): t is number => t !== null);
  if (temps.length === 0) return null;
  const low = Math.min(...temps);
  const high = Math.max(...temps);
  return low === high ? `${low}°` : `${low}–${high}°`;
}

/** Home Assistant's hvac_action values that mean the unit is running now. */
const RUNNING_ACTION: Record<string, { mode: ClimateVisualMode; label: string }> =
  {
    heating: { mode: "heat", label: "Heating" },
    cooling: { mode: "cool", label: "Cooling" },
  };

export interface ClimateStatus {
  /** The mode set on the unit. */
  mode: ClimateVisualMode;
  /** What to draw it as: the action running now, else the mode. */
  shown: ClimateVisualMode;
  /** Drawn as on: anything but off. */
  on: boolean;
  /** Heating or cooling right now. */
  running: boolean;
  /** The target, rounded, when the mode has one (heat or cool). */
  target: number | null;
  /** "Heating to 70°" running, "Heat · set 70°" idle, "Fan", "Off". */
  status: string;
  /** The status for a screen reader. */
  spoken: string;
}

/**
 * How a thermostat reads: shared by the Home card's tiles and /climate's
 * panels, so a unit says the same thing wherever it is shown.
 */
export function climateStatus(unit: HomeClimate): ClimateStatus {
  const mode = normalizeClimateMode(unit.hvacMode ?? unit.state);
  const running = unit.hvacAction ? RUNNING_ACTION[unit.hvacAction] : undefined;
  const shown = running?.mode ?? mode;
  const targetTemp = fmtClimateTemp(unit.targetTemp);
  const label =
    running?.label ?? HVAC_MODES.find((m) => m.key === mode)?.label ?? "Off";
  const target =
    (mode === "heat" || mode === "cool") && targetTemp != null
      ? targetTemp
      : null;
  return {
    mode,
    shown,
    on: shown !== "off",
    running: running != null,
    target,
    status:
      target == null
        ? label
        : running
          ? `${label} to ${target}°`
          : `${label} · set ${target}°`,
    spoken:
      target == null
        ? label
        : running
          ? `${label} to ${target}°`
          : `${label}, set to ${target}°`,
  };
}

export function getClimateAction(
  mode: ClimateVisualMode,
  unit: HomeClimate,
  targetTemp: number,
): ClimateVisualMode | null {
  const liveAction = unit.hvacAction
    ? ACTIVE_HVAC_ACTION[unit.hvacAction.toLowerCase()]
    : null;
  if (liveAction) return liveAction;
  if (mode === "off") return null;
  if (mode === "fan_only") return "fan_only";

  const currentTemp = fmtClimateTemp(unit.currentTemp);
  if (currentTemp == null) return null;
  if (mode === "heat" && currentTemp <= targetTemp - 1) return "heat";
  if (mode === "cool" && currentTemp >= targetTemp + 1) return "cool";
  return null;
}

/**
 * A thermostat's fan mode as a speed for FanIcon's pace (0.157.0): low a
 * quarter, medium half, high three quarters, turbo full; null for one that
 * names no speed (auto), which spins at the full pace.
 */
export function fanModePercentage(fanMode: string | null | undefined): number | null {
  const name = (fanMode ?? "").toLowerCase();
  if (/quiet|silent|low/.test(name)) return 25;
  if (/med|mid/.test(name)) return 50;
  if (/high/.test(name)) return 75;
  if (/turbo|max|strong|powerful/.test(name)) return 100;
  return null;
}

export const MODE_ICON: Record<ClimateVisualMode, typeof IoFlame> = {
  heat: IoFlame,
  cool: IoSnow,
  // The Fans card's glyph (0.157.0; wind lines before), which spins while
  // the unit is in Fan mode.
  fan_only: PiFanFill,
  off: IoPowerOutline,
};

// Narrowest a home-card tile gets, and the grid gap between tiles, in rem.
const TILE_MIN_REM = 9;
const TILE_GAP_REM = 0.75;
// Narrowest a `lg` thermostat tile gets (/climate on a desktop and the frame,
// 0.124): its 6xl figure and md status need the room — the frame's 28px rem
// makes it 392px, so four units go 2x2 there, while a desktop's 18.9px rem
// keeps four across in a 1920px window.
export const TILE_MIN_LG_REM = 14;

/**
 * How a thermostat's temperature reads on the dial (ClimateControls): Chakra's
 * 6xl, light, line height 1, in the body font. /climate's square tiles take
 * its font, weight and figures since 0.145.3, a size smaller
 * (SQUARE_TILE_READING). The Stat recipe's proportional figures are switched
 * off on the tile, the dial's Text having none.
 */
export const THERMOSTAT_READING = {
  textStyle: "6xl",
  fontWeight: "light",
  lineHeight: "1",
  fontFeatureSettings: "normal",
  fontVariantNumeric: "normal",
} as const;

/**
 * The square tiles' reading (0.145.3): the dial's, a size smaller — 5xl, the
 * dial's light (300). The user asked for the dial's font, weight and size
 * ("Use the same font and font weight and size in the square thermostats as
 * the circular ones"), then, seeing the 6xl in a tile, "that font size is too
 * big reduce it. Make the font weight lighter too"; 100 and 200 were tried,
 * and 300 kept ("Let's try 300"; "I love the circular ones").
 */
export const SQUARE_TILE_READING = {
  ...THERMOSTAT_READING,
  textStyle: "5xl",
} as const;

/**
 * Columns for `count` thermostats at least `minRem` wide with `gapRem`
 * between them, chosen by the container's own width — the caller makes the
 * wrapper a size container. One column, then two, then one row for every
 * unit once they all fit; never a row of three with one left over. In rem so
 * the steps follow the root size. The gap itself is the caller's to set.
 */
export function climateColumnsCss(
  count: number,
  minRem = TILE_MIN_REM,
  gapRem = TILE_GAP_REM,
) {
  const atLeast = (n: number) =>
    `@container (min-width: ${n * minRem + (n - 1) * gapRem}rem)`;
  const columns = (n: number) => ({
    gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`,
  });
  const pair = Math.max(1, Math.min(2, count));
  const all = Math.max(1, count);
  return {
    ...columns(1),
    [atLeast(pair)]: columns(pair),
    [atLeast(all)]: columns(all),
  };
}

/**
 * The home card's thermostat tiles (and their skeleton): climateColumnsCss at
 * the tiles' width and gap. Four units are 2x2 on the portrait frame and on a
 * phone, and one row in landscape; a very narrow card falls back to a single
 * column.
 */
export function climateGridCss(count: number, minRem = TILE_MIN_REM) {
  return {
    gap: `${TILE_GAP_REM}rem`,
    ...climateColumnsCss(count, minRem),
  };
}
