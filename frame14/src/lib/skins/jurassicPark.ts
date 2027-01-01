// The Jurassic Park palette's skin: a 1990s control room's computer — a grey
// bevelled chassis with dark text on it, square corners, sage buttons. The
// chassis is grey by night and by day, so the words on it are dark in both
// modes (white on the night grey is 3.3:1); white words belong to the black
// display panes, which the components get later.

import type { SystemStyleObject } from "@chakra-ui/react";
import { PHONE_MEDIA } from "../homeLayout";
import { HEADER_TOP, PAGE_GUTTER } from "../navMetrics";
import type { Skin, SkinPart, SkinValue } from "./types";

const both = (value: string): SkinValue => ({ light: value, dark: value });
const by = (light: string, dark: string): SkinValue => ({ light, dark });

// Chakra's status palettes on the grey chassis: the word dark (a 800–900 step,
// as their light-mode greys are light) on a pale tint of itself, by day and by
// night alike. Their solid fills stay Chakra's.
const STATUS: Record<string, [fg: string, subtle: string, muted: string, emphasized: string]> = {
  red: ["#5c0d0d", "#fee2e2", "#fecaca", "#fca5a5"],
  orange: ["#4f2104", "#ffedd5", "#fed7aa", "#fdba74"],
  yellow: ["#3d2606", "#fef9c3", "#fef08a", "#fde047"],
  green: ["#06391a", "#dcfce7", "#bbf7d0", "#86efac"],
  teal: ["#05363a", "#ccfbf1", "#99f6e4", "#5eead4"],
  blue: ["#0b2559", "#dbeafe", "#bfdbfe", "#a3cfff"],
  cyan: ["#06354a", "#cffafe", "#a5f3fc", "#67e8f9"],
  purple: ["#3b0764", "#f3e8ff", "#e9d5ff", "#d8b4fe"],
  pink: ["#5c0d33", "#fce7f3", "#fbcfe8", "#f9a8d4"],
  brand: ["#04335c", "#d6eeff", "#addcff", "#85cbff"],
};

const statusTokens = Object.fromEntries(
  Object.entries(STATUS).flatMap(([palette, [fg, subtle, muted, emphasized]]) => [
    [`${palette}.fg`, both(fg)],
    [`${palette}.subtle`, both(subtle)],
    [`${palette}.muted`, both(muted)],
    [`${palette}.emphasized`, both(emphasized)],
  ]),
);

// Each palette's solid and the words on it, which the badge recipe draws a
// status chip from (and whatever else asks for a palette's solid): red and
// orange say attention, green and teal fine, yellow lemon, the rest blue;
// gray is the black label chip, its words as written (`case`) and a thin rim.
// White on the red is 5.6:1, on the green 5.1:1, on the blue 6.3:1; black on
// the lemon 19:1. A progress bar's `range` and a status dot's `lamp` are
// their own, so that a warning's orange stays told from a fault's red.
const RED = "#c9251c";
const GREEN = "#1f7d38";
const BLUE = "#2059c8";
const LEMON = "#f0fc60";
type Chip = [solid: string, contrast: string, range: string, lamp: string];
const blue: Chip = [BLUE, "#ffffff", LEMON, "#3d7be8"];
const CHIPS: Record<string, Chip> = {
  red: [RED, "#ffffff", "#ff4a3d", "#dc2a20"],
  orange: [RED, "#ffffff", "#ff9a2e", "#f08000"],
  yellow: [LEMON, "#000000", LEMON, LEMON],
  green: [GREEN, "#ffffff", LEMON, "#2fae4a"],
  teal: [GREEN, "#ffffff", LEMON, "#1fa898"],
  blue,
  cyan: blue,
  purple: blue,
  pink: blue,
  brand: blue,
  gray: ["#000000", "#ffffff", LEMON, "#5c5c5c"],
};

// A solid or subtle button's face in each palette (lib/skins' `buttonColor`):
// sage for gray, and a status button's own colour, its letters white (red
// 5.6:1, orange 6.0:1, yellow as a dark gold 6.3:1, green 5.2:1, teal 6.1:1,
// blue 6.3:1). `etch` is the engraving's shadow, `off` the letters disabled.
type Face = [face: string, ink: string, lit: string, shade: string, held: string, etch: string, off: string, heldInk: string];
const solidFace = (face: string, lit: string, shade: string, held: string): Face => [
  face,
  "#ffffff",
  lit,
  shade,
  held,
  `-1px -1px 0 ${shade}`,
  "#ffffff",
  "#ffffff",
];
const SAGE_FACE: Face = [
  "var(--jp-sage)",
  "var(--jp-sage-fg)",
  "var(--jp-sage-light)",
  "var(--jp-sage-dark)",
  "var(--jp-sage-held)",
  "1px 1px 0 var(--jp-sage-lip)",
  "#5a6654",
  "#0c140c",
];
const blueFace = solidFace("#2059c8", "#86abec", "#0e2f6e", "#19479f");
const FACES: Record<keyof typeof CHIPS, Face> = {
  red: solidFace("#c9251c", "#f0908a", "#64100b", "#a01c15"),
  orange: solidFace("#a84300", "#e59a66", "#521f00", "#853500"),
  yellow: solidFace("#7a5c00", "#d3b650", "#3b2c00", "#5f4800"),
  green: solidFace("#1f7d38", "#7cc690", "#0c3b19", "#18632c"),
  teal: solidFace("#0f6e66", "#6fbdb5", "#053631", "#0b5751"),
  blue: blueFace,
  cyan: blueFace,
  purple: blueFace,
  pink: blueFace,
  brand: blueFace,
  gray: SAGE_FACE,
};
const faceTokens = Object.fromEntries(
  Object.entries(FACES).flatMap(([palette, values]) =>
    ["face", "faceInk", "faceLit", "faceShade", "faceHeld", "faceEtch", "faceOff", "faceHeldInk"].map(
      (name, i) => [`${palette}.${name}`, both(values[i])],
    ),
  ),
);

const chipTokens = Object.fromEntries(
  Object.entries(CHIPS).flatMap(([palette, [solid, contrast, range, lamp]]) => [
    [`${palette}.solid`, both(solid)],
    [`${palette}.contrast`, both(contrast)],
    [`${palette}.range`, both(range)],
    [`${palette}.lamp`, both(lamp)],
    // Not colours: what else a chip takes from its palette.
    [`${palette}.case`, both(palette === "gray" ? "none" : "uppercase")],
    [`${palette}.rim`, both(palette === "gray" ? "#8a8a8a" : "rgba(0,0,0,0.45)")],
  ]),
);

// A panel's bevel: the light edge along its top and left, the dark one along
// its bottom and right, with a second, softer line inside each.
const BEVEL =
  "inset 0.0625rem 0.0625rem 0 var(--jp-edge-lit), inset -0.0625rem -0.0625rem 0 var(--jp-edge-shade)";

// --- Recipes shared by the parts ---------------------------------------

/** Engraved heavy capitals: tabs, buttons, a slider's stops. */
const ENGRAVED = {
  fontFamily: "'Archivo Black', Arimo, sans-serif",
  fontWeight: "400",
  textTransform: "uppercase",
  letterSpacing: "0.02em",
} as const;

/** A label or a chip: bold italic. */
const LABEL = {
  fontFamily: "Arimo, Helvetica, Arial, sans-serif",
  fontWeight: "700",
  fontStyle: "italic",
} as const;

/** A raised thing's edges: light along the top and left, dark under. */
const raised = (light: string, dark: string) => `${light} ${dark} ${dark} ${light}`;
/** A sunk thing's: the reverse. */
const sunk = (light: string, dark: string) => `${dark} ${light} ${light} ${dark}`;

const EDGE = "0.125rem";

const PANEL_EDGE = raised("var(--jp-edge-light)", "var(--jp-edge-dark)");
const SUNK_EDGE = sunk("var(--jp-edge-light)", "var(--jp-edge-dark)");
const SAGE_EDGE = raised("var(--jp-sage-light)", "var(--jp-sage-dark)");
const SAGE_HELD_EDGE = sunk("var(--jp-sage-light)", "var(--jp-sage-dark)");

const square = { borderRadius: "0" } as const;
/** No blur behind anything. */
const NO_FROST = { backdropFilter: "none", WebkitBackdropFilter: "none" };

/** A sage button's face: at rest, its bevel and its engraved words. */
const SAGE: SystemStyleObject = {
  ...square,
  bg: "var(--jp-sage)",
  borderStyle: "solid",
  borderWidth: EDGE,
  borderColor: SAGE_EDGE,
  boxShadow: "0 0 0 1px var(--jp-sage-ring)",
  color: "var(--jp-sage-fg)",
  textShadow: "1px 1px 0 var(--jp-sage-lip)",
  ...ENGRAVED,
};
/** Held down: darker, the bevel turned over, the letters near black. */
const SAGE_HELD: SystemStyleObject = {
  bg: "var(--jp-sage-held)",
  borderColor: SAGE_HELD_EDGE,
  color: "#0c140c",
  textShadow: "none",
};

// Held, said three times over: Chakra's hover (a mouse rests on what it
// presses) is otherwise as specific and written later.
const PRESSED = "&[data-pressing][data-pressing][data-pressing]";

/** A tab: a darker grey, engraved dark, with a bevel but no foot. */
const TAB: SystemStyleObject = {
  ...square,
  ...ENGRAVED,
  bg: "var(--jp-tab)",
  color: "var(--jp-tab-fg)",
  textShadow: "1px 1px 0 var(--jp-tab-lip)",
  borderStyle: "solid",
  borderWidth: `${EDGE} ${EDGE} 0 ${EDGE}`,
  borderColor: raised("#c4c4c4", "#3e3e3e"),
  boxShadow: "none",
  textDecoration: "none",
};
/** The tab in front: lighter, its letters white. */
const TAB_ON: SystemStyleObject = {
  bg: "var(--jp-tab-on)",
  color: "#ffffff",
  textShadow: "-1px -1px 0 #262626, 1px 1px 0 #555555",
};

/** A strip's foot: the black top edge of the pane its tabs stand on. */
const STRIP: SystemStyleObject = {
  ...square,
  bg: "transparent",
  boxShadow: "0 0.125rem 0 #c4c4c4",
  p: "0",
  gap: "0",
  borderWidth: "0",
  borderBottom: "0.375rem solid #000000",
  alignItems: "flex-end",
  minH: "0",
};

/** A tab's little menu box, three lines in it. */
const MENU_BOX: SystemStyleObject = {
  content: '""',
  display: "block",
  flexShrink: 0,
  boxSizing: "border-box",
  width: "0.875rem",
  height: "0.875rem",
  borderWidth: "0.0625rem",
  borderStyle: "solid",
  borderColor: "#ffffff",
  boxShadow: "-1px -1px 0 #333333, inset 1px 1px 0 #333333",
  backgroundImage:
    "repeating-linear-gradient(to bottom, #ffffff 0 0.0625rem, transparent 0.0625rem 0.1875rem)",
  backgroundSize: "0.4375rem 0.4375rem",
  backgroundPosition: "center",
  backgroundRepeat: "no-repeat",
};

/** A card's title, or a sheet's: the tab in front, hugging its words. */
const TITLE_TAB: SystemStyleObject = {
  ...TAB,
  ...TAB_ON,
  display: "inline-flex",
  alignItems: "center",
  alignSelf: "flex-end",
  justifySelf: "flex-start",
  flex: "0 1 auto",
  width: "fit-content",
  maxWidth: "100%",
  minWidth: "0",
  minHeight: "2rem",
  gap: "0.5rem",
  px: "0.75rem",
  my: "0",
  fontSize: "1.0625rem",
  lineHeight: "1.2",
  "& h2": { ...ENGRAVED, fontSize: "inherit", lineHeight: "inherit" },
  // A card's section icon isn't drawn: the tab is the name and its box.
  "&[data-section-title] > :not(h2)": { display: "none" },
  _after: MENU_BOX,
};

/** A modal that is a panel: not the voice overlay's clear one, nor a camera's. */
const PANEL_ONLY = "&:not([data-voice-overlay], [data-camera-dialog])";
/** And a part inside such a modal. */
const IN_PANEL = "&:not([data-voice-overlay] *, [data-camera-dialog] *)";

/** White paper's own colours, for what is drawn on it. */
const PAPER_TOKENS = {
  "--chakra-colors-fg": "#000000",
  "--chakra-colors-fg-muted": "#333333",
  "--chakra-colors-fg-subtle": "#555555",
  "--chakra-colors-bg-muted": "#e8e8e8",
  "--chakra-colors-bg-subtle": "#f2f2f2",
  "--chakra-colors-border": "#777777",
  "--chakra-colors-border-muted": "#aaaaaa",
  "--chakra-colors-gray-fg": "#000000",
  "--chakra-colors-color-palette-fg": "#000000",
} as const;

/**
 * A display pane's own colours: what its contents name, redefined on it — by
 * night white on black, by day black on white. The tokens made of other
 * tokens (a tile's face, a dial's) are resolved at the root, so they are
 * redefined too.
 */
function paneTokens(tokens: Record<string, string>): SystemStyleObject {
  return Object.fromEntries(
    Object.entries({
      ...tokens,
      "bg": "var(--jp-pane)",
      "dial-face": "var(--jp-pane)",
      "emboss-tile": tokens["bg-panel"],
      "emboss-well": tokens["bg-panel"],
      "lit-face": tokens["bg-panel"],
      "lit-fg": tokens.fg,
      "lit-muted": tokens["fg-muted"],
      "gray-fg": tokens.fg,
      // What a part with no palette of its own reads (a link's words): set
      // on <html>, so resolved there unless redefined here.
      "color-palette-fg": tokens.fg,
    }).map(([name, value]) => [`--chakra-colors-${name}`, value]),
  ) as unknown as SystemStyleObject;
}

// The status palettes' words and tints on the black pane: light words on dark
// tints (the darkest pair, blue's, is over 7:1).
const PANE_STATUS: Record<string, [fg: string, subtle: string]> = {
  red: ["#ff8a80", "#3a0d0a"],
  orange: ["#ffb86b", "#3a1f05"],
  yellow: ["#fde047", "#332b05"],
  green: ["#7ee08a", "#0c2e13"],
  teal: ["#6fe0d2", "#072e2b"],
  blue: ["#8cc8ff", "#0b2447"],
  cyan: ["#7fdcf5", "#062c38"],
  purple: ["#d8b4fe", "#2a0f45"],
  pink: ["#f9a8d4", "#3d0c25"],
  brand: ["#8cc8ff", "#0b2447"],
};

const PANE_NIGHT: SystemStyleObject = paneTokens({
  fg: "#ffffff",
  "fg-muted": "#d0d0d0",
  "fg-subtle": "#a8a8a8",
  "fg-error": "#ff8a80",
  "fg-warning": "#ffb86b",
  "fg-success": "#7ee08a",
  "fg-info": "#8cc8ff",
  "bg-muted": "#1f1f1f",
  "bg-subtle": "#141414",
  "bg-emphasized": "#3d3d3d",
  "bg-panel": "#161616",
  border: "#6a6a6a",
  "border-muted": "#4a4a4a",
  "border-subtle": "#3a3a3a",
  ...Object.fromEntries(
    Object.entries(PANE_STATUS).flatMap(([palette, [fg, subtle]]) => [
      [`${palette}-fg`, fg],
      [`${palette}-subtle`, subtle],
      [`${palette}-muted`, subtle],
    ]),
  ),
});

const PANE_DAY: SystemStyleObject = paneTokens({
  fg: "#000000",
  "fg-muted": "#333333",
  "fg-subtle": "#555555",
  "fg-error": "#8a0000",
  "fg-warning": "#6e3d00",
  "fg-success": "#0b5a24",
  "fg-info": "#0a3a8a",
  "bg-muted": "#ececec",
  "bg-subtle": "#f4f4f4",
  "bg-emphasized": "#d0d0d0",
  "bg-panel": "#f2f2f2",
  border: "#777777",
  "border-muted": "#aaaaaa",
  "border-subtle": "#c4c4c4",
});

const PANE: SystemStyleObject = {
  ...square,
  bg: "var(--jp-pane)",
  color: "var(--jp-pane-fg)",
  borderStyle: "solid",
  borderWidth: EDGE,
  borderColor: sunk("var(--jp-pane-light)", "var(--jp-pane-dark)"),
};

/** A white box, sunk: a status icon, the SCREEN field, the nav's strip. */
const PAPER: SystemStyleObject = {
  ...square,
  bg: "#fcfcfc",
  color: "#000000",
  borderStyle: "solid",
  borderWidth: EDGE,
  borderColor: sunk("#e8e8e8", "#333333"),
  ...PAPER_TOKENS,
};

/** A black label of white words: "SCREEN", "SYS ICONS". */
const BLACK_LABEL: SystemStyleObject = {
  ...LABEL,
  bg: "#000000",
  color: "#ffffff",
  textTransform: "uppercase",
  whiteSpace: "nowrap",
  lineHeight: "1.4",
};

/**
 * A menu, a raised panel holding a white paper list: the paper's words here;
 * its colour (`bg.menu`) and its frame (`menuShadow`) are tokens, since the
 * menus give those as style props, which outrank a recipe.
 */
const MENU: SystemStyleObject = {
  ...square,
  color: "#000000",
  ...PAPER_TOKENS,
};
const MENU_FRAME =
  "inset 0 0 0 0.3125rem var(--jp-panel), inset 0 0 0 0.375rem #333333, 0 0 0 0.0625rem #333333, 0.25rem 0.25rem 0 rgba(0, 0, 0, 0.4)";

// --- Form fields ---------------------------------------------------------

const FIELD_EDGE = sunk("#eeeeee", "#333333");
/** The palette's face tokens as CSS variables, for a list of colours. */
const faceVar = (name: string) => `var(--chakra-colors-color-palette-${name})`;

/**
 * A field: white paper sunk into what it lies on, by night too, with black
 * words. Focused, a black line with a lemon one round it.
 */
const FIELD: SystemStyleObject = {
  ...square,
  bg: "#fcfcfc",
  color: "#000000",
  caretColor: "#000000",
  colorScheme: "light",
  borderStyle: "solid",
  borderWidth: EDGE,
  borderColor: FIELD_EDGE,
  fontFamily: "Arimo, Helvetica, Arial, sans-serif",
  _placeholder: { color: "#5c5c5c" },
  _focusVisible: {
    outline: "0.125rem solid #000000",
    outlineOffset: "0",
    boxShadow: "0 0 0 0.25rem " + LEMON,
    borderColor: FIELD_EDGE,
  },
  _disabled: { opacity: 1, bg: "#cccccc", color: "#444444", cursor: "disabled" },
  _invalid: { borderColor: RED },
  // A native select's list is the device's, on white.
  "& > option, & > optgroup": { bg: "#ffffff", color: "#000000" },
};

// --- The tiles and what is inside the sheets ----------------------------

/** A glossy lamp: green or red lit, a dark bulb unlit. */
const lamp = (from: string, to: string, hi: string) =>
  `radial-gradient(circle at 35% 30%, ${hi} 0 14%, ${from} 42%, ${to} 100%)`;
const LAMP_GREEN = lamp("#46c246", "#1d6b1d", "#d8ffd2");
const LAMP_RED = lamp("#dc452e", "#7a1d10", "#ffd6cc");
const LAMP_OFF =
  "radial-gradient(circle at 35% 30%, #7a5a54 0 10%, #3b1d19 45%, #170a08 100%)";
const LAMP_SHADE =
  "0 0 0 1px #000000, inset -1px -2px 2px rgba(0,0,0,.35)";
/** An unlit lamp's rim, to be seen on black. */
const LAMP_DARK_SHADE = "0 0 0 1px #000000, 0 0 0 2px #555555";

const LAMP_SIZE = "0.875rem";
const LAMP: SystemStyleObject = {
  content: '""',
  position: "absolute",
  boxSizing: "border-box",
  width: LAMP_SIZE,
  height: LAMP_SIZE,
  borderRadius: "full",
  backgroundImage: LAMP_OFF,
  boxShadow: LAMP_DARK_SHADE,
};

/** The point at an arrow tag's right end, and its outline's width. */
const POINT = "0.875rem";
const arrow = (point: string) =>
  `polygon(0 0, calc(100% - ${point}) 0, 100% 50%, calc(100% - ${point}) 100%, 0 100%)`;

// The blue of a tag that is on: as bright as white words allow (4.58:1); the
// part of a dimmed light's tag past its brightness is a step deeper (5.9:1),
// and held both go down (7.1:1 and 8.9:1). Off is navy (19.5:1).
const TAG_ON = "#3871de";
const TAG_ON_REST = "#2d5fc0";
const TAG_HELD = "#2554ae";
const TAG_HELD_REST = "#1d4490";
const TAG_OFF = "#0a0a1c";
const TAG_OFF_HELD = "#1e1e3c";

/** The fill: the bright blue as far as the light's brightness, then deeper. */
const fill = (bright: string, rest: string) =>
  `linear-gradient(to right, ${bright} calc(var(--tile-pct, 1) * 100%), ${rest} 0)`;

const LIT = "&:is([data-led=on], [data-led=run], [data-led=done])";
const HELD = "&[data-pressing]";

/** A label box of white, black words with a thin black edge. */
const WHITE_LABEL: SystemStyleObject = {
  ...LABEL,
  ...square,
  display: "inline-block",
  width: "fit-content",
  maxWidth: "100%",
  bg: "#fcfcfc",
  color: "#000000",
  border: "1px solid #000000",
  px: "0.375rem",
  lineHeight: "1.35",
};
/** A chip of a thermostat's status. */
const CHIP_BASE: SystemStyleObject = {
  ...LABEL,
  display: "inline-block",
  color: "#ffffff",
  px: "0.375rem",
  lineHeight: "1.4",
  whiteSpace: "nowrap",
  border: "1px solid rgba(0,0,0,0.45)",
};
/** A black label chip: what is read, not acted on. */
const BLACK_CHIP: SystemStyleObject = {
  bg: "#000000",
  borderColor: "#8a8a8a",
  textTransform: "none",
};

/** An engraved caption on a dark grey label. */
const CAPTION: SystemStyleObject = {
  ...ENGRAVED,
  ...square,
  display: "inline-block",
  width: "fit-content",
  bg: "#5c5c5c",
  color: "#ffffff",
  textShadow: "-1px -1px 0 #262626",
  px: "0.5rem",
  fontSize: "0.8125rem",
  lineHeight: "1.6",
};

/** A thermostat that is off: dim, not gone. */
const OFF = "&[data-climate=off]";

// --- Home's cards --------------------------------------------------------

/** A wire's arrow, pointing the way the power goes. */
const arrowPicture = (towards: "left" | "right") => {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 24'><path ${towards === "left" ? "transform='matrix(-1 0 0 1 40 0)' " : ""}d='M10 8h9V3l12 9-12 9v-5h-9z' fill='#d42a20' stroke='#000000' stroke-width='1.5'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};

/** A title block's gap: the lemon between its boxes. */
const TB_GAP = "0.375rem";
/** A black box of white bold italic words in a title block. */
const TB_BOX: SystemStyleObject = {
  ...LABEL,
  bg: "#000000",
  color: "#ffffff",
  minW: "0",
  alignSelf: "stretch",
  justifySelf: "stretch",
  textAlign: "center",
  m: "0",
  px: "0.375rem",
};
/** A box's own lines, centred both ways. */
const TB_CENTRE: SystemStyleObject = {
  ...TB_BOX,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
};
/** A box's caption: upright capitals. */
const tbCaption = (text: string): SystemStyleObject => ({
  ...TB_BOX,
  content: `"${text}" / ""`,
  fontStyle: "normal",
  fontSize: "0.875rem",
  letterSpacing: "0.06em",
  py: "0.125rem",
});
/** The black carried across the gap beside or under a box (a pixel over, or
    a rounded layout leaves a hair of lemon). */
const BRIDGE_ACROSS = `calc(${TB_GAP} + 1px) 0 0 #000000`;
const BRIDGE_DOWN = `0 calc(${TB_GAP} + 1px) 0 #000000`;
/** The moon's drawing over its lit share. */
const TB_MOON: SystemStyleObject = {
  ...TB_CENTRE,
  lineHeight: "1.15",
  "&::after": {
    content: 'attr(data-moon-lit) / ""',
    fontSize: "max(0.875rem, 0.4em)",
  },
};
/** The song playing's box, and its tag drawn as words in it. */
const TB_SONG: SystemStyleObject = {
  ...TB_BOX,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};
const TB_SONG_TAG: SystemStyleObject = {
  m: "0",
  justifyContent: "center",
  py: "0",
  bg: "transparent",
  borderWidth: "0",
  color: "#ffffff",
};
const HAS_TEMP = "&:has([data-tb=temp])";
const HAS_MOON = "&:has([data-moon-line])";

const GREEN_CHIP: SystemStyleObject = { ...CHIP_BASE, bg: GREEN };

/** The readout pill's face, for a figure a part addresses from outside. */
const PILL: SystemStyleObject = {
  display: "inline-flex",
  alignItems: "baseline",
  justifyContent: "center",
  bg: "#000000",
  color: "#ffffff",
  borderRadius: "full",
  borderStyle: "solid",
  borderWidth: EDGE,
  borderColor: "#ffffff",
  px: "0.5em",
  fontFamily: "var(--display-font)",
  fontWeight: "700",
  fontStyle: "italic",
  lineHeight: "1.2",
  whiteSpace: "nowrap",
};

const HEADER_GUTTER = `calc(${PAGE_GUTTER} - 0.25rem)`;

/** The header at any of these levels of giving way (lib/headerFit). */
const fitted = (...levels: string[]) =>
  `&:is(${levels.map((l) => `[data-header-fit="${l}"]`).join(", ")})`;

// A tile is a row here: the grids of tiles (lib/lightsConfig's templates, the
// fans') take as many 20rem rows as fit, one at the least.
const TILE_VARS = {
  "--tile-columns": "repeat(auto-fill, minmax(min(100%, 20rem), 1fr))",
};

export const jurassicPark: Skin = {
  parts: {
    card: {
      base: {
        borderStyle: "solid",
        borderWidth: EDGE,
        borderColor: PANEL_EDGE,
        boxShadow: BEVEL,
        p: "0.375rem",
      },
    },
    cardHeader: {
      base: {
        px: "0",
        pt: "0",
        // (Important: Board gives its header these as style props, which
        // outrank a recipe.)
        pb: "0 !important",
        gap: "0.5rem",
        alignItems: "flex-end !important",
        minH: "2rem",
        // What the header holds besides the tab stands on the panel, a
        // little clear of the pane under it.
        "& > :not(:first-child)": { mb: "0.25rem" },
      },
    },
    // A heading inside a card's contents (the calendar's days) is no tab, and
    // one inside a sheet's title (the chat's) no second tab. Said here, where
    // the heading takes the part: its own `css` outranks any recipe's.
    cardTitle: {
      base: {
        "&:not(.chakra-card__body *, [data-board-pane] *, .chakra-dialog__title *, .chakra-drawer__title *)":
          TITLE_TAB,
        // Over a column of wells in a sheet (the weather's): at its left, not
        // the foot-of-a-row's place a header gives it.
        "&:is(:is(.chakra-dialog__body, .chakra-drawer__body) .chakra-stack > *)": {
          alignSelf: "flex-start",
        },
      },
    },
    cardBody: {
      base: {
        ...PANE,
        p: "0.5rem",
        m: "0",
        // A title block is the card: no pane under it.
        "&:has(> [data-title-block])": {
          bg: "transparent",
          borderWidth: "0",
          p: "0",
        },
        // A list is white paper by night too. (Said twice: as specific as
        // the night's own colours, and after them.)
        "&[data-list-pane][data-list-pane]": {
          "--jp-pane": "#fcfcfc",
          "--jp-pane-fg": "#000000",
          ...PANE_DAY,
          "& > div": { mt: "0.25rem" },
          "& > [data-card-title]": { mt: "0" },
          "& [data-card-title] h2": CAPTION,
        },
      },
      light: PANE_DAY,
      dark: PANE_NIGHT,
    },
    // /home's "+N more" (index.css's foot): a sage button on the panel.
    button: {
      base: {
        ...SAGE,
        _hover: { bg: "var(--jp-sage)" },
        [PRESSED]: SAGE_HELD,
        "&[data-pressing]::after": { opacity: 0 },
        _disabled: {
          opacity: 1,
          color: "#5a6654",
          textShadow: "1px 1px 0 var(--jp-sage-lip)",
          cursor: "disabled",
          "& svg": { opacity: 0.6 },
        },
      },
    },
    // A ghost or plain button has no face, as everywhere.
    buttonBare: {
      base: {
        bg: "transparent",
        borderColor: "transparent",
        boxShadow: "none",
        color: "colorPalette.fg",
        textShadow: "none",
        _hover: { bg: "transparent" },
        [PRESSED]: {
          bg: "bg.muted",
          borderColor: "transparent",
          color: "colorPalette.fg",
        },
        _disabled: { color: "colorPalette.fg", opacity: 0.5, textShadow: "none" },
        // A side panel's close button (Chakra's CloseButton, a ghost) is a
        // sage button all the same: said here, in the button's own recipe,
        // which lies over the drawer's slot.
        "&.chakra-drawer__closeTrigger, &.chakra-dialog__closeTrigger": {
          ...SAGE,
          [PRESSED]: SAGE_HELD,
        },
      },
    },
    chip: {
      base: {
        ...square,
        ...LABEL,
        textTransform: "var(--chakra-colors-color-palette-case, uppercase)",
        boxShadow: "none",
        bg: "colorPalette.solid",
        color: "colorPalette.contrast",
        borderStyle: "solid",
        borderWidth: "1px",
        borderColor: "colorPalette.rim",
        // A figure's unit keeps its letters (kW, not KW).
        "& [data-verbatim]": { textTransform: "none" },
      },
    },
    chipOutline: {
      base: {
        bg: "#fcfcfc",
        color: "#000000",
        textTransform: "none",
        boxShadow: "none",
        borderColor: "#000000",
      },
    },
    tabList: {
      base: { "&:not([data-nav] *)": { ...STRIP, _before: { display: "none" } } },
    },
    tab: {
      base: {
        "&:not([data-nav] *)": {
          ...TAB,
          justifyContent: "center",
          _selected: TAB_ON,
          "&::before": { display: "none" },
        },
      },
    },
    segmentRoot: { base: { ...STRIP, "--segment-radius": "0px" } },
    segmentItem: {
      base: {
        ...TAB,
        color: "var(--jp-tab-fg)",
        // Engraved capitals are wide: five stops must fit a phone's card.
        [PHONE_MEDIA]: { px: "0.375rem", letterSpacing: "0", fontSize: "0.75rem" },
        "&[data-state=checked]": TAB_ON,
        "&::before": { display: "none" },
      },
    },
    segmentIndicator: { base: { display: "none" } },
    // Settings' Theme row: swatches over names, not tabs. The chosen one in
    // a frame of the words' colour, its name turned over (white on black by
    // day; black on white in the night's black pane).
    themeSegments: {
      base: {
        boxShadow: "none",
        borderBottom: "0",
        alignItems: "stretch",
        "& [data-part=item]": {
          bg: "transparent",
          borderWidth: "0",
          color: "fg",
          textShadow: "none",
          fontFamily: "Arimo, Helvetica, Arial, sans-serif",
          fontWeight: "700",
          textTransform: "none",
          letterSpacing: "0",
        },
        "& [data-part=item][data-state=checked] [data-palette-swatch]": {
          outline: "0.1875rem solid var(--chakra-colors-fg)",
          outlineOffset: "0.125rem",
        },
        "& [data-part=item][data-state=checked] [data-palette-name]": {
          bg: "var(--chakra-colors-fg)",
          color: "var(--jp-pane)",
        },
        "& [data-palette-swatch]": { mb: "0.25rem", ...square },
      },
    },
    // Two engraved cells in a well, the side that is on held down.
    switchControl: {
      base: {
        ...square,
        width: "auto",
        height: "auto",
        bg: "var(--jp-well)",
        borderStyle: "solid",
        borderWidth: EDGE,
        borderColor: SUNK_EDGE,
        boxShadow: "none",
        p: "0.125rem",
        gap: "0.125rem",
        _checked: { bg: "var(--jp-well)" },
        "&::before, &::after": {
          ...SAGE,
          display: "block",
          px: "0.375rem",
          fontSize: "0.75rem",
          lineHeight: "1.25rem",
          textAlign: "center",
          minWidth: "2.25rem",
        },
        "&::before": { content: '"ON" / ""' },
        "&::after": { content: '"OFF" / ""' },
        "&[data-state=checked]::before": SAGE_HELD,
        "&[data-state=unchecked]::after": SAGE_HELD,
      },
    },
    switchThumb: { base: { display: "none" } },
    sliderTrack: {
      base: {
        ...square,
        bg: "#000000",
        height: "0.875rem",
        borderStyle: "solid",
        borderWidth: EDGE,
        borderColor: sunk("#d2d2d2", "#424242"),
        boxShadow: "none",
      },
    },
    sliderRange: { base: { bg: "transparent" } },
    sliderThumb: {
      base: {
        ...square,
        width: "1.25rem",
        height: "1.875rem",
        bg: "var(--jp-sage)",
        borderStyle: "solid",
        borderWidth: EDGE,
        borderColor: SAGE_EDGE,
        boxShadow: "0 0 0 1px var(--jp-sage-ring)",
        // Two engraved lines, standing.
        backgroundImage:
          "linear-gradient(#4f564b, #4f564b), linear-gradient(#e2e9dc, #e2e9dc), linear-gradient(#4f564b, #4f564b), linear-gradient(#e2e9dc, #e2e9dc)",
        backgroundSize: "1px 55%",
        backgroundPosition:
          "calc(50% - 3px) center, calc(50% - 2px) center, calc(50% + 2px) center, calc(50% + 3px) center",
        backgroundRepeat: "no-repeat",
      },
    },
    sliderMarker: {
      base: { ...ENGRAVED, color: "fg", textShadow: "none" },
    },
    sliderMarkerTick: { base: { ...square, bg: "#8a8a8a" } },
    progressTrack: {
      base: {
        ...square,
        bg: "#000000",
        border: "0.125rem solid #ffffff",
        outline: "1px solid #464646",
        boxShadow: "none",
      },
    },
    progressRange: {
      base: {
        ...square,
        bgColor: "colorPalette.range",
        "--track-color": "var(--chakra-colors-color-palette-range)",
        // In cells.
        "&:not([data-state=indeterminate])": {
          backgroundImage:
            "repeating-linear-gradient(to right, transparent 0 0.5rem, rgba(0,0,0,0.3) 0.5rem 0.625rem)",
        },
        "&[data-state=indeterminate]": { bgColor: "transparent" },
      },
    },
    toast: {
      base: {
        ...PAPER,
        borderRadius: "0",
        boxShadow: "0.1875rem 0.1875rem 0 rgba(0,0,0,0.45)",
        alignItems: "center",
        pe: "3.5rem",
        py: "0.625rem",
        minH: "3.25rem",
        // Over the recipe's face by type.
        "&[data-type]": {
          bg: "#fcfcfc",
          color: "#000000",
          borderColor: sunk("#e8e8e8", "#333333"),
        },
        "&[data-type=success]::before, &[data-type=error]::before": {
          ...LABEL,
          textTransform: "uppercase",
          color: "#ffffff",
          px: "0.375rem",
          flexShrink: 0,
          border: "1px solid rgba(0,0,0,0.45)",
        },
        "&[data-type=success]::before": { content: '"DONE" / ""', bg: GREEN },
        // The chip says it: no icon beside it (an svg of the root's own; the
        // toaster gives it no class). A warning's chip is orange.
        "&[data-type=success] > svg, &[data-type=error] > svg": { display: "none" },
        "&[data-type=warning] .chakra-toast__indicator": { bg: "#a04800" },
        "&[data-type=error]::before": { content: '"FAILED" / ""', bg: RED },
      },
    },
    toastText: { base: { ...LABEL, color: "#000000", opacity: 1 } },
    toastIndicator: {
      base: {
        boxSize: "1.75rem",
        p: "0.25rem",
        // Important: over the toaster's own colour prop.
        color: "#ffffff !important",
        bg: BLUE,
      },
    },
    toastClose: {
      base: {
        ...SAGE,
        _hover: { bg: "var(--jp-sage)" },
        width: "2rem",
        height: "2rem",
        p: "0",
        justifyContent: "center",
        top: "calc(50% - 1rem)",
        insetEnd: "0.5rem",
        [PRESSED]: SAGE_HELD,
      },
    },
    tooltip: {
      base: {
        ...square,
        ...LABEL,
        "--tooltip-bg": "#000000",
        color: "#ffffff",
        outline: "1px solid #8a8a8a",
        boxShadow: "none",
      },
    },
    menu: { base: { ...MENU, ...LABEL } },
    // A status dot.
    statusLamp: {
      base: {
        bg: "colorPalette.lamp",
        backgroundImage:
          "radial-gradient(circle at 35% 30%, rgba(255,255,255,0.85) 0 14%, rgba(255,255,255,0) 45%, rgba(0,0,0,0.35) 100%)",
        boxShadow: "0 0 0 1px #000000",
      },
    },
    // A question is a white label box.
    chatQuestion: {
      base: {
        ...LABEL,
        bg: "#fcfcfc",
        color: "#000000",
        border: "1px solid #000000",
      },
    },
    menuRow: {
      base: {
        ...square,
        ...LABEL,
        fontWeight: "700 !important",
        color: "#000000",
        bg: "transparent",
        // Important: the menu gives its rows their colours as style props,
        // which outrank a recipe — black on black under a finger otherwise.
        _highlighted: { bg: "#000000 !important", color: "#ffffff !important" },
        _selected: { bg: "#000000", color: "#ffffff" },
        "&[data-pressing]": { bg: "#000000 !important", color: "#ffffff !important" },
      },
    },
    menuFacts: {
      base: {
        "& .chakra-data-list__itemLabel": { color: "#000000" },
        "& [data-menu-title] p": { color: "#000000" },
        "& [data-menu-title] svg": { color: "#000000" },
      },
    },
    menuRule: {
      base: {
        display: "block",
        height: "2px",
        my: "0.5rem",
        bg: "transparent",
        borderTop: "1px solid #777777",
        borderBottom: "1px solid #ffffff",
      },
    },
    // A solid or subtle button in its palette's colour (gray's is sage).
    buttonColor: {
      base: {
        bg: "colorPalette.face",
        color: "colorPalette.faceInk",
        borderColor: raised(faceVar("face-lit"), faceVar("face-shade")),
        textShadow: faceVar("face-etch"),
        _hover: { bg: "colorPalette.face" },
        _expanded: { bg: "colorPalette.face" },
        _disabled: { color: "colorPalette.faceOff" },
        [PRESSED]: {
          bg: "colorPalette.faceHeld",
          color: "colorPalette.faceHeldInk",
          borderColor: sunk(faceVar("face-lit"), faceVar("face-shade")),
          textShadow: "none",
        },
      },
    },
    // --- Forms ------------------------------------------------------------
    field: { base: FIELD },
    // Room for the arrow's box beside the words.
    selectField: { base: { ...FIELD, paddingInlineEnd: "2.75rem" } },
    // A select's arrow in a small sage box at the field's right end.
    selectArrow: {
      base: {
        ...SAGE,
        insetEnd: "0.25rem",
        width: "1.75rem",
        height: "calc(100% - 0.5rem)",
        boxSizing: "border-box",
        _disabled: { opacity: 0.55 },
      },
    },
    fieldLabel: { base: LABEL },
    fieldHelp: { base: { fontFamily: "Arimo, Helvetica, Arial, sans-serif", fontWeight: "400" } },
    fieldError: { base: { ...LABEL, color: "fg.error" } },
    dataLabel: { base: LABEL },
    // A long value (an agent's name) breaks rather than leaving its card.
    dataValue: { base: { minW: "0", overflowWrap: "anywhere" } },
    emptyIcon: { base: { color: "fg" } },
    emptyTitle: { base: { ...ENGRAVED, textShadow: "none" } },
    emptyText: { base: { fontFamily: "Arimo, Helvetica, Arial, sans-serif" } },
    // A grey bar, square however round its caller asks (a circle's too).
    // (Important: SkeletonCircle and `rounded` are style props.)
    skeleton: { base: { borderRadius: "0 !important", bg: "bg.emphasized" } },
    // A square that turns by eighths.
    spinner: { base: { ...square, animationTimingFunction: "steps(8)" } },
    // A groove.
    separator: { base: { borderColor: "#6a6a6a", boxShadow: "0 1px 0 rgba(255,255,255,0.35)" } },
    link: {
      base: {
        ...square,
        ...LABEL,
        color: "fg",
        textDecoration: "underline",
        textUnderlineOffset: "3px",
        textDecorationColor: "currentColor",
      },
    },
    ringTrack: {
      base: {},
      light: { stroke: "#d4d4d4" },
      dark: { stroke: "#4a4a4a" },
    },
    // (Important: the timer asks for round ends as a style prop.)
    ringRange: {
      base: { stroke: "colorPalette.range", strokeLinecap: "butt !important" },
      // Lemon can't be seen on paper.
      light: { stroke: "#8a7000" },
    },
    actionBar: {
      base: {
        ...square,
        bg: "var(--jp-panel)",
        color: "#000000",
        borderStyle: "solid",
        borderWidth: EDGE,
        borderColor: PANEL_EDGE,
        boxShadow: BEVEL,
      },
    },
    actionBarRule: { base: { width: "0.125rem", bg: "var(--jp-well)" } },
    // A chart's dot, a legend's key, a forecast's range bar, the voice orb:
    // square, as everything here.
    squared: { base: square },
    // A sheet, a dialog, a desktop's side panel (the dialog's and the
    // drawer's slots): a raised panel, its title the tab.
    sheet: {
      base: {
        [PANEL_ONLY]: {
          ...square,
          bg: "var(--jp-panel)",
          color: "#000000",
          borderStyle: "solid",
          borderWidth: EDGE,
          borderColor: PANEL_EDGE,
          boxShadow: BEVEL,
        },
      },
    },
    sheetHeader: {
      base: {
        [IN_PANEL]: { alignItems: "center", pt: "0.5rem", px: "0.5rem", pb: "0.5rem" },
      },
    },
    sheetTitle: {
      base: {
        // The tab's own foot, where no pane lies under it.
        [IN_PANEL]: { ...TITLE_TAB, alignSelf: "center", borderBottomWidth: EDGE },
        // A camera's full screen is no panel, but its name is a tab too.
        "&:is([data-camera-dialog] *)": {
          ...TITLE_TAB,
          alignSelf: "center",
          borderBottomWidth: EDGE,
          flex: "0 1 auto",
          marginInlineEnd: "auto",
          // A long name is cut with an ellipsis, which a flex box can't do.
          display: "block",
          lineHeight: "1.75rem",
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          _after: { display: "none" },
        },
      },
    },
    sheetBody: {
      base: {
        [IN_PANEL]: {
          px: "0.5rem",
        },
      },
    },
    backdrop: {
      base: {
        "&:not([data-voice-backdrop])": {
          bg: "rgba(0,0,0,0.55)",
          ...NO_FROST,
        },
      },
    },
    closeButton: {
      base: {
        [IN_PANEL]: {
          // Said thrice over: a ghost close button has a face here too. (By
          // an attribute: a "&&&" key makes no rule.)
          "&[data-scope][data-scope][data-scope]": SAGE,
          [PRESSED]: SAGE_HELD,
        },
      },
    },
    // The chassis, opaque, with the header's row in a well on it.
    header: {
      // (Cast: the typing knows no selector computed under a media query.)
      base: {
        bg: "bg",
        ...NO_FROST,
        "&::before": {
          content: '""',
          position: "absolute",
          zIndex: -1,
          top: `calc(${HEADER_TOP} + 0.125rem)`,
          bottom: "0.125rem",
          left: `calc(env(safe-area-inset-left, 0px) + ${HEADER_GUTTER})`,
          right: `calc(env(safe-area-inset-right, 0px) + ${HEADER_GUTTER})`,
          bg: "var(--jp-well)",
          border: "0.125rem solid",
          borderColor: SUNK_EDGE,
        },
        "&::after": { display: "none" },
        // The label goes with the word as the header gives way
        // (lib/headerFit).
        [fitted("icon", "tight", "lean", "bare")]: {
          "& [data-header-name]::before": { display: "none" },
          "& [data-header-field]": { px: "0.25rem", clipPath: "none" },
        },
        // A crowded phone: a status icon's lamp in its corner, not beside.
        [PHONE_MEDIA]: {
          [fitted("tight", "lean", "bare")]: {
            "& [data-header-status] button": {
              width: "2rem",
              px: "0",
              "&::before": {
                position: "absolute",
                top: "1px",
                left: "1px",
                width: "0.375rem",
                height: "0.375rem",
              },
            },
          },
        },
      } as SystemStyleObject,
    },
    // The name is the SCREEN field: a black chevron pointing into a notched
    // white field.
    headerName: {
      base: {
        gap: "0",
        "&::before": {
          ...BLACK_LABEL,
          content: '"SCREEN" / ""',
          display: "flex",
          alignItems: "center",
          alignSelf: "stretch",
          flexShrink: 0,
          fontSize: "0.875rem",
          pl: "0.625rem",
          pr: "1.125rem",
          clipPath:
            "polygon(0 0, calc(100% - 0.875rem) 0, 100% 50%, calc(100% - 0.875rem) 100%, 0 100%)",
          marginInlineEnd: "-0.5rem",
        },
        "& [data-header-field]": {
          ...PAPER,
          minH: "2rem",
          pl: "1.25rem",
          pr: "1.25rem",
          clipPath: "polygon(0 0, 100% 0, 100% 100%, 0 100%, 0.875rem 50%)",
        },
        [PHONE_MEDIA]: {
          "&::before": { display: "none" },
          "& [data-header-field]": { px: "0.375rem", clipPath: "none" },
        },
      },
    },
    headerWord: {
      base: { ...LABEL, color: "#000000", fontSize: "1.125rem" },
    },
    // A status icon in a white box with its lamp.
    statusIcon: {
      base: {
        ...PAPER,
        _hover: { bg: "#fcfcfc" },
        boxShadow: "none",
        minWidth: "0",
        width: "auto",
        height: "2rem",
        px: "0.25rem",
        gap: "0.25rem",
        position: "relative",
        "&::before": {
          content: '""',
          flexShrink: 0,
          width: "0.5625rem",
          height: "0.5625rem",
          borderRadius: "full",
          backgroundImage: lamp("#46c246", "#1d6b1d", "#d8ffd2"),
          boxShadow: "0 0 0 1px #000000",
        },
        "&[data-led=bad]::before": {
          backgroundImage: lamp("#dc452e", "#7a1d10", "#ffd6cc"),
        },
        [PRESSED]: { bg: "#e0e0e0", color: "#000000" },
      },
    },
    // The navigation: a white strip in a raised chassis frame.
    nav: {
      base: {
        ...square,
        bg: "var(--jp-panel)",
        ...NO_FROST,
        borderStyle: "solid",
        borderWidth: EDGE,
        borderColor: PANEL_EDGE,
        boxShadow: BEVEL,
      },
    },
    navStrip: {
      base: {
        ...PAPER,
        gap: "0",
        boxShadow: "none",
        "&::before": {
          ...BLACK_LABEL,
          content: '"SYS ICONS" / ""',
          alignSelf: "center",
          textAlign: "center",
          flexShrink: 0,
          fontSize: "0.75rem",
          px: "0.375rem",
          mx: "0.375rem",
          my: "0.375rem",
        },
        // The rail is narrower than the words at that size.
        "&[aria-orientation=vertical]::before": {
          fontSize: "0.625rem",
          mx: "0",
          px: "0.125rem",
        },
        [PHONE_MEDIA]: { "&::before": { display: "none" } },
      },
    },
    navEntry: {
      base: {
        ...square,
        _first: square,
        _last: square,
        fontFamily: "Arimo, Helvetica, Arial, sans-serif",
        fontWeight: "400",
        textTransform: "none",
        bg: "transparent",
        color: "#000000",
        _selected: {
          bg: "transparent",
          color: "#000000",
          "& [data-nav-label]": { bg: "#000000", color: "#ffffff" },
        },
        "& [data-nav-label]": { px: "0.3125rem", lineHeight: "1.3" },
        "&[data-pressing]": { boxShadow: "none", bg: "#d8d8d8" },
      },
    },
    // A row: its lamp, then its arrow tag. The button itself has no face.
    // (Cast: the typing knows no selector computed from a constant.)
    rowTile: {
      base: {
        bg: "transparent",
        borderWidth: "0",
        boxShadow: "none",
        overflow: "visible",
        ...square,
        ps: "1.375rem",
        justifyContent: "center",
        "&::before": {
          ...LAMP,
          inset: "auto",
          left: "0.0625rem",
          top: `calc(50% - ${LAMP_SIZE} / 2)`,
          zIndex: 0,
          transition: "none",
        },
        [LIT]: {
          "&::before": { backgroundImage: LAMP_GREEN, boxShadow: LAMP_SHADE },
        },
        "&[data-led=run]::before": { backgroundImage: LAMP_RED },
        // Lit, the tag is blue.
        [`${LIT} [data-tile-tag]::before`]: {
          background: fill(TAG_ON, TAG_ON_REST),
        },
        // Held, the tag darkens in place of the press's shade.
        "&::after": { display: "none" },
        [`${HELD} [data-tile-tag]`]: { bg: "#b4b4c4" },
        [`${HELD} [data-tile-tag]::before`]: { background: TAG_OFF_HELD },
        [`${HELD}${LIT.slice(1)} [data-tile-tag]::before`]: {
          background: fill(TAG_HELD, TAG_HELD_REST),
        },
      },
      light: { [`${HELD} [data-tile-tag]`]: { bg: "#000000" } },
    } as SkinPart,
    // The arrow: an outline shape, and the coloured one 2px inside it.
    tileTag: {
      base: {
        flex: "1",
        position: "relative",
        isolation: "isolate",
        alignItems: "center",
        flexDirection: "row",
        minH: "2.5rem",
        py: "0.25rem",
        ps: "0.625rem",
        pe: "1.375rem",
        gap: "0.5rem",
        bg: "#ffffff",
        color: "#ffffff",
        clipPath: arrow(POINT),
        "--chakra-colors-fg": "#ffffff",
        "--chakra-colors-fg-muted": "#ffffff",
        "--chakra-colors-fg-success": "#ffffff",
        "&::before": {
          content: '""',
          position: "absolute",
          zIndex: -1,
          inset: EDGE,
          background: TAG_OFF,
          clipPath: arrow("calc(" + POINT + " - 0.0625rem)"),
        },
      },
      // By day the outline is the words' black.
      light: { bg: "#000000" },
    },
    tileIcon: {
      base: {
        boxSize: "1.5rem",
        color: "#ffffff",
        "& svg": { width: "1.5rem", height: "1.5rem" },
      },
    },
    // Name and status in one row.
    tileText: {
      base: { flexDirection: "row", alignItems: "center", gap: "0.5rem" },
    },
    tileName: {
      base: {
        ...LABEL,
        flex: "1",
        minW: "0",
        color: "#ffffff",
        textTransform: "uppercase",
      },
    },
    tileStatus: {
      base: {
        ...LABEL,
        flexShrink: 0,
        whiteSpace: "nowrap",
        color: "#ffffff",
        textTransform: "uppercase",
      },
    },
    // The tag draws the brightness itself (--tile-pct).
    tileFill: { base: { display: "none" } },
    // A fan's tag holds a Stat: its two rows become the one.
    fanRow: {
      base: {
        "& .chakra-stat__root": {
          flex: "1",
          minW: "0",
          flexDirection: "row",
          alignItems: "center",
          gap: "0.5rem",
        },
        "& [data-tile-group]": { display: "contents" },
        "& [data-tile-glyph]": {
          order: -1,
          "--chakra-colors-teal-solid": "#ffffff",
          "--chakra-colors-fg-subtle": "#ffffff",
          color: "#ffffff",
        },
        "& .chakra-stat__label": {
          ...LABEL,
          flex: "1",
          minW: "0",
          color: "#ffffff",
          textTransform: "uppercase",
          fontSize: "0.875rem",
        },
        "& .chakra-stat__valueText, & .chakra-badge": {
          ...LABEL,
          flexShrink: 0,
          fontSize: "0.875rem",
          lineHeight: "1.4",
          color: "#ffffff",
          bg: "transparent",
          borderWidth: "0",
          p: "0",
          textTransform: "uppercase",
        },
        // On: its speed. Off: the word.
        "& [data-tile-help]": { display: "none" },
        "&:not([data-led=on]) .chakra-stat__valueText": { display: "none" },
      },
    },
    // Fans are rows too.
    fanGrid: { base: { gridTemplateColumns: "var(--tile-columns)" } },
    // A box in the pane, outlined: no ring, no lit face.
    climateTile: {
      base: {
        ...square,
        bg: "transparent",
        color: "var(--jp-pane-fg)",
        borderStyle: "solid",
        borderWidth: EDGE,
        borderColor: "var(--jp-pane-fg)",
        boxShadow: "none",
        // The mode's glyph, its wisps and a fan's wind, in line art.
        "--chakra-colors-orange-solid": "var(--jp-pane-fg)",
        "--chakra-colors-blue-solid": "var(--jp-pane-fg)",
        "--chakra-colors-teal-solid": "var(--jp-pane-fg)",
        "--chakra-colors-fg-subtle": "var(--jp-pane-fg)",
        "&::before": { display: "none" },
        "&::after": { display: "none" },
        [HELD]: { bg: "var(--jp-tile-held)" },
        [OFF]: {
          "--chakra-colors-fg-subtle": "var(--jp-off-line)",
          "& .chakra-badge": {
            ...CHIP_BASE,
            bg: "#5c5c5c",
            textTransform: "uppercase",
          },
          "& .chakra-stat__label": { bg: "#a6a6a6" },
          "& [data-readout]": { color: "#a6a6a6", borderColor: "#6a6a6a" },
        },
      },
      light: {
        borderColor: "#000000",
        [OFF]: {
          borderColor: "#999999",
          "& .chakra-stat__label": { bg: "#cccccc" },
          "& [data-readout]": {
            bg: "#555555",
            color: "#ffffff",
            borderColor: "#999999",
          },
        },
      },
      dark: { [OFF]: { borderColor: "#6a6a6a" } },
    },
    climateName: { base: { ...WHITE_LABEL, alignSelf: "flex-start" } },
    // A wide tile's reading over its status.
    climateReading: {
      base: {
        flexDirection: "column",
        alignItems: "flex-start",
        flexWrap: "nowrap",
        gap: "0.375rem",
        "& [data-readout]": { alignSelf: "center" },
      },
    },
    statusChip: {
      base: {
        ...CHIP_BASE,
        textTransform: "uppercase",
        "&[data-chip=heat]": { bg: RED },
        "&[data-chip=cool]": { bg: BLUE },
        "&[data-chip=hold]": BLACK_CHIP,
      },
    },
    readout: {
      base: {
        display: "inline-flex",
        alignItems: "baseline",
        justifyContent: "center",
        gap: "0.15em",
        bg: "#000000",
        color: "#ffffff",
        borderRadius: "full",
        borderStyle: "solid",
        borderWidth: EDGE,
        borderColor: "#ffffff",
        px: "0.5em",
        py: "0",
        fontFamily: "var(--display-font)",
        fontWeight: "700",
        fontStyle: "normal",
        lineHeight: "1.2",
        whiteSpace: "nowrap",
      },
      light: { borderColor: "#000000" },
    },
    readoutUnit: { base: { fontSize: "0.6em" } },
    // A dial in a square pane: white paper by day.
    dialPane: {
      base: {
        ...PANE,
        width: "100%",
        maxW: "22rem",
        // The footer stands under the pane (dialFooter).
        "&:has([data-dial-footer])": { mb: "4.5rem" },
      },
      light: PANE_DAY,
      dark: PANE_NIGHT,
    },
    dialFace: {
      base: {
        ...square,
        bg: "transparent",
        boxShadow: "none",
        overflow: "visible",
        "&::before, & > [data-dial-pulse]": { display: "none" },
      },
    },
    // Ticks: up to the value long and bright, past it short and dim; the
    // value a red triangle pointing in.
    dialTicks: {
      base: {
        "& [data-dial-tick]": {
          stroke: "var(--jp-tick-rest)",
          strokeWidth: "0.9",
          strokeLinecap: "butt",
          strokeDasharray: "0 1.4 2.6 10",
          opacity: 1,
        },
        "& [data-dial-tick=lit]": {
          stroke: "var(--jp-pane-fg)",
          strokeWidth: "1.4",
          strokeDasharray: "none",
        },
        "& [data-dial-marker]": { opacity: 0 },
        "& [data-dial-triangle]": {
          display: "inline",
          fill: "#d42a20",
          stroke: "var(--jp-pane-fg)",
          strokeWidth: "0.5",
        },
      },
    },
    dialFooter: {
      base: {
        ...square,
        bottom: "-4.5rem",
        bg: "var(--jp-well)",
        borderStyle: "solid",
        borderWidth: EDGE,
        borderColor: SUNK_EDGE,
        p: "0.375rem",
        mx: `calc(-1 * ${EDGE})`,
        "& > *": { width: "100%", gap: "0.375rem" },
        "& button": { flex: "1", height: "3rem" },
        "& button svg": { width: "1.875rem", height: "1.875rem", strokeWidth: "20" },
      },
    },
    dialReading: {
      base: {
        fontFamily: "var(--display-font)",
        fontWeight: "700",
        fontStyle: "italic",
        fontSize: "5rem",
        color: "var(--jp-pane-fg)",
        // The figure first, what it is doing under it.
        order: -1,
      },
    },
    // A lamp, then what it is doing on a black label.
    dialStatus: {
      base: {
        color: "#ffffff",
        gap: "0.5rem",
        "& > :not([data-dial-status-text])": { display: "none" },
        "&::before": {
          ...LAMP,
          position: "static",
          flexShrink: 0,
        },
        "&[data-led=run]::before": {
          backgroundImage: LAMP_RED,
          boxShadow: LAMP_SHADE,
        },
        "&:is([data-led=idle], [data-led=on])::before": {
          backgroundImage: LAMP_GREEN,
          boxShadow: LAMP_SHADE,
        },
      },
    },
    dialStatusText: {
      base: {
        ...LABEL,
        bg: "#000000",
        outline: "1px solid #8a8a8a",
        px: "0.375rem",
        fontSize: "1rem",
        lineHeight: "1.4",
        textTransform: "lowercase",
      },
    },
    dialLine: { base: { ...LABEL, fontSize: "0.875rem", color: "var(--jp-pane-fg)" } },
    // The mode's tabs stand on the dial's pane.
    modeControl: {
      base: {
        order: -1,
        width: "100%",
        maxW: "22rem",
        mb: "-1.5rem",
        "& [data-part=item]": {
          flex: "1 1 0",
          justifyContent: "center",
        },
      },
    },
    // A caption, the slider, and its stops' names under them.
    fanSpeed: {
      base: {
        flexWrap: "wrap",
        maxW: "22rem",
        gap: "0.25rem",
        px: "1.5rem",
        "&::before": {
          ...CAPTION,
          whiteSpace: "nowrap",
          content: '"Fan speed" / ""',
          marginInlineStart: "-1.5rem",
          marginInlineEnd: "100%",
        },
        "& > svg, & > p": { display: "none" },
        "& > [data-scope=slider]": { flex: "1 0 100%" },
      },
    },
    fanStops: {
      base: {
        display: "block",
        position: "relative",
        flex: "1 0 100%",
        height: "1.25rem",
        "& > span": {
          ...ENGRAVED,
          position: "absolute",
          top: "0",
          left: "calc(0.625rem + var(--stop) * (100% - 1.25rem))",
          transform: "translateX(-50%)",
          fontSize: "0.6875rem",
          whiteSpace: "nowrap",
          color: "#000000",
        },
        "& > span::after": { content: "attr(data-label)" },
      },
    },
    favoriteButton: {
      base: {
        "&[aria-pressed=true]": {
          ...SAGE_HELD,
          color: LEMON,
          "& svg": { filter: "drop-shadow(0 0 1px #000000) drop-shadow(0 0 1px #000000)" },
        },
      },
    },
    cameraLight: {
      base: {
        color: "var(--jp-sage-fg)",
        "&[aria-pressed=true]": {
          ...SAGE_HELD,
          color: LEMON,
          "& svg": { filter: "drop-shadow(0 0 1px #000000) drop-shadow(0 0 1px #000000)" },
        },
      },
    },
    caption: { base: CAPTION },
    // A colour to pick: a square chip, bevelled.
    swatch: {
      base: {
        ...square,
        borderStyle: "solid",
        borderWidth: EDGE,
        borderColor: SAGE_EDGE,
      },
    },
    // A lone glyph that shows a light: in a black box, as a display.
    // (No colour of its own: the glyph keeps the light's.)
    lamp: {
      base: {
        ...square,
        bg: "#000000",
        p: "1rem",
        borderStyle: "solid",
        borderWidth: EDGE,
        borderColor: sunk("#d2d2d2", "#424242"),
        "--chakra-colors-fg-muted": "#8a8a8a",
      },
    },
    // A well that lies on a sheet's grey (not in a pane already) is a pane.
    sheetWell: {
      base: {
        "&:is(.chakra-dialog__body *, .chakra-drawer__body *):not(.chakra-card__body *)": {
          ...PANE,
          boxShadow: "none",
        },
      },
      light: {
        "&:is(.chakra-dialog__body *, .chakra-drawer__body *):not(.chakra-card__body *)":
          PANE_DAY,
      },
      dark: {
        "&:is(.chakra-dialog__body *, .chakra-drawer__body *):not(.chakra-card__body *)":
          PANE_NIGHT,
      },
    },
    rangeTrack: {
      base: {
        ...square,
        bg: "#000000",
        outline: "0.125rem solid #ffffff",
        height: "0.625rem",
        "& [data-stock-range-marker]": {
          ...square,
          width: "0.5rem",
          height: "1.125rem",
          bg: "#d42a20",
          borderWidth: "1px",
          borderColor: "#ffffff",
        },
      },
      light: { bg: "#ffffff", outlineColor: "#000000" },
    },
    ratingSegment: { base: square },
    // The chat's messages in a pane, where not in a card's already.
    chatLog: {
      base: {
        "&:not(.chakra-card__body *)": { ...PANE, p: "0.5rem" },
      },
      light: { "&:not(.chakra-card__body *)": PANE_DAY },
      dark: { "&:not(.chakra-card__body *)": PANE_NIGHT },
    },
    typingDots: { base: { "--chakra-colors-fg-muted": "var(--jp-pane-fg)" } },
    // Dark enough for the overlay's white words (not the page's own tint).
    voiceBackdrop: { base: { bg: "rgba(0,0,0,0.8)" } },
    // The voice overlay has no face: its words white over the scrim.
    voiceWords: {
      base: {
        ...LABEL,
        color: "#ffffff",
        textShadow: "1px 1px 0 #000000",
        "--chakra-colors-fg": "#ffffff",
        "--chakra-colors-fg-muted": "#e4e4e4",
        "--chakra-colors-fg-subtle": "#cccccc",
        "& *": { fontWeight: "700" },
      },
    },
    // --- Home's first card: a title block ----------------------------------
    // A lemon frame round black boxes, the same by night and by day.
    titleBlock: {
      base: {
        "--jp-pane": "#000000",
        "--jp-pane-fg": "#ffffff",
        ...PANE_NIGHT,
        display: "grid",
        containerType: "inline-size",
        width: "100%",
        bg: LEMON,
        color: "#ffffff",
        p: TB_GAP,
        gap: TB_GAP,
        "& [data-moon-name], & [data-moon-detail]": { color: "#ffffff" },
        "& [data-tb=offline]": { gridColumn: "1 / -1", m: "0" },
        // The next hours, a black cell each.
        "& [data-forecast=hourly]": {
          bg: "transparent",
          borderWidth: "0",
          boxShadow: "none",
          "& .chakra-card__body": { p: "0" },
          "& .chakra-card__body > div": { gap: TB_GAP },
          "& [data-hour]": { bg: "#000000", py: "0.25rem", gap: "0.125rem" },
          "& [data-hour] p": { ...LABEL, color: "#ffffff" },
        },
      },
    },
    // The wall's: OUTSIDE over the temperature and the conditions, the clock
    // with the date and the moon's words under it, MOON over its drawing.
    titleClock: {
      base: {
        gridTemplateColumns:
          "minmax(max-content, 17%) minmax(0, 1fr) minmax(0, 1fr) minmax(max-content, 17%)",
        [`${HAS_TEMP}::before`]: {
          ...tbCaption("OUTSIDE"),
          gridColumn: "1",
          gridRow: "1",
          alignContent: "center",
        },
        [`${HAS_MOON}::after`]: {
          ...tbCaption("MOON"),
          gridColumn: "4",
          gridRow: "1",
          alignContent: "center",
        },
        "& [data-tb=top], & [data-tb=figures], & [data-tb=weather], & [data-moon-line]":
          { display: "contents" },
        // The rows' spacers: the grid does their work.
        "& [data-tb=top] > :not([data-tb]), & [data-tb=figures] > :not([data-tb])":
          { display: "none" },
        "& [data-tb=clock]": {
          ...TB_BOX,
          gridColumn: "2 / 4",
          gridRow: "1 / 3",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "var(--display-font)",
          fontSize: "11.5cqi",
          // am / pm, in capitals.
          "& > span": {
            color: "#ffffff",
            fontWeight: "700",
            textTransform: "uppercase",
          },
        },
        "&:not(:has([data-tb=temp])) [data-tb=clock]": { gridColumn: "1 / -1" },
        "& [data-tb=temp]": {
          ...TB_CENTRE,
          flexDirection: "row",
          fontStyle: "normal",
          fontSize: "7.5cqi",
          gridColumn: "1",
          gridRow: "2",
          boxShadow: BRIDGE_DOWN,
          // The temperature and its word together, at the box's middle.
          alignItems: "flex-end",
        },
        "& [data-tb=conditions]": {
          ...TB_CENTRE,
          justifyContent: "flex-start",
          pt: "0.25rem",
          gridColumn: "1",
          gridRow: "3 / 5",
          fontSize: "1.125rem",
        },
        "& [data-tb=date]": {
          ...TB_BOX,
          gridColumn: "2",
          gridRow: "3",
          textAlign: "end",
          boxShadow: BRIDGE_ACROSS,
          whiteSpace: "normal",
          alignContent: "center",
          fontSize: "1.25rem",
          py: "0.125rem",
        },
        "& [data-tb=range]": {
          ...TB_BOX,
          gridColumn: "3",
          gridRow: "3",
          textAlign: "start",
          alignContent: "center",
          fontSize: "1.25rem",
        },
        "& [data-moon-lit]": {
          ...TB_MOON,
          gridColumn: "4",
          gridRow: "2 / 5",
          fontSize: "7cqi",
        },
        "& [data-moon-name]": {
          ...TB_BOX,
          gridColumn: "2",
          gridRow: "4",
          textAlign: "end",
          boxShadow: BRIDGE_ACROSS,
          alignContent: "center",
        },
        "& [data-moon-detail]": {
          ...TB_BOX,
          gridColumn: "3",
          gridRow: "4",
          textAlign: "start",
          alignContent: "center",
          "&::before": { content: '"· " / ""' },
        },
        // The song playing: a box across the block, under the moon's band.
        "& [data-tb=moon-row]": { display: "contents" },
        "& [data-tb=song]": { ...TB_SONG, gridColumn: "1 / -1", py: "0.25rem" },
        "& [data-tb=song] [data-now-playing]": TB_SONG_TAG,
      },
    },
    // A phone's: the conditions big in the middle, the hours under it all.
    titleCompact: {
      base: {
        gridTemplateColumns:
          // (The moon's detail is the longer half of its band.)
          "minmax(max-content, 25%) minmax(0, 0.8fr) minmax(0, 1.2fr) minmax(max-content, 25%)",
        [`${HAS_TEMP}::before`]: {
          ...tbCaption("OUTSIDE"),
          gridColumn: "1",
          gridRow: "1",
        },
        [`${HAS_MOON}::after`]: {
          ...tbCaption("MOON"),
          gridColumn: "4",
          gridRow: "1",
        },
        "& [data-tb=top], & [data-moon-line]": { display: "contents" },
        // The conditions are said in words.
        "& [data-weather-icon]": { display: "none" },
        "& [data-tb=temp]": {
          ...TB_CENTRE,
          flexDirection: "row",
          fontStyle: "normal",
          fontSize: "11cqi",
          gridColumn: "1",
          gridRow: "2 / 4",
        },
        "& [data-tb=weather]": {
          ...TB_CENTRE,
          gridColumn: "2 / 4",
          gridRow: "1 / 3",
          maxW: "none",
          boxShadow: BRIDGE_DOWN,
          "& p": { color: "#ffffff", maxW: "100%" },
          "& p:first-child": { fontSize: "8cqi", lineHeight: "1.15", fontWeight: "700" },
        },
        "& [data-tb=range]": {
          ...TB_BOX,
          gridColumn: "2 / 4",
          gridRow: "3",
          color: "#ffffff",
          alignContent: "center",
        },
        "& [data-moon-lit]": {
          ...TB_MOON,
          gridColumn: "4",
          gridRow: "2 / 4",
          fontSize: "10cqi",
        },
        "& [data-moon-name]": {
          ...TB_BOX,
          gridColumn: "1 / 3",
          gridRow: "4",
          textAlign: "end",
          boxShadow: BRIDGE_ACROSS,
          py: "0.25rem",
          fontSize: "0.8125rem",
          alignContent: "center",
        },
        "& [data-moon-detail]": {
          ...TB_BOX,
          gridColumn: "3 / 5",
          gridRow: "4",
          textAlign: "start",
          py: "0.25rem",
          fontSize: "0.8125rem",
          alignContent: "center",
          whiteSpace: "normal",
          "&::before": { content: '"· " / ""' },
        },
        // The song playing, under the moon's band and over the hours.
        "& [data-tb=moon-row]": { display: "contents" },
        "& [data-tb=song]": { ...TB_SONG, gridColumn: "1 / -1", py: "0.25rem" },
        "& [data-tb=song] [data-now-playing]": TB_SONG_TAG,
        "& [data-tb=hours]": { gridColumn: "1 / -1" },
        // All five, however narrow (HourlyForecast drops the later ones).
        "& [data-hour]:nth-child(n)": { display: "flex" },
        // The hour over its temperature.
        "& [data-hour] > :not(:first-child, :last-child)": { display: "none" },
      },
    },
    // A desktop's keeps its own arrangement, in the frame and its boxes.
    titleForecast: {
      base: {
        display: "flex",
        flexDirection: "column",
        gap: "0.25rem",
        p: "0.25rem",
        "& > [data-fit-row]:first-child": { gap: "0.25rem" },
        "& [data-tb=top]": {
          display: "grid",
          gridTemplateColumns: "auto auto minmax(0, 1fr)",
          gap: "0",
          rowGap: "0.25rem",
          "& > :not([data-tb], [data-hero-icon], [data-hero-words])": {
            display: "none",
          },
        },
        "& [data-tb=top]:has([data-tb=temp])::before": {
          ...tbCaption("OUTSIDE"),
          fontSize: "0.75rem",
          py: "0",
          gridColumn: "1 / 3",
          gridRow: "1",
        },
        "& [data-hero-icon]": {
          ...TB_CENTRE,
          gridColumn: "1",
          gridRow: "2",
        },
        "& [data-tb=temp]": {
          ...TB_CENTRE,
          flexDirection: "row",
          fontStyle: "normal",
          gridColumn: "2",
          gridRow: "2",
          px: "0.75rem",
        },
        "& [data-hero-words]": {
          ...TB_CENTRE,
          gridColumn: "3",
          gridRow: "1 / 3",
          ms: "0.25rem",
          "& p": { color: "#ffffff", maxW: "100%" },
        },
        "& [data-moon-line]": {
          ...TB_BOX,
          justifyContent: "center",
          flexGrow: "1",
        },
        // The song playing: its own box beside the moon's, or under it.
        "& [data-tb=moon-row]": { gap: "0.25rem", alignItems: "stretch" },
        "& [data-tb=song]": TB_SONG,
        "& [data-tb=song] [data-now-playing]": TB_SONG_TAG,
        "& [data-tb=offline]": { m: "0" },
        "& [data-forecast=hourly] .chakra-card__body > div": { gap: "0.25rem" },
        "& [data-forecast=hourly] [data-hour]": { gap: "0", py: "0.125rem" },
        "& [data-tb=hours]": {
          gap: "0.25rem",
          mt: "0",
          "& [data-card-title]": {
            ...TB_BOX,
            width: "auto",
            fontStyle: "normal",
            "& h2": {
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              fontSize: "0.875rem",
            },
          },
        },
      },
    },
    // --- The power flow: white line art, lemon bands, red arrows ----------
    flow: {
      base: {
        "&[data-flow=sm]": { "--flow-node": "2.875rem", "--flow-icon": "2.75rem" },
        "&[data-flow=md]": { "--flow-node": "5rem", "--flow-icon": "4.5rem" },
        // Room over the drawings for the panels' light.
        pt: "0.25rem",
      },
    },
    // No disc and no ring: the drawing alone.
    flowNode: {
      base: {
        // The house is a solid glyph: its outline, in line art.
        "&[data-flow-part=home] [data-flow-icon] > svg": {
          fill: "none",
          stroke: "var(--jp-pane-fg)",
          strokeWidth: "1.6",
          strokeLinejoin: "round",
        },
        boxSize: "var(--flow-node)",
        ...square,
        bg: "transparent",
        borderWidth: "0",
        "& [data-flow-ring]": { display: "none" },
      },
    },
    flowIcon: {
      base: {
        "& > svg": {
          width: "var(--flow-icon)",
          height: "var(--flow-icon)",
          color: "var(--jp-pane-fg)",
        },
        "& [data-flow-glow]": { color: "var(--jp-pane-fg)" },
        "& [data-flow-spark]": { bg: "var(--jp-pane-fg)" },
        "& [data-flow-ray]": { ...square, bg: LEMON },
      },
      // Lemon can't be seen on paper.
      light: { "& [data-flow-ray]": { bg: "#8a7000" } },
    },
    flowWire: {
      base: {
        "&[data-flow-wire=right]": { "--jp-arrow": arrowPicture("right") },
        "&[data-flow-wire=left]": { "--jp-arrow": arrowPicture("left") },
      },
    },
    // A band where the waves are, its edge said by day on the white.
    flowWave: {
      base: {
        bg: "transparent",
        maskImage: "none",
        "&::before": {
          content: '""',
          position: "absolute",
          insetInline: "0",
          top: "calc(50% - 0.375rem)",
          height: "0.75rem",
          bg: LEMON,
        },
      },
      light: { "&::before": { borderBlock: "1px solid #000000" } },
    },
    // The trace's own slide carries the arrows: its pace is theirs.
    flowTrace: {
      base: {
        backgroundImage: "var(--jp-arrow)",
        backgroundSize: "2.5rem 100%",
      },
    },
    flowValue: { base: { justifySelf: "center", color: "#ffffff" } },
    flowLabel: {
      base: { ...WHITE_LABEL, justifySelf: "center", mt: "0.125rem" },
    },
    // The share as a readout with its words, the totals at the right, the
    // day's line under both.
    energyToday: {
      base: {
        display: "grid",
        gridTemplateColumns: "auto minmax(0, 1fr)",
        alignItems: "center",
        columnGap: "0.5rem",
        rowGap: "0.375rem",
        "& > :nth-child(2)": { display: "contents" },
        "& [data-energy-share]": {
          flexDirection: "row",
          alignItems: "center",
          gap: "0.375rem",
          "& > p:first-child": { ...PILL, fontSize: "1.5rem" },
          "& > p:last-child": {
            ...LABEL,
            fontWeight: "400",
            color: "var(--jp-pane-fg)",
            whiteSpace: "normal",
            maxW: "7rem",
          },
        },
        "& [data-energy-totals]": {
          flexDirection: "column",
          alignItems: "flex-end",
          justifySelf: "end",
          fontStyle: "italic",
          "& p, & span": { color: "var(--jp-pane-fg)" },
          // Keyed to their lines: the solar's white, the house's grey.
          "& svg": { color: "var(--jp-pane-fg)" },
          "& > :last-child svg": { color: "#808080" },
        },
        "& [data-energy-totals] ~ *": { gridColumn: "1 / -1" },
      },
    },
    // A white line over a fine grid.
    sparkline: {
      base: {
        border: "1px solid #777777",
        backgroundImage:
          "linear-gradient(to right, var(--jp-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--jp-grid) 1px, transparent 1px)",
        backgroundSize: "6.25% 100%, 100% 25%",
        "& path[data-spark=wash]": { display: "none" },
        "& path[data-spark=solar]": { stroke: "var(--jp-pane-fg)" },
        "& path[data-spark=home]": { stroke: "#808080" },
        "& > div": { borderColor: "var(--jp-pane)", bg: "var(--jp-pane-fg)" },
        "& > div:nth-last-of-type(2)": { bg: "#808080" },
      },
      light: { "--jp-grid": "#d4d4d4" },
      dark: { "--jp-grid": "#333333" },
    },
    // --- The calendar: lines of a list ------------------------------------
    eventList: { base: { gap: "0.1875rem" } },
    // (Said thrice: over a sheet's well, which a row is in an opened card.)
    eventRow: {
      base: {
        "&[data-calendar-event][data-calendar-event][data-calendar-event]": {
          bg: "transparent",
          borderWidth: "0",
          boxShadow: "none",
          "& > .chakra-card__body": {
            flexDirection: "row",
            justifyContent: "flex-start",
            alignItems: "center",
            gap: "0.5rem",
            p: "0.0625rem",
          },
          "& [data-event-time]": {
            ...GREEN_CHIP,
            order: -1,
            minW: "5rem",
            textAlign: "center",
            textTransform: "uppercase",
          },
          "& [data-event-name]": {
            ...LABEL,
            color: "#000000",
            "&::before": { content: '"- " / ""' },
          },
        },
      },
    },
    // --- The printer's job ------------------------------------------------
    printerJob: {
      base: {
        display: "grid",
        gridTemplateColumns: "auto minmax(0, 1fr) auto",
        alignItems: "center",
        gap: "0.5rem",
        "& [data-printer-top], & [data-printer-words]": { display: "contents" },
        "& [data-printer-name]": {
          ...LABEL,
          gridColumn: "1 / 3",
          gridRow: "1",
          justifySelf: "start",
          maxW: "100%",
          bg: "#000000",
          color: "#ffffff",
          border: "1px solid #8a8a8a",
          px: "0.375rem",
        },
        "& [data-printer-cover]": {
          ...square,
          gridColumn: "3",
          gridRow: "1 / span 3",
        },
        "& [data-printer-progress]": {
          gridColumn: "1",
          gridRow: "2",
        },
        "& [data-printer-bar]": { gridColumn: "2", gridRow: "2" },
        "& [data-printer-detail]": {
          ...LABEL,
          fontWeight: "400",
          gridColumn: "1 / 3",
          gridRow: "3",
          color: "var(--jp-pane-fg)",
        },
      },
    },
    // --- An Alert: a raised panel holding a white row ----------------------
    alert: {
      base: {
        ...square,
        bg: "var(--jp-panel)",
        color: "#000000",
        borderStyle: "solid",
        borderWidth: EDGE,
        borderColor: PANEL_EDGE,
        boxShadow: BEVEL,
        p: "0.375rem",
        alignItems: "stretch",
      },
    },
    alertContent: {
      base: {
        ...PAPER,
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        alignContent: "center",
        columnGap: "0.5rem",
        rowGap: "0.25rem",
        px: "0.5rem",
        py: "0.375rem",
        "& > p": { flexBasis: "100%", color: "#000000" },
      },
    },
    alertTitle: {
      base: {
        ...CHIP_BASE,
        textTransform: "uppercase",
        bg: "colorPalette.solid",
        color: "colorPalette.contrast",
      },
    },
    alertDescription: {
      base: {
        ...LABEL,
        color: "#000000",
        "&::before": { content: '"- " / ""' },
      },
    },
    alertIndicator: { base: { display: "none" } },
  },
  vars: {
    light: {
      "--jp-edge-light": "#e2e2e2",
      "--jp-edge-dark": "#5a5a5a",
      "--jp-edge-lit": "#f4f4f4",
      "--jp-edge-shade": "#7c7c7c",
      "--jp-pane": "#fcfcfc",
      "--jp-pane-fg": "#000000",
      "--jp-pane-light": "#eeeeee",
      "--jp-pane-dark": "#333333",
      "--jp-panel": "#b5b5b5",
      "--jp-well": "#8a8a8a",
      "--jp-sage": "#a6b2a6",
      "--jp-sage-held": "#869086",
      "--jp-sage-held-fg": "#0c140c",
      "--jp-sage-light": "#e2e9dc",
      "--jp-sage-dark": "#565d52",
      "--jp-sage-ring": "#4a5046",
      "--jp-sage-lip": "#e8eee2",
      "--jp-sage-fg": "#1b241b",
      ...TILE_VARS,
      "--jp-tile-held": "#e4e4e4",
      "--jp-off-line": "#888888",
      "--jp-tick-rest": "#8a8a8a",
      "--jp-tab": "#777777",
      "--jp-tab-fg": "#000000",
      "--jp-tab-lip": "#c0c0c0",
      "--jp-tab-on": "#929292",
    },
    dark: {
      "--jp-edge-light": "#d4d4d4",
      "--jp-edge-dark": "#464646",
      "--jp-edge-lit": "#e4e4e4",
      "--jp-edge-shade": "#6c6c6c",
      "--jp-pane": "#000000",
      "--jp-pane-fg": "#ffffff",
      "--jp-pane-light": "#c4c4c4",
      "--jp-pane-dark": "#2e2e2e",
      "--jp-panel": "#9a9a9a",
      "--jp-well": "#6e6e6e",
      "--jp-sage": "#9ca89c",
      "--jp-sage-held": "#7c8676",
      "--jp-sage-held-fg": "#0c140c",
      "--jp-sage-light": "#d6dfd2",
      "--jp-sage-dark": "#4f564b",
      "--jp-sage-ring": "#2f342d",
      "--jp-sage-lip": "#e2e9dc",
      "--jp-sage-fg": "#1b241b",
      ...TILE_VARS,
      "--jp-tile-held": "#222222",
      "--jp-off-line": "#777777",
      "--jp-tick-rest": "#707070",
      "--jp-tab": "#7c7c7c",
      "--jp-tab-fg": "#0c0c0c",
      "--jp-tab-lip": "#b6b6b6",
      "--jp-tab-on": "#8a8a8a",
    },
  },
  tokens: {
    "bg.subtle": by("#adadad", "#929292"),
    // A well: a step under the card.
    "bg.muted": by("#a6a6a6", "#8a8a8a"),
    "bg.emphasized": by("#c8c8c8", "#b4b4b4"),
    // A tile: a sheet of paper by day, a raised lighter grey by night.
    "bg.panel": by("#fcfcfc", "#b4b4b4"),
    "bg.surface": by("#b5b5b5", "#9a9a9a"),
    "bg.float": by("#b5b5b5", "#9a9a9a"),
    // A menu's paper, and its rows' words (the navs' are drawn by
    // `navEntry`): white on black for the page on screen.
    "bg.menu": both("#fcfcfc"),
    "nav.idle": both("#000000"),
    "nav.selected": both("#ffffff"),
    "nav.chosen": both("#000000"),
    fg: both("#000000"),
    "fg.muted": by("#2a2a2a", "#222222"),
    "fg.subtle": by("#333333", "#2e2e2e"),
    "fg.inverted": both("#ffffff"),
    "fg.error": both("#5c0000"),
    "fg.warning": both("#4a2800"),
    "fg.success": both("#063d18"),
    "fg.info": both("#06285a"),
    border: by("#5a5a5a", "#4c4c4c"),
    "border.muted": by("#767676", "#666666"),
    "border.subtle": by("#868686", "#767676"),
    "border.emphasized": by("#444444", "#333333"),
    "border.surface": both("#464646"),
    // The sage buttons: the grey palette is what a button wears.
    "gray.fg": both("#000000"),
    "gray.subtle": by("#a6b2a6", "#9ca89c"),
    "gray.muted": by("#96a296", "#8c988c"),
    "gray.emphasized": by("#869086", "#7c8676"),
    "gray.border": both("#4f564b"),
    "gray.focusRing": both("#222222"),
    ...statusTokens,
    ...chipTokens,
    ...faceTokens,
  },
  menuShadow: MENU_FRAME,
  // A grey bevelled panel holding a black pane over a lemon bar.
  swatch: {
    bgColor: "#9a9a9a",
    borderWidth: "0.0625rem",
    borderColor: "#d4d4d4 #464646 #464646 #d4d4d4",
    bgImage: "linear-gradient(#000000,#000000), linear-gradient(#f0fc60,#f0fc60)",
    bgSize: "70% 45%, 70% 20%",
    backgroundPosition: "50% 22%, 50% 85%",
    bgRepeat: "no-repeat",
  },
  fonts: {
    body: "Arimo, Helvetica, Arial, sans-serif",
    display: "Arimo, Helvetica, Arial, sans-serif",
  },
};

