// The SKYNET palette's skin: a red machine-vision display — one red at
// different strengths over a near-black glass (a pale pink one by day), scan
// lines and a vignette over the whole screen, monospace words and pixel-font
// numbers, square corners.

import { keyframes } from "@emotion/react";
import type { SystemStyleObject } from "@chakra-ui/react";
import { PHONE_MEDIA } from "../homeLayout";
import { PAGE_GUTTER } from "../navMetrics";
import type { Skin, SkinPart, SkinValue } from "./types";

const by = (light: string, dark: string): SkinValue => ({ light, dark });

/** The HUD's red, by day and by night, and the words on a fill of it. */
const HOT = by("#b00d06", "#ff3b30");
const INK = by("#fff3f1", "#0a0000");
/** The red at a strength, over whatever is under it. */
const hot = (light: string, dark: string) => by(`#b00d06${light}`, `#ff3b30${dark}`);

const PALE = by("#2a0402", "#ffd6d0");
const LINE = by("#d9594f", "#b3170f");
/** An outline button's face: a touch of the red. */
const TINT = by(
  "color-mix(in srgb, #b00d06 7%, transparent)",
  "color-mix(in srgb, #ff3b30 7%, transparent)",
);

// One hue: every palette the app draws a status with is the HUD's red, told
// apart by fill and strength alone. Pictures and team colours are data.
const PALETTES = [
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "blue",
  "cyan",
  "purple",
  "pink",
  "brand",
];

// What a badge and a solid button take from their palette. Red is the only
// hue, so fill against outline is the difference: what needs attention is
// filled, what is fine (and a gray one) an outline.
const ATTENTION = ["red", "orange", "yellow"];
const oneHueChips = Object.fromEntries(
  [...PALETTES, "gray"].flatMap((palette) => {
    const loud = ATTENTION.includes(palette);
    const solid = palette !== "gray";
    return [
      [`${palette}.chip`, loud ? HOT : by("transparent", "transparent")],
      [`${palette}.chipInk`, loud ? INK : HOT],
      // A button's face (lib/skins' `buttonColor`): a status colour's is the
      // inverse, filled, so a destructive one stands apart from the others.
      [`${palette}.face`, solid ? HOT : TINT],
      [`${palette}.faceInk`, solid ? INK : HOT],
      // A status dot: attention pale, fine red, nothing to say a hairline.
      [`${palette}.lamp`, loud ? PALE : solid ? HOT : LINE],
    ];
  }),
);

const oneHue = Object.fromEntries(
  PALETTES.flatMap((palette) => [
    [`${palette}.solid`, HOT],
    [`${palette}.contrast`, INK],
    [`${palette}.fg`, HOT],
    [`${palette}.subtle`, hot("1a", "1f")],
    [`${palette}.muted`, hot("2e", "3d")],
    [`${palette}.emphasized`, hot("52", "66")],
    [`${palette}.focusRing`, HOT],
    [`${palette}.border`, HOT],
  ]),
);

/** The hairline round a card and between things: the red at about 22%. */
const HAIRLINE = hot("38", "38");

const RETICLE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#ff3b30" stroke-width="1.5"><circle cx="12" cy="12" r="6"/><path d="M12 2v7M12 15v7M2 12h7M15 12h7"/></svg>';

// --- The chassis: brackets, rules and the pale block -------------------------

// Columns of hex groups, a group a line (`\A` is CSS's line break), for
// decoration alone: made once from a generator with a fixed seed (14), and no
// listing of anything.
const HEX = [
  "36B2\\A 7E6E\\A 8ACF\\A 82F5\\A 9500\\A 252F\\A E644\\A 9B21\\A EEE8\\A CB18\\A C9A1\\A 3C9E\\A 86EB\\A 724F",
  "A19D\\A B750\\A 8553\\A B8A9\\A 4CA5\\A 5275\\A 8CF8\\A 5474\\A 056E\\A 23CE\\A 3EFD\\A AC93\\A 0E3A\\A 2A9A",
  "8C50\\A 68A9\\A C385\\A CEAE\\A E096\\A 3054\\A 391A\\A BA7F\\A 5CC5\\A 3078\\A F927\\A 633E\\A 8AAA\\A E7BB",
  "6FB6\\A F82F\\A 9009\\A 825D\\A 3471\\A 3E0B\\A 2DD7\\A 8EA8\\A 8FB3\\A 3C8F\\A 0E55\\A 52CC\\A D2E0\\A 3A4D",
  "2F9B\\A D9B2\\A F5FB\\A 5634\\A C5FC\\A E90B\\A 9E7A\\A F841\\A EB6E\\A DFC4\\A D5DB\\A 3090\\A 8344\\A F2F4",
];

/** A faint column of them, in a pseudo-element, said to nobody. */
const hexColumn = (i: number): SystemStyleObject => ({
  content: `"${HEX[i]}" / ""`,
  position: "absolute",
  whiteSpace: "pre",
  overflow: "hidden",
  pointerEvents: "none",
  color: V("faint"),
  fontFamily: "'Share Tech Mono', ui-monospace, monospace",
  fontSize: "0.625rem",
  lineHeight: "1.4",
  letterSpacing: "0.04em",
  textShadow: "none",
});

/** A drawing of black lines as a mask, so what wears it says the colour. */
const drawing = (box: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${box} ${box}' fill='none' stroke='#000'>${body}</svg>`,
  )}")`;

/** A thin circle with four short ticks through it, filling the box. */
const reticle = (width: number) =>
  drawing(
    48,
    `<circle cx='24' cy='24' r='20' stroke-width='${width}'/><path stroke-width='${width}' d='M24 0v8M24 40v8M0 24h8M40 24h8'/>`,
  );

const masked = (image: string): SystemStyleObject => ({
  maskImage: image,
  maskSize: "100% 100%",
  maskRepeat: "no-repeat",
});

/** A reticle drawn behind or round a box's own contents, in `colour`. */
const ring = (colour: string, width = 1.5): SystemStyleObject => ({
  content: '""',
  position: "absolute",
  inset: "0",
  pointerEvents: "none",
  backgroundColor: colour,
  ...masked(reticle(width)),
});

const square = { borderRadius: "0" } as const;
const NO_FROST = { backdropFilter: "none", WebkitBackdropFilter: "none" };

const V = (name: string) => `var(--hud-${name})`;

/** One layer of a background: image, position, size, repeat. */
type Layer = [image: string, position: string, size: string, repeat?: string];

/** A background of several layers, as longhands (a `bg` beside them would undo them). */
const layers = (list: Layer[]) => ({
  backgroundImage: list.map((l) => l[0]).join(","),
  backgroundPosition: list.map((l) => l[1]).join(","),
  backgroundSize: list.map((l) => l[2]).join(","),
  backgroundRepeat: list.map((l) => l[3] ?? "no-repeat").join(","),
});

const fill = (colour: string) => `linear-gradient(${colour},${colour})`;

/** Corner brackets: an arm each way at each corner. */
const bracketLayers = (colour: string, arm = "0.8rem", t = "0.125rem"): Layer[] =>
  ["0 0", "100% 0", "0 100%", "100% 100%"].flatMap((at): Layer[] => [
    [fill(colour), at, `${arm} ${t}`],
    [fill(colour), at, `${t} ${arm}`],
  ]);
const brackets = (colour: string, arm?: string, t?: string) => ({
  ...layers(bracketLayers(colour, arm, t)),
  backgroundOrigin: "border-box",
});

/**
 * A ruler: a line with short ticks and every fifth one longer, along the top
 * of a box — or down its right side.
 */
const ruler = (side: "top" | "right"): Layer[] => {
  const to = side === "top" ? "right" : "bottom";
  const tick = (every: string) =>
    `repeating-linear-gradient(to ${to},${V("hot")} 0 1px,transparent 1px ${every})`;
  const at = (depth: string) => (side === "top" ? `100% ${depth}` : `${depth} 100%`);
  const where = side === "top" ? "0 0" : "100% 0";
  const line = side === "top" ? "0 0" : "100% 0";
  return [
    [tick("0.45rem"), where, at("0.25rem")],
    [tick("2.25rem"), where, at("0.5rem")],
    [fill(V("line")), line, at("1px")],
  ];
};

/** A marker's blink: the one thing this skin animates. */
const blink = keyframes`50% { opacity: 0.2; }`;

/** The selection: the pale block, its words the glass's. */
const SEL: SystemStyleObject = {
  backgroundColor: V("pale"),
  color: V("ink"),
  borderColor: V("pale"),
  textShadow: "none",
};

// Held, said three times over: Chakra's hover (a mouse rests on what it
// presses) is otherwise as specific and written later.
const PRESSED = "&[data-pressing][data-pressing][data-pressing]";

const CAPS = {
  textTransform: "uppercase",
  letterSpacing: "0.06em",
  fontWeight: "400",
} as const;

const TINT_CSS = "color-mix(in srgb, var(--hud-hot) 7%, transparent)";

/** An outline button: a hairline of the red round a touch of it. */
const OUTLINE: SystemStyleObject = {
  ...square,
  ...CAPS,
  borderStyle: "solid",
  borderWidth: "1px",
  borderColor: V("hot"),
  backgroundColor: TINT_CSS,
  color: V("hot"),
  boxShadow: "none",
  textShadow: "none",
};

/**
 * A square bracketed button (the header's, a close button): brackets at its
 * very edge and a hairline box a little inside them.
 */
const BRACKETED: SystemStyleObject = {
  ...square,
  ...brackets(V("hot"), "0.5rem"),
  borderStyle: "solid",
  borderWidth: "0.1875rem",
  borderColor: "transparent",
  boxShadow: `inset 0 0 0 1px ${V("hot")}`,
  backgroundColor: TINT_CSS,
  color: V("hot"),
};
const BRACKETED_HELD: SystemStyleObject = {
  backgroundColor: V("pale"),
  color: V("ink"),
  boxShadow: "none",
};

/** A panel: the face, the brackets over a hairline. */
const PANEL: SystemStyleObject = {
  ...square,
  borderStyle: "solid",
  borderWidth: "1px",
  borderColor: "border",
  boxShadow: "none",
  ...brackets(V("hot")),
};

/** Brackets laid over a box whose background is not ours to draw (a menu's). */
const OVERLAID: SystemStyleObject = {
  "&::after": {
    content: '""',
    position: "absolute",
    inset: "0",
    pointerEvents: "none",
    ...brackets(V("hot"), "0.625rem"),
  },
};

/** The rule that runs out to the right from a title. */
const RULE: SystemStyleObject = {
  content: '""',
  flex: "1 1 0",
  minWidth: "1rem",
  height: "1px",
  backgroundImage: `linear-gradient(90deg, ${V("line")}, transparent)`,
};

/** A card's title, or a sheet's: the name, then the rule. */
const TITLE: SystemStyleObject = {
  display: "flex",
  alignItems: "center",
  gap: "0.6em",
  flex: "999 1 auto",
  minWidth: "0",
  color: V("hot"),
  ...CAPS,
  letterSpacing: "0.1em",
  "& h2": {
    fontWeight: "400",
    letterSpacing: "inherit",
    minWidth: "0",
  },
  // A card's section icon isn't drawn.
  "&[data-section-title] > :not(h2)": { display: "none" },
  "&::after": RULE,
  // A phone's title row has little to give: the rule goes first.
  [PHONE_MEDIA]: {
    gap: "0.35em",
    letterSpacing: "0.04em",
    "&::after": { ...RULE, minWidth: "0" },
  },
};

/** A modal that is a panel: not the voice overlay's clear one, nor a camera's. */
const PANEL_ONLY = "&:not([data-voice-overlay], [data-camera-dialog])";
/** And a part inside such a modal. */
const IN_PANEL = "&:not([data-voice-overlay] *, [data-camera-dialog] *)";

/** A tab, a segment: joined cells, each outlined. */
const CELL: SystemStyleObject = {
  ...square,
  ...CAPS,
  justifyContent: "center",
  borderStyle: "solid",
  borderWidth: "1px",
  borderColor: V("hot"),
  backgroundColor: "transparent",
  color: V("hot"),
  boxShadow: "none",
  textDecoration: "none",
  "&::before": { display: "none" },
  "&:not(:first-of-type)": { marginInlineStart: "-1px" },
  "&[data-pressing]": { backgroundColor: TINT_CSS },
};

/** A switch's two cells. */
const SWITCH_CELL: SystemStyleObject = {
  display: "block",
  border: `1px solid ${V("hot")}`,
  color: V("hot"),
  px: "0.375rem",
  minWidth: "2.5rem",
  textAlign: "center",
  fontSize: "0.8125rem",
  lineHeight: "1.5rem",
};

/** A field: a bracketed box on the panel face; focused, the brackets red. */
const FIELD: SystemStyleObject = {
  ...square,
  borderStyle: "solid",
  borderWidth: "1px",
  borderColor: "border",
  backgroundColor: "bg.panel",
  color: V("hot"),
  caretColor: V("hot"),
  boxShadow: "none",
  ...brackets(V("line"), "0.625rem"),
  "&::placeholder": { color: V("muted"), textTransform: "uppercase" },
  _focusVisible: {
    outline: "none",
    outlineWidth: "0",
    boxShadow: "none",
    borderColor: V("pale"),
    ...brackets(V("hot"), "0.625rem"),
  },
  _disabled: {
    opacity: 1,
    color: V("muted"),
    borderStyle: "dashed",
    cursor: "disabled",
  },
  _invalid: { borderColor: V("hot") },
  "& > option, & > optgroup": { bg: "bg.panel", color: V("hot") },
};

/** An unlit cell of a meter: its outline, one twentieth of the track wide. */
const cellSvg = (colour: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 20' preserveAspectRatio='none'><rect width='16' height='20' fill='none' stroke='${colour}' stroke-width='2' vector-effect='non-scaling-stroke'/></svg>`,
  )}")`;

/** The app's icon in red line: a house. */
const HOUSE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#000' stroke-width='1.8' stroke-linejoin='miter'><path d='M3 11.5 12 4l9 7.5M5.5 10v10h13V10M10 20v-6h4v6'/></svg>",
)}")`;

/** The header at any of these levels of giving way (lib/headerFit). */
const fitted = (...levels: string[]) =>
  `&:is(${levels.map((l) => `[data-header-fit="${l}"]`).join(", ")})`;

/** A nav's selected entry: the pale block, brackets just outside it. */
const NAV_SELECTED: SystemStyleObject = {
  backgroundColor: V("pale"),
  color: V("ink"),
  "&::before": {
    content: '""',
    display: "block",
    position: "absolute",
    inset: "-0.25rem",
    pointerEvents: "none",
    ...brackets(V("pale"), "0.625rem"),
  },
};

// --- The tiles, the figures and what is inside the sheets -------------------

/** A hairline round a quiet thing, inside its brackets. */
const hairline = (colour: string) =>
  `inset 0 0 0 1px color-mix(in srgb, ${colour} 30%, transparent)`;

/** Quiet brackets and their hairline: a thing that is off, or only read. */
const QUIET: SystemStyleObject = {
  ...brackets(V("line"), "0.625rem"),
  boxShadow: hairline(V("line")),
};

/** What reads a colour of its own on a lit fill, all of it the fill's words. */
const inked = (colour: string) =>
  Object.fromEntries(
    [
      "fg",
      "fg-muted",
      "fg-subtle",
      "fg-success",
      "gray-fg",
      "orange-solid",
      "blue-solid",
      "teal-solid",
    ].map((name) => [`--chakra-colors-${name}`, colour]),
  );

/** A tile that is on: the gradient, its words the glass's, a glow round it. */
const LIT_TILE: SystemStyleObject = {
  backgroundColor: V("hot"),
  backgroundImage: V("lit"),
  color: V("lit-ink"),
  boxShadow: V("lit-glow"),
  ...inked(V("lit-ink")),
};

/** A tile held: the pale block. */
const HELD_TILE: SystemStyleObject = {
  backgroundColor: V("pale"),
  backgroundImage: "none",
  color: V("ink"),
  boxShadow: "none",
  ...inked(V("ink")),
};

const HELD = "&[data-pressing][data-pressing]";
const LIT_ROW = "&:is([data-led=on], [data-led=run], [data-led=done])";

/** The round box a tile's glyph stands in: a reticle round it while lit. */
const GLYPH: SystemStyleObject = {
  position: "relative",
  boxSize: "2.5rem",
  color: "var(--tile-icon)",
  "& > *:not(style)": { width: "1.25rem", height: "1.25rem" },
  "&::before": ring("var(--tile-ring)", 1.75),
  [PHONE_MEDIA]: {
    boxSize: "2rem",
    "& > *:not(style)": { width: "1rem", height: "1rem" },
  },
};

const TILE_WORDS: SystemStyleObject = {
  ...CAPS,
  letterSpacing: "0.02em",
  lineHeight: "1.25",
  color: "inherit",
};

/** The big figures: the pixel font, pale and glowing by night. */
const FIGURE: SystemStyleObject = {
  fontFamily: "var(--display-font)",
  fontWeight: "400",
  fontStyle: "normal",
  letterSpacing: "0",
  color: V("pale"),
  textShadow: V("glow"),
};

/** A status as a tag: an outline, or inverse for a unit at work. */
const TAG: SystemStyleObject = {
  display: "inline-block",
  border: "1px solid currentColor",
  px: "0.375rem",
  lineHeight: "1.5",
  whiteSpace: "nowrap",
};

/** A thermostat's tile by what it is doing. */
const CLIMATE_OFF = "&[data-led=off]";
const CLIMATE_RUN = "&[data-led=run]";

/** A label under a figure, or over a slider: small, quiet capitals. */
const CAPTION: SystemStyleObject = {
  ...CAPS,
  color: V("muted"),
  fontSize: "0.8125rem",
};

/** An element's own column of hex, one each side of a box. */
const hexPair = (first: number, left: string, right: string) => ({
  "&::before": { ...hexColumn(first), left, top: "18%", bottom: "18%" },
  "&::after": { ...hexColumn(first + 1), right, top: "18%", bottom: "18%" },
});

// --- Home's cards ------------------------------------------------------------

/** The hours as a strip of small bracketed cells: the time over the figure. */
const HOURS: SystemStyleObject = {
  "& [data-forecast=hourly]": {
    bg: "transparent",
    borderWidth: "0",
    boxShadow: "none",
    backgroundImage: "none",
    "& .chakra-card__body": { p: "0" },
    "& .chakra-card__body > div": { gap: "0.3125rem" },
    // All of them, however narrow (HourlyForecast drops the later ones).
    "& [data-hour]:nth-child(n)": { display: "flex" },
    "& [data-hour]": {
      ...brackets(V("hot"), "0.375rem", "0.0625rem"),
      boxShadow: hairline(V("line")),
      gap: "0",
      py: "0.25rem",
    },
    // The time and the temperature alone.
    "& [data-hour] > :not(:first-child, :last-child)": { display: "none" },
    "& [data-hour] > p:first-child": { ...CAPTION, fontSize: "0.75rem" },
    "& [data-hour] > p:last-child": { ...FIGURE, fontSize: "1.75rem", lineHeight: "1" },
  },
};

/** The moon's line: its drawing red, its words quiet. */
const MOON_WORDS: SystemStyleObject = {
  "& [data-moon-line]": {
    ...CAPS,
    color: V("hot"),
    fontSize: "0.875rem",
    flexWrap: "wrap",
    rowGap: "0",
    [PHONE_MEDIA]: { fontSize: "0.6875rem", letterSpacing: "0" },
  },
  "& [data-moon-name], & [data-moon-detail]": {
    color: V("muted"),
    whiteSpace: "normal",
  },
  "& [data-moon-detail]::before": { content: '"\u00b7 " / ""' },
};

/** The first card's block, whichever it is. */
const BLOCK: SystemStyleObject = {
  position: "relative",
  isolation: "isolate",
  containerType: "inline-size",
  width: "100%",
  color: V("hot"),
  ...MOON_WORDS,
  "& [data-tb=offline]": { gridColumn: "1 / -1" },
};

/** One faint column of hex down the right edge of a weather card. */
const EDGE_HEX: SystemStyleObject = {
  paddingRight: "2.5rem",
  "&::after": { ...hexColumn(2), right: "0", top: "0.5rem", bottom: "0.5rem" },
};

/** An arrowhead just short of the node a wire runs to. */
const ARROW_HEAD: SystemStyleObject = {
  content: '""',
  position: "absolute",
  top: "calc(50% - 0.375rem)",
  width: "0.625rem",
  height: "0.75rem",
  backgroundColor: V("hot"),
};

/** Dashes along a wire: the pattern fits the trace's slide a whole number of times. */
const DASHES = `linear-gradient(90deg, ${V("hot")} 0 60%, transparent 60%)`;
const DASHED: SystemStyleObject = {
  backgroundImage: DASHES,
  backgroundSize: "0.625rem 0.125rem",
  backgroundPosition: "0 50%",
  backgroundRepeat: "repeat-x",
};

/** An unlit and a lit twentieth of the day's meter. */
const METER = (colour: string): SystemStyleObject => ({
  backgroundImage: `repeating-linear-gradient(to right, ${V("hot")} 0 4cqw, transparent 4cqw 5cqw), ${cellSvg(colour)}`,
  backgroundSize: "calc(var(--meter, 0) * 1cqw) 100%, 5% 100%",
  backgroundRepeat: "no-repeat, repeat-x",
});

// The scan lines' width and pitch, set by components/SkinOverlay to whole
// device pixels (lib/scanLines).
const SCAN_LINE = "var(--scan-line, 0.07rem)";
const SCAN_PITCH = "var(--scan-pitch, 0.18rem)";

// Everything in capitals, one weight (the fonts have only the one), and the
// cards' index numbers counted from the top of the page.
const HUD_TEXT = {
  textTransform: "uppercase",
  letterSpacing: "0.04em",
  fontSynthesisWeight: "none",
  counterReset: "hud-card",
};

export const skynet: Skin = {
  parts: {
    page: {
      light: {
        bgImage: "radial-gradient(ellipse at 50% 38%,#fff7f6 0%,#fbe6e3 60%,#f2d2ce 100%)",
      },
      dark: {
        bgImage: "radial-gradient(ellipse at 50% 38%,#210404 0%,#0d0101 55%,#040000 100%)",
      },
    },
    card: { base: PANEL },
    cardHeader: {
      base: {
        gap: "0.75rem",
        alignItems: "center !important",
        minHeight: "1.75rem",
        "& button": { textTransform: "inherit" },
      },
    },
    // A heading inside a card's contents (the calendar's days) is a small
    // caption, one inside a sheet's title nothing of its own. The index number
    // is a card's title row's alone, counted down the page (vars'
    // `counterReset`).
    cardTitle: {
      base: {
        "&:not(.chakra-dialog__title *, .chakra-drawer__title *)": TITLE,
        "&:is(.chakra-card__header *, .chakra-card__header)::before": {
          content: 'counter(hud-card, decimal-leading-zero) / ""',
          counterIncrement: "hud-card",
          color: V("muted"),
          fontWeight: "400",
          flexShrink: 0,
        },
        "&:is(.chakra-card__body *, [data-board-pane] *)": {
          color: V("muted"),
          fontSize: "0.875rem",
          "& h2": { fontSize: "inherit" },
        },
      },
    },
    // The panel is the face: a card's contents sit on it, no pane of theirs.
    cardBody: { base: {} },
    button: {
      base: {
        ...OUTLINE,
        _hover: { backgroundColor: TINT_CSS },
        _expanded: { backgroundColor: TINT_CSS },
        [PRESSED]: SEL,
        "&[data-pressing]::after": { opacity: 0 },
        _disabled: {
          opacity: 1,
          borderStyle: "dashed",
          borderColor: V("line"),
          backgroundColor: "transparent",
          color: V("muted"),
          cursor: "disabled",
        },
      },
    },
    // A ghost or plain button keeps no face.
    buttonBare: {
      base: {
        backgroundColor: "transparent",
        borderColor: "transparent",
        color: "colorPalette.fg",
        _hover: { backgroundColor: "transparent" },
        _expanded: { backgroundColor: "transparent" },
        _disabled: {
          borderStyle: "solid",
          borderColor: "transparent",
          color: "colorPalette.fg",
          opacity: 0.5,
        },
        // A side panel's close button (Chakra's CloseButton, a ghost) is a
        // bracketed one all the same.
        "&.chakra-drawer__closeTrigger, &.chakra-dialog__closeTrigger": {
          ...BRACKETED,
          [PRESSED]: BRACKETED_HELD,
        },
      },
    },
    buttonColor: {
      base: {
        backgroundColor: "colorPalette.face",
        color: "colorPalette.faceInk",
        _hover: { backgroundColor: "colorPalette.face" },
        _expanded: { backgroundColor: "colorPalette.face" },
      },
    },
    chip: {
      base: {
        ...square,
        ...CAPS,
        boxShadow: "none",
        backgroundColor: "colorPalette.chip",
        color: "colorPalette.chipInk",
        borderStyle: "solid",
        borderWidth: "1px",
        borderColor: V("hot"),
      },
    },
    chipOutline: {
      base: {
        backgroundColor: "transparent",
        color: V("hot"),
        boxShadow: "none",
        borderColor: V("hot"),
      },
    },
    tabList: {
      base: {
        "&:not([data-nav] *)": {
          ...square,
          backgroundColor: "transparent",
          boxShadow: "none",
          borderWidth: "0",
          p: "0",
          gap: "0",
          "&::before": { display: "none" },
        },
      },
    },
    tab: {
      base: {
        "&:not([data-nav] *)": {
          ...CELL,
          _selected: { ...SEL, zIndex: 1 },
        },
      },
    },
    segmentRoot: {
      base: {
        ...square,
        "--segment-radius": "0px",
        backgroundColor: "transparent",
        boxShadow: "none",
        borderWidth: "0",
        p: "0",
        gap: "0",
      },
    },
    segmentItem: {
      base: {
        ...CELL,
        // Capitals are wide: five stops must fit a phone's card.
        [PHONE_MEDIA]: { px: "0.375rem", letterSpacing: "0", fontSize: "0.75rem" },
        "&[data-state=checked]": { ...SEL, zIndex: 1 },
      },
    },
    segmentIndicator: { base: { display: "none" } },
    // Settings' Theme row: swatches over names, not cells. The chosen swatch
    // bracketed, its name the pale block.
    themeSegments: {
      base: {
        alignItems: "stretch",
        "& [data-part=item]": {
          borderWidth: "0",
          margin: "0",
          backgroundColor: "transparent",
          color: V("hot"),
        },
        "& [data-part=item][data-state=checked]": {
          backgroundColor: "transparent",
          color: V("hot"),
        },
        "& [data-palette-label]": { letterSpacing: "0" },
        "& [data-palette-swatch]": { my: "0.375rem", position: "relative" },
        "& [data-part=item][data-state=checked] [data-palette-swatch]::before": {
          content: '""',
          position: "absolute",
          inset: "-0.375rem",
          ...brackets(V("pale"), "0.375rem"),
        },
        "& [data-part=item][data-state=checked] [data-palette-name]": {
          bg: V("pale"),
          color: V("ink"),
          px: "0.125rem",
        },
      },
    },
    // Two cells, ON | OFF, the side that is on the pale block.
    switchControl: {
      base: {
        ...square,
        width: "auto",
        height: "auto",
        backgroundColor: "transparent",
        borderWidth: "0",
        boxShadow: "none",
        p: "0",
        gap: "0",
        _checked: { backgroundColor: "transparent" },
        "&::before": { ...SWITCH_CELL, content: '"ON" / ""' },
        "&::after": {
          ...SWITCH_CELL,
          content: '"OFF" / ""',
          marginInlineStart: "-1px",
        },
        "&[data-state=checked]::before": SEL,
        "&[data-state=unchecked]::after": SEL,
      },
    },
    switchThumb: { base: { display: "none" } },
    // Fine ticks, the thumb a small pale bracketed block.
    sliderTrack: {
      base: {
        ...square,
        height: "0.75rem",
        backgroundColor: "transparent",
        borderWidth: "0",
        boxShadow: "none",
        backgroundImage: `repeating-linear-gradient(to right, ${V("line")} 0 1px, transparent 1px 0.4rem)`,
      },
    },
    sliderRange: {
      base: {
        ...square,
        backgroundColor: "transparent",
        backgroundImage: `repeating-linear-gradient(to right, ${V("hot")} 0 1px, transparent 1px 0.4rem)`,
      },
    },
    sliderThumb: {
      base: {
        ...square,
        width: "0.875rem",
        height: "1.125rem",
        backgroundColor: V("pale"),
        borderWidth: "0",
        boxShadow: "none",
        "&::before": {
          content: '""',
          position: "absolute",
          inset: "-0.3125rem",
          pointerEvents: "none",
          ...brackets(V("pale"), "0.375rem"),
        },
      },
    },
    sliderMarker: { base: { ...CAPS, color: V("muted"), fontSize: "0.75rem" } },
    sliderMarkerTick: {
      base: { ...square, width: "2px", height: "1.125rem", backgroundColor: V("hot") },
    },
    // A meter of twenty cells: the lit ones red, the rest outlines. The range
    // counts its cells in the track's width (`cqw`), so they line up.
    progressTrack: {
      base: {
        ...square,
        containerType: "inline-size",
        width: "100%",
        minWidth: "0",
        backgroundColor: "transparent",
        borderWidth: "0",
        boxShadow: "none",
        backgroundSize: "5% 100%",
        backgroundRepeat: "repeat-x",
        backgroundPosition: "0 0",
        overflow: "visible",
      },
      light: { backgroundImage: cellSvg("#d9594f") },
      dark: { backgroundImage: cellSvg("#8a1a14") },
    },
    progressRange: {
      base: {
        ...square,
        "--track-color": V("hot"),
        "&:not([data-state=indeterminate])": {
          backgroundColor: "transparent",
          backgroundImage: `repeating-linear-gradient(to right, ${V("hot")} 0 4cqw, transparent 4cqw 5cqw)`,
          filter: "none",
        },
      },
      dark: {
        "&:not([data-state=indeterminate])": {
          boxShadow: "0 0 0.5rem rgba(255, 59, 48, 0.35)",
        },
      },
    },
    // An outline row for good news, the filled one for a failure.
    toast: {
      base: {
        ...PANEL,
        backgroundColor: "bg.panel",
        color: V("hot"),
        alignItems: "center",
        py: "0.75rem",
        pe: "3rem",
        "&[data-type]": {
          backgroundColor: "bg.panel",
          color: V("hot"),
          borderColor: "border",
        },
        "&[data-type=success]::before, &[data-type=error]::before": {
          ...CAPS,
          flexShrink: 0,
          lineHeight: "1.4",
          px: "0.375rem",
          border: "1px solid currentColor",
          whiteSpace: "nowrap",
        },
        "&[data-type=success]::before": { content: '"\u2713 DONE" / ""' },
        "&[data-type=error]": {
          backgroundColor: V("hot"),
          color: V("ink"),
          borderColor: V("pale"),
          backgroundImage: "none",
        },
        "&[data-type=error]::before": {
          content: '"\u25b2 FAILED" / ""',
          border: "0",
          px: "0",
        },
        // The word says it: no icon beside it (an svg of the root's own;
        // the toaster gives it no class).
        "&[data-type=success] > svg, &[data-type=error] > svg": { display: "none" },
      },
    },
    toastText: { base: { color: "inherit", opacity: 1, fontWeight: "400" } },
    toastIndicator: { base: { color: "currentColor !important" } },
    toastClose: {
      base: {
        ...square,
        color: "inherit",
        backgroundColor: "transparent",
        borderWidth: "0",
        boxShadow: "none",
        [PRESSED]: SEL,
      },
    },
    tooltip: {
      base: {
        ...PANEL,
        ...CAPS,
        "--tooltip-bg": "var(--chakra-colors-bg-float)",
        color: V("hot"),
      },
    },
    // Its colour and shade are tokens (the menus give them as style props,
    // which outrank a recipe): the brackets lie over it.
    menu: {
      base: {
        ...square,
        color: V("hot"),
        position: "relative",
        ...OVERLAID,
      },
    },
    menuRow: {
      base: {
        ...square,
        ...CAPS,
        color: V("hot"),
        fontWeight: "400 !important",
        // Important: the menu gives its rows their colours as style props,
        // which outrank a recipe.
        _highlighted: { bg: `${V("pale")} !important`, color: `${V("ink")} !important` },
        _selected: { bg: V("pale"), color: V("ink") },
        "&[data-pressing]": { bg: `${V("pale")} !important`, color: `${V("ink")} !important` },
      },
    },
    menuFacts: {
      base: {
        "& .chakra-data-list__itemLabel": { color: V("muted") },
        "& [data-menu-title] p": { color: V("hot"), ...CAPS },
        "& [data-menu-title] svg": { color: V("hot") },
      },
    },
    menuRule: {
      base: {
        display: "block",
        height: "1px",
        my: "0.5rem",
        bg: V("line"),
      },
    },
    // A status dot: a small square.
    statusLamp: { base: { ...square, backgroundColor: "colorPalette.lamp" } },
    // A question is an outline box.
    chatQuestion: {
      base: {
        ...square,
        bg: TINT_CSS,
        color: V("hot"),
        border: `1px solid ${V("hot")}`,
      },
    },
    // --- Forms ------------------------------------------------------------
    field: { base: FIELD },
    // What a select says is the app's own words, unlike what is typed.
    selectField: { base: { ...FIELD, ...CAPS } },
    selectArrow: { base: { color: V("hot"), _disabled: { opacity: 0.55 } } },
    fieldLabel: { base: { ...CAPS, color: V("muted") } },
    fieldHelp: { base: { color: V("muted") } },
    fieldError: { base: { ...CAPS, color: V("hot") } },
    dataLabel: { base: { ...CAPS, color: V("muted") } },
    // A long value (an agent's name) breaks rather than leaving its card.
    dataValue: { base: { color: V("hot"), minW: "0", overflowWrap: "anywhere" } },
    emptyIcon: { base: { color: V("hot") } },
    emptyTitle: { base: { ...CAPS, color: V("hot") } },
    emptyText: { base: { color: V("muted") } },
    // (Important: SkeletonCircle and `rounded` are style props.)
    skeleton: { base: { borderRadius: "0 !important", backgroundColor: V("faint"), backgroundImage: "none" } },
    spinner: { base: { ...square, color: V("hot") } },
    separator: { base: { borderColor: V("line") } },
    link: {
      base: {
        ...square,
        color: V("hot"),
        textDecoration: "underline",
        textUnderlineOffset: "3px",
      },
    },
    ringTrack: { base: { stroke: V("faint") } },
    // (Important: the timer asks for round ends as a style prop.)
    ringRange: { base: { stroke: V("hot"), strokeLinecap: "butt !important" } },
    actionBar: { base: { ...PANEL, backgroundColor: "bg.float", color: V("hot") } },
    actionBarRule: { base: { width: "1px", bg: V("line") } },
    // Square, as everything here (a reticle stays round, being no box).
    squared: { base: square },
    // --- Sheets -----------------------------------------------------------
    sheet: {
      base: {
        [PANEL_ONLY]: {
          ...PANEL,
          backgroundColor: "bg.float",
          color: V("hot"),
          // The ruler along the top edge, the brackets under it.
          ...layers([...ruler("top"), ...bracketLayers(V("hot"))]),
          backgroundOrigin: "border-box",
        },
      },
    },
    sheetHeader: { base: { [IN_PANEL]: { alignItems: "center" } } },
    sheetTitle: {
      base: {
        [IN_PANEL]: { ...TITLE, flex: "1 1 auto" },
      },
    },
    sheetBody: { base: {} },
    backdrop: {
      base: {
        "&:not([data-voice-backdrop])": { bg: "rgba(0,0,0,0.6)", ...NO_FROST },
      },
    },
    closeButton: {
      base: {
        [IN_PANEL]: {
          "&[data-scope][data-scope][data-scope]": BRACKETED,
          [PRESSED]: BRACKETED_HELD,
        },
      },
    },
    voiceWords: { base: { ...CAPS, "--chakra-colors-fg": "var(--hud-hot)" } },
    // --- The tiles: the whole row the button ------------------------------
    // Off, quiet brackets; on (or a scene running), the lit fill.
    rowTile: {
      base: {
        ...square,
        borderWidth: "0",
        backgroundColor: "transparent",
        ...QUIET,
        color: V("muted"),
        textTransform: "uppercase",
        "--chakra-colors-fg": V("muted"),
        "--chakra-colors-fg-muted": V("muted"),
        "--tile-icon": V("off"),
        "--tile-ring": "transparent",
        "&::before, &::after": { display: "none" },
        [LIT_ROW]: {
          ...LIT_TILE,
          "--tile-icon": V("lit-ink"),
          "--tile-ring": V("lit-ink"),
        },
        [HELD]: { ...HELD_TILE, "--tile-icon": V("ink"), "--tile-ring": "transparent" },
        [`${HELD}${LIT_ROW.slice(1)}`]: { "--tile-ring": V("ink") },
      },
    } as SkinPart,
    tileTag: {
      base: { gap: "0.75rem", [PHONE_MEDIA]: { gap: "0.375rem", px: "0.375rem" } },
    },
    tileIcon: { base: GLYPH },
    tileText: { base: { gap: "0" } },
    tileName: { base: TILE_WORDS },
    tileStatus: { base: { ...TILE_WORDS, fontSize: "0.8125rem" } },
    // How bright, and what a swipe is setting: a lighter band.
    tileFill: {
      base: {},
      light: { backgroundColor: "rgba(255, 255, 255, 0.12)" },
      dark: { backgroundColor: "rgba(255, 214, 208, 0.16)" },
    },
    // A fan's tag holds a Stat: the fan in its reticle, the name over
    // "On · 50%".
    fanRow: {
      base: {
        "& [data-tile-tag]": { display: "flex", justifyContent: "center" },
        "& .chakra-stat__root": {
          display: "grid",
          gridTemplateColumns: "auto auto auto minmax(0, 1fr)",
          alignItems: "center",
          alignContent: "center",
          gap: "0",
        },
        "& [data-tile-group]": { display: "contents" },
        "& [data-tile-glyph]": {
          ...GLYPH,
          gridColumn: "1",
          gridRow: "1 / span 2",
          alignItems: "center",
          justifyContent: "center",
          marginInlineEnd: "0.75rem",
          "--chakra-colors-teal-solid": "var(--tile-icon)",
          "--chakra-colors-fg-subtle": "var(--tile-icon)",
          color: "var(--tile-icon)",
          [PHONE_MEDIA]: {
            boxSize: "2rem",
            marginInlineEnd: "0.375rem",
            "& > *:not(style)": { width: "1rem", height: "1rem" },
          },
        },
        "& .chakra-stat__label": {
          ...TILE_WORDS,
          gridColumn: "2 / -1",
          gridRow: "1",
          fontSize: "0.875rem",
        },
        "& [data-tile-help], & .chakra-badge": {
          ...TILE_WORDS,
          gridColumn: "2",
          gridRow: "2",
          fontSize: "0.8125rem",
          bg: "transparent",
          borderWidth: "0",
          p: "0",
          m: "0",
        },
        "& [data-tile-help]::after": {
          content: '"\\00b7" / ""',
          marginInline: "0.375rem",
        },
        "& .chakra-stat__valueText": {
          ...TILE_WORDS,
          gridColumn: "3",
          gridRow: "2",
          fontFamily: "inherit",
          fontSize: "0.8125rem",
          lineHeight: "1.25",
        },
        "&:not([data-led=on]) .chakra-stat__valueText": { display: "none" },
      },
    },
    // --- A thermostat's tile ----------------------------------------------
    // Working, lit; holding, bright brackets; off, quiet ones.
    climateTile: {
      base: {
        ...square,
        borderWidth: "0",
        backgroundColor: "transparent",
        ...brackets(V("hot"), "0.625rem"),
        boxShadow: hairline(V("hot")),
        color: V("hot"),
        textTransform: "uppercase",
        "--chakra-colors-fg": V("hot"),
        "--chakra-colors-fg-muted": V("hot"),
        "--chip-bg": V("hot"),
        "--chip-ink": V("ink"),
        "&::before, &::after": { display: "none" },
        "& [data-readout]": { color: V("hot"), lineHeight: "1" },
        "&[data-size=md] [data-readout]": { fontSize: "3.5rem" },
        "&[data-size=lg] [data-readout]": { fontSize: "5.5rem" },
        "&[data-size=xl] [data-readout]": { fontSize: "6.5rem" },
        "&[data-size=square] [data-readout]": { fontSize: "4.25rem" },
        "& .chakra-badge": { color: "inherit", borderColor: "currentColor" },
        [CLIMATE_OFF]: {
          ...QUIET,
          color: V("muted"),
          "--chakra-colors-fg": V("muted"),
          "--chakra-colors-fg-muted": V("muted"),
          "--chakra-colors-fg-subtle": V("off"),
          "--chakra-colors-gray-fg": V("muted"),
          "& [data-readout]": { color: V("muted"), textShadow: "none" },
          "& .chakra-badge": { color: V("muted"), borderColor: V("line") },
        },
        [CLIMATE_RUN]: {
          ...LIT_TILE,
          "--chip-bg": V("lit-ink"),
          "--chip-ink": V("chip-lit"),
          "& [data-readout]": { color: V("lit-ink"), textShadow: "none" },
        },
        [HELD]: {
          ...HELD_TILE,
          "--chip-bg": V("ink"),
          "--chip-ink": V("pale"),
          "& [data-readout]": { color: V("ink"), textShadow: "none" },
          "& .chakra-badge": { color: V("ink"), borderColor: V("ink") },
        },
      },
    } as SkinPart,
    climateName: { base: { ...TILE_WORDS, fontWeight: "400" } },
    // A wide tile's figure in the middle, its status at the left under it.
    climateReading: {
      base: {
        flexDirection: "column",
        alignItems: "stretch",
        flexWrap: "nowrap",
        gap: "0.25rem",
        "& [data-readout]": { alignSelf: "center" },
        "& > :not([data-readout])": { alignSelf: "flex-start" },
      },
    },
    statusChip: {
      base: {
        ...TAG,
        textTransform: "uppercase",
        "&:not([data-chip=hold])": {
          backgroundColor: "var(--chip-bg)",
          color: "var(--chip-ink)",
          borderColor: "var(--chip-bg)",
        },
      },
    },
    readout: { base: FIGURE },
    // A dialog's big figure: a price, a share, a temperature.
    figure: { base: FIGURE },
    readoutUnit: { base: { fontSize: "0.6em" } },
    // --- The dial ----------------------------------------------------------
    // Ticks round the arc, a reticle at the set point, a thin circle with
    // four ticks round it all, faint hex at either side.
    dialPane: {
      base: {
        ...hexPair(3, "-2.75rem", "-2.75rem"),
        // The −/+ stand under the circle (dialFooter).
        "&:has([data-dial-footer])": { mb: "3.5rem" },
      },
    },
    dialFace: {
      base: {
        backgroundColor: "transparent",
        boxShadow: "none",
        overflow: "visible",
        // The four ticks, across the circle.
        ...layers(
          (["50% 0", "50% 100%", "0 50%", "100% 50%"] as const).map(
            (at, i): Layer => [fill(V("hot")), at, i < 2 ? "1px 1rem" : "1rem 1px"],
          ),
        ),
        "&::before": {
          inset: "0.5rem",
          border: `1px solid color-mix(in srgb, ${V("hot")} 55%, transparent)`,
          boxShadow: "none",
        },
        "& > [data-dial-pulse]": { display: "none" },
      },
    },
    dialTicks: {
      base: {
        "& [data-dial-tick]": {
          stroke: V("faint"),
          strokeWidth: "1.1",
          strokeLinecap: "butt",
          strokeDasharray: "0 0.9 2.3 10",
          opacity: 1,
        },
        "& [data-dial-tick=lit]": { stroke: V("hot"), strokeDasharray: "none" },
        "& [data-dial-marker]": { opacity: 0 },
        "& [data-dial-reticle]": {
          display: "inline",
          stroke: V("pale"),
          strokeWidth: "0.9",
        },
      },
    },
    dialFooter: {
      base: {
        bottom: "-3.5rem",
        "& > *": { width: "100%", gap: "0.75rem" },
        "& button": { ...BRACKETED, flex: "1", height: "3.25rem" },
        "& button svg": { width: "1.75rem", height: "1.75rem" },
        "& button[data-pressing][data-pressing][data-pressing]": BRACKETED_HELD,
        "& button:disabled": {
          ...QUIET,
          borderStyle: "solid",
          borderColor: "transparent",
          color: V("muted"),
        },
      },
    },
    dialReading: {
      base: { ...FIGURE, fontSize: "6.5rem", order: -1 },
    },
    dialStatus: {
      base: {
        ...CAPS,
        color: V("hot"),
        "& > :not([data-dial-status-text])": { display: "none" },
      },
    },
    dialStatusText: { base: { fontSize: "0.875rem" } },
    // Capitals are wide and the face is round: its lines stay inside it.
    dialLine: {
      base: {
        ...CAPTION,
        maxWidth: "10rem",
        textAlign: "center",
        [PHONE_MEDIA]: {
          maxWidth: "9rem",
          fontSize: "0.6875rem",
          letterSpacing: "0",
        },
      },
    },
    // The mode's cells, joined, over the dial; words alone.
    modeControl: {
      base: {
        order: -1,
        width: "100%",
        maxW: "22rem",
        "& [data-part=item]": { flex: "1 1 0", minW: "0", justifyContent: "center" },
        "& [data-part=item] svg": { display: "none" },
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
          content: '"Fan speed" / ""',
          whiteSpace: "nowrap",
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
          ...CAPS,
          position: "absolute",
          top: "0",
          left: "calc(0.4375rem + var(--stop) * (100% - 0.875rem))",
          transform: "translateX(-50%)",
          fontSize: "0.75rem",
          whiteSpace: "nowrap",
          color: V("hot"),
        },
        "& > span::after": { content: "attr(data-label)" },
      },
    },
    // --- Inside the other sheets ------------------------------------------
    favoriteButton: { base: { "&[aria-pressed=true]": SEL } },
    // A light's own colour is the swatches' alone: its button is the red.
    cameraLight: { base: { color: V("hot"), "&[aria-pressed=true]": SEL } },
    caption: { base: CAPTION },
    // A colour to pick: a square of it, the chosen one's outline pale.
    swatch: {
      base: {
        ...square,
        borderColor: V("line"),
        "&[aria-pressed=true]": { outlineColor: V("pale") },
      },
    },
    // A lone glyph that shows a light: in a reticle.
    lamp: {
      base: {
        color: V("hot"),
        position: "relative",
        p: "1.5rem",
        "&::after": ring(V("hot"), 1),
      },
    },
    // A well on a sheet: quiet brackets on the panel's face.
    sheetWell: {
      base: {
        "&:is(.chakra-dialog__body *, .chakra-drawer__body *)": {
          ...square,
          borderWidth: "0",
          backgroundColor: "bg.panel",
          ...QUIET,
        },
      },
    },
    // A range as a fine tick track, the price a reticle on it.
    rangeTrack: {
      base: {
        ...square,
        height: "0.75rem",
        backgroundColor: "transparent",
        backgroundImage: `repeating-linear-gradient(to right, ${V("line")} 0 1px, transparent 1px 0.4rem)`,
        "& [data-stock-range-marker]": {
          ...square,
          width: "1.5rem",
          height: "1.5rem",
          borderWidth: "0",
          backgroundColor: V("pale"),
          ...masked(reticle(3)),
        },
      },
    },
    // The ratings by strength and pattern: buys solid (strong the brighter),
    // hold an outline, sells hatched (strong the pale one, cross-hatched).
    ratingSegment: {
      base: {
        ...square,
        "&[data-rating=strongBuy]": { background: V("hot") },
        "&[data-rating=buy]": {
          background: `color-mix(in srgb, ${V("hot")} 55%, transparent)`,
        },
        "&[data-rating=hold]": {
          background: "transparent",
          boxShadow: `inset 0 0 0 1px ${V("hot")}`,
        },
        "&[data-rating=sell]": {
          background: `repeating-linear-gradient(-45deg, ${V("hot")} 0 2px, transparent 2px 4px)`,
        },
        "&[data-rating=strongSell]": {
          background: `repeating-linear-gradient(-45deg, ${V("pale")} 0 2px, transparent 2px 3px), repeating-linear-gradient(45deg, ${V("pale")} 0 2px, transparent 2px 3px)`,
        },
      },
    },
    // A cold day's end of the bar the fainter red.
    dayRange: {
      base: {
        ...square,
        backgroundImage: `linear-gradient(to right, color-mix(in srgb, ${V("hot")} 40%, transparent), ${V("hot")})`,
      },
    },
    // The house's line dashed, on the chart, in its key and at its dot.
    powerChart: {
      base: { "& path[data-series=home]": { strokeDasharray: "5 4" } },
    },
    powerKey: {
      base: {
        ...square,
        "&[data-series=home]": {
          background: `repeating-linear-gradient(to right, ${V("muted")} 0 0.25rem, transparent 0.25rem 0.375rem)`,
        },
      },
    },
    powerDot: {
      base: {
        ...square,
        "&[data-series=home]": {
          backgroundColor: "bg.panel",
          borderColor: V("muted"),
        },
      },
    },
    hudSquare: { base: square },
    clockFigure: { base: FIGURE },
    timerReading: { base: { ...FIGURE, fontSize: "5.5rem" } },
    // A reply lies on the face, in quiet brackets.
    chatLog: {
      base: {
        "& [data-chat-message=assistant] > div": {
          ...square,
          borderWidth: "0",
          backgroundColor: "transparent",
          ...QUIET,
          color: V("hot"),
        },
      },
    },
    typingDots: { base: { "--chakra-colors-fg-muted": V("hot") } },
    // --- Home's first card -------------------------------------------------
    titleBlock: { base: BLOCK },
    // The wall's: a huge clock over a reticle, a ruler and the date under
    // it, the moon along the foot; the weather at the right, hex at the edge.
    titleClock: {
      base: {
        display: "grid",
        gridTemplateColumns: "minmax(0, 1fr) minmax(max-content, 22%)",
        // The clock's two rows: the temperature above, the conditions under.
        gridTemplateRows: "1fr auto auto auto",
        columnGap: "0",
        paddingRight: "11%",
        "&::before": { ...hexColumn(0), right: "5.5%", top: "0", bottom: "0" },
        "&::after": { ...hexColumn(1), right: "0", top: "0", bottom: "0" },
        "& [data-tb=top], & [data-tb=figures], & [data-tb=weather]": { display: "contents" },
        // The rows' spacers: the grid does their work.
        "& [data-tb=top] > :not([data-tb]), & [data-tb=figures] > :not([data-tb])": {
          display: "none",
        },
        "& [data-tb=clock]": {
          ...FIGURE,
          gridColumn: "1",
          gridRow: "1 / span 2",
          position: "relative",
          isolation: "isolate",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "21cqi",
          lineHeight: "0.95",
          pb: "0.75rem",
          marginInlineEnd: "1rem",
          // The reticle behind it.
          "&::before": {
            ...ring(V("hot"), 0.4),
            inset: "auto",
            top: "calc(50% - 0.6em)",
            left: "calc(50% - 0.55em)",
            width: "1.1em",
            height: "1.1em",
            opacity: 0.35,
            zIndex: -1,
          },
          "&::after": {
            content: '""',
            position: "absolute",
            insetInline: "0",
            bottom: "0",
            height: "0.5rem",
            ...layers(ruler("top")),
          },
          // am / pm
          "& > span": {
            color: V("hot"),
            fontWeight: "400",
            textTransform: "uppercase",
            fontSize: "0.32em",
            alignSelf: "flex-end",
            mb: "0.75em",
          },
        },
        "&:not(:has([data-tb=temp])) [data-tb=clock]": { gridColumn: "1 / -1" },
        "& [data-tb=date]": {
          ...CAPS,
          gridColumn: "1",
          gridRow: "3",
          alignSelf: "center",
          fontSize: "max(1rem, 2.6cqi)",
          marginInlineEnd: "1rem",
          py: "0.25rem",
        },
        "& [data-moon-line]": {
          gridColumn: "1",
          gridRow: "4",
          m: "0",
          mt: "0.125rem",
          fontSize: "max(0.875rem, 1.9cqi)",
        },
        "& [data-tb=temp], & [data-tb=conditions], & [data-tb=range]": {
          gridColumn: "2",
          justifySelf: "stretch",
          alignSelf: "stretch",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          borderInlineStart: "1px solid",
          borderColor: "border",
          px: "0.5rem",
        },
        // (A block, not the flex box of its neighbours, which would drop
        // its degree sign to the figure's foot.)
        "& [data-tb=temp]": {
          ...FIGURE,
          display: "block",
          alignSelf: "end",
          gridRow: "1",
          fontSize: "10cqi",
          lineHeight: "1",
        },
        "& [data-tb=conditions]": {
          ...CAPS,
          gridRow: "2",
          color: V("hot"),
          fontSize: "max(1rem, 2.6cqi)",
        },
        "& [data-tb=range]": {
          ...CAPS,
          gridRow: "3 / span 2",
          color: V("muted"),
          fontSize: "max(0.875rem, 2.2cqi)",
        },
        "& [data-tb-sep]": { display: "none" },
      },
    },
    // A phone's: the figure at the left, the words beside it, the moon, the
    // hours; a column of hex at the edge.
    titleCompact: {
      base: {
        ...EDGE_HEX,
        "& [data-tb=top]": { gridTemplateColumns: "auto minmax(0, 1fr)" },
        // The conditions are said in words.
        "& [data-weather-icon]": { display: "none" },
        "& [data-tb=temp]": {
          ...FIGURE,
          gridColumn: "1",
          gridRow: "1 / span 2",
          fontSize: "6.5rem",
          lineHeight: "0.85",
        },
        "& [data-tb=weather]": {
          gridColumn: "2",
          gridRow: "1",
          alignSelf: "end",
          justifySelf: "start",
          alignItems: "flex-start",
          textAlign: "start",
          "& p": CAPS,
          "& p:first-of-type": { color: V("hot") },
          "& p:not(:first-of-type)": { color: V("muted") },
        },
        "& [data-tb=range]": {
          ...CAPS,
          gridColumn: "2",
          gridRow: "2",
          alignSelf: "start",
          color: V("muted"),
        },
        "& [data-tb=hours]": { mt: "0.5rem" },
        ...HOURS,
      },
    },
    // A desktop's keeps its own arrangement.
    titleForecast: {
      base: {
        ...EDGE_HEX,
        "& [data-hero-icon]": { display: "none" },
        "& [data-tb=temp]": { ...FIGURE, fontSize: "7rem", lineHeight: "0.85" },
        "& [data-hero-words] p": CAPS,
        "& [data-hero-words] p:first-of-type": { color: V("hot") },
        ...HOURS,
      },
    },
    // --- The power flow: reticles joined by marching dashes ---------------
    flow: {
      base: {
        "&[data-flow=sm]": {
          "--flow-node": "4.25rem",
          "--flow-icon": "2.25rem",
          "--flow-value": "2rem",
        },
        "&[data-flow=md]": {
          "--flow-node": "6rem",
          "--flow-icon": "3.25rem",
          "--flow-value": "2.75rem",
        },
        // Room for the reticles' ticks.
        py: "0.5rem",
        px: "0.375rem",
        rowGap: "0.625rem",
      },
    },
    flowNode: {
      base: {
        boxSize: "var(--flow-node)",
        backgroundColor: "transparent",
        borderWidth: "0",
        "& [data-flow-ring]": { display: "none" },
        "&::before": { ...ring(V("hot"), 1.25), inset: "-10%" },
        // The house is a solid glyph: its outline, in line art.
        "&[data-flow-part=home] [data-flow-icon] > svg": {
          fill: "none",
          stroke: "currentColor",
          strokeWidth: "1.5",
          strokeLinejoin: "miter",
        },
      },
    },
    flowIcon: {
      base: {
        color: V("hot"),
        "& > svg": {
          width: "var(--flow-icon)",
          height: "var(--flow-icon)",
          color: V("hot"),
        },
        "& [data-flow-glow]": { color: V("hot") },
        "& [data-flow-spark]": { backgroundColor: V("hot") },
        "& [data-flow-ray]": { ...square, backgroundColor: V("hot") },
      },
    },
    flowWire: {
      base: {
        position: "relative",
        "&[data-flow-wire=right]::after": {
          ...ARROW_HEAD,
          right: "calc(var(--flow-node) * 0.62)",
          clipPath: "polygon(0 0, 100% 50%, 0 100%)",
        },
        "&[data-flow-wire=left]::after": {
          ...ARROW_HEAD,
          left: "calc(var(--flow-node) * 0.62)",
          clipPath: "polygon(100% 0, 0 50%, 100% 100%)",
        },
      },
    },
    // Dashes in place of the waves; still ones under reduced motion, where
    // there is no trace.
    flowWave: {
      base: {
        backgroundColor: "transparent",
        maskImage: "none",
        "@media (prefers-reduced-motion: reduce)": {
          backgroundColor: "transparent",
          ...DASHED,
        },
      },
    },
    flowTrace: { base: DASHED },
    flowValue: {
      base: { justifySelf: "center", fontSize: "var(--flow-value)", lineHeight: "1" },
    },
    flowLabel: { base: { ...CAPTION, justifySelf: "center" } },
    // The share with its words, the totals at the right, a meter of twenty
    // cells and the day on a scope under both.
    energyToday: {
      base: {
        display: "grid",
        gridTemplateColumns: "auto minmax(0, 1fr)",
        alignItems: "center",
        columnGap: "0.75rem",
        rowGap: "0.5rem",
        containerType: "inline-size",
        "& > :nth-child(2)": { display: "contents" },
        "& [data-energy-share]": {
          gridRow: "1",
          flexDirection: "row",
          alignItems: "center",
          gap: "0.5rem",
          "& > p:first-of-type": { ...FIGURE, fontSize: "3rem" },
          "& > p:last-of-type": {
            ...CAPS,
            color: V("hot"),
            whiteSpace: "normal",
            maxW: "8rem",
          },
        },
        "& [data-energy-totals]": {
          gridRow: "1",
          flexDirection: "column",
          alignItems: "flex-end",
          justifySelf: "end",
          ...CAPS,
          "& p, & span": { color: V("muted"), fontWeight: "400" },
          "& svg": { color: V("hot") },
          "& > :last-child svg": { color: V("muted") },
        },
        "& [data-energy-totals] ~ *": { gridRow: "3", gridColumn: "1 / -1" },
        "&::after": { content: '""', gridRow: "2", gridColumn: "1 / -1", height: "1rem" },
      },
      light: { "&::after": METER("#d9594f") },
      dark: { "&::after": METER("#8a1a14") },
    },
    // An oscilloscope: a fine faint grid, the curve glowing.
    sparkline: {
      base: {
        border: `1px solid ${V("faint")}`,
        backgroundImage: `linear-gradient(to right, ${V("faint")} 1px, transparent 1px), linear-gradient(to bottom, ${V("faint")} 1px, transparent 1px)`,
        backgroundSize: "6.25% 100%, 100% 25%",
        "& path[data-spark=wash]": { display: "none" },
        "& path[data-spark=solar]": { stroke: V("hot") },
        "& path[data-spark=home]": { stroke: V("muted"), strokeDasharray: "3 3" },
        "& > div": { ...square, borderColor: "transparent", backgroundColor: V("pale") },
        "& > div:nth-last-of-type(2)": { backgroundColor: V("muted") },
      },
      dark: { "& path[data-spark=solar]": { filter: "drop-shadow(0 0 3px #ff3b30)" } },
    },
    // --- The calendar: a time in an outline tag, then the event -----------
    eventList: { base: { gap: "0.375rem" } },
    // (Said thrice: over a sheet's well, which a row is in an opened card.)
    eventRow: {
      base: {
        "&[data-calendar-event][data-calendar-event][data-calendar-event]": {
          bg: "transparent",
          borderWidth: "0",
          boxShadow: "none",
          backgroundImage: "none",
          "& > .chakra-card__body": {
            flexDirection: "row",
            justifyContent: "flex-start",
            alignItems: "center",
            gap: "0.75rem",
            p: "0",
          },
          "& [data-event-time]": {
            ...TAG,
            ...CAPS,
            order: -1,
            minW: "6rem",
            textAlign: "center",
            color: V("hot"),
          },
          "& [data-event-name]": { ...CAPS, color: V("hot") },
        },
      },
    },
    // --- The printer's job ------------------------------------------------
    printerStatus: {
      base: { backgroundColor: V("hot"), color: V("ink"), borderColor: V("hot") },
    },
    printerJob: {
      base: {
        display: "grid",
        gridTemplateColumns: "auto minmax(0, 1fr) auto",
        alignItems: "center",
        columnGap: "1rem",
        rowGap: "0.625rem",
        "& [data-printer-top], & [data-printer-words]": { display: "contents" },
        "& [data-printer-name]": {
          ...CAPS,
          fontWeight: "400",
          gridColumn: "1 / 3",
          gridRow: "1",
          color: V("hot"),
        },
        "& [data-printer-cover]": {
          ...square,
          gridColumn: "3",
          gridRow: "1 / span 3",
          backgroundColor: "transparent",
          border: `1px solid ${V("line")}`,
        },
        "& [data-printer-progress]": {
          gridColumn: "1",
          gridRow: "2",
          fontSize: "4rem",
          lineHeight: "0.9",
        },
        "& [data-printer-bar]": { gridColumn: "2", gridRow: "2" },
        "& [data-printer-detail]": {
          ...CAPS,
          gridColumn: "1 / 3",
          gridRow: "3",
          color: V("muted"),
        },
      },
    },
    // --- The alert, as a bracketed row between hazard stripes -------------
    // Its name an inverse tag with a blinking dot, then when and what.
    alert: {
      base: {
        ...PANEL,
        position: "relative",
        paddingInline: "3.25rem",
        alignItems: "center",
        "&::before, &::after": {
          content: '""',
          position: "absolute",
          top: "0",
          bottom: "0",
          width: "2.5rem",
          backgroundImage: `repeating-linear-gradient(-45deg, ${V("hot")} 0 0.3125rem, transparent 0.3125rem 0.625rem)`,
        },
        "&::before": { left: "0" },
        "&::after": { right: "0" },
      },
    },
    alertContent: {
      base: {
        color: V("hot"),
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        columnGap: "0.75rem",
        rowGap: "0.25rem",
        "& > p": { ...CAPS, flexBasis: "100%", color: V("hot") },
      },
    },
    alertTitle: {
      base: {
        ...CAPS,
        display: "inline-flex",
        alignItems: "center",
        gap: "0.375rem",
        width: "fit-content",
        backgroundColor: V("hot"),
        color: V("ink"),
        px: "0.375rem",
        "&::before": { content: '"\u25b2" / ""' },
        "&::after": {
          content: '""',
          flexShrink: 0,
          width: "0.375rem",
          height: "0.375rem",
          backgroundColor: V("ink"),
          animation: `${blink} 1.2s steps(1) infinite`,
          _motionReduce: { animation: "none" },
        },
      },
    },
    alertDescription: { base: { ...CAPS, color: V("hot") } },
    alertIndicator: { base: { display: "none" } },
    // --- The header: a strip, a ruler under it ----------------------------
    header: {
      // (Cast: the typing knows no selector computed under a media query.)
      base: {
        bg: "bg",
        ...NO_FROST,
        "&::before": {
          content: '""',
          position: "absolute",
          left: PAGE_GUTTER,
          right: PAGE_GUTTER,
          top: "calc(100% + 0.0625rem)",
          height: "0.5rem",
          pointerEvents: "none",
          ...layers(ruler("top")),
        },
        "&::after": { display: "none" },
        // The buttons: bracketed squares, 80px and more on the wall.
        "& [data-header-buttons]": { gap: "0.5rem" },
        "& [data-header-buttons] button": {
          ...BRACKETED,
          width: "2.875rem",
          height: "2.875rem",
          minWidth: "2.875rem",
        },
        "& [data-header-buttons] button[data-pressing]": BRACKETED_HELD,
        "& [data-header-buttons] button svg": { width: "1.375rem", height: "1.375rem" },
        // A running appliance's dot blinks.
        "& [data-header-status] > div button::before": {
          animation: `${blink} 1.2s steps(1) infinite`,
          _motionReduce: { animation: "none" },
        },
        [PHONE_MEDIA]: {
          "& [data-header-buttons]": { gap: "0.25rem" },
          "& [data-header-buttons] button": {
            width: "2.125rem",
            height: "2.125rem",
            minWidth: "2.125rem",
          },
          "& [data-header-buttons] button svg": { width: "1.125rem", height: "1.125rem" },
          // Crowded, a status icon's dot in its corner, not beside it.
          [fitted("tight", "lean", "bare")]: {
            "& [data-header-status] button": {
              width: "2rem",
              px: "0",
              "&::before": {
                position: "absolute",
                top: "1px",
                left: "1px",
                width: "0.25rem",
                height: "0.25rem",
              },
            },
          },
        },
      } as SystemStyleObject,
    },
    // The app's icon: a house in red line, in a small bracketed box.
    headerName: {
      base: {
        "& [data-header-field] img": { opacity: 0 },
        "& [data-header-field] > div": {
          position: "relative",
          width: "2.25rem",
          height: "2.25rem",
          ...brackets(V("hot"), "0.5rem"),
          "&::before": {
            content: '""',
            position: "absolute",
            inset: "0.375rem",
            backgroundColor: V("hot"),
            maskImage: HOUSE,
            maskSize: "contain",
            maskPosition: "center",
            maskRepeat: "no-repeat",
          },
          [PHONE_MEDIA]: { width: "2rem", height: "2rem" },
        },
      },
    },
    headerWord: {
      base: {
        fontFamily: "var(--display-font)",
        fontWeight: "400",
        fontSize: "2rem",
        letterSpacing: "0",
        color: V("hot"),
        [PHONE_MEDIA]: { fontSize: "1.625rem" },
      },
      dark: { textShadow: "0 0 0.3em rgba(255,59,48,0.65)" },
    },
    // A status icon in red line art with its small square dot.
    statusIcon: {
      base: {
        ...square,
        minWidth: "0",
        width: "auto",
        height: "2rem",
        px: "0.25rem",
        gap: "0.3125rem",
        position: "relative",
        "&::before": {
          content: '""',
          flexShrink: 0,
          width: "0.375rem",
          height: "0.375rem",
          borderRadius: "0",
          backgroundColor: V("hot"),
        },
        "&[data-led=bad]::before": { backgroundColor: V("pale") },
        [PRESSED]: SEL,
      },
    },
    // --- The navigation: a strip with a ruler along its top ---------------
    nav: {
      base: {
        ...square,
        ...NO_FROST,
        backgroundColor: "bg",
        borderWidth: "0",
        boxShadow: "none",
        "&[data-nav=bar]": {
          ...layers(ruler("top")),
          pt: "0.75rem",
          // The page's colour round the bar, so nothing shows in the gap
          // between it and the screen's edges as the page scrolls under.
          boxShadow: "0 1rem 0 1rem var(--chakra-colors-bg)",
        },
        "&[data-nav=rail]": { ...layers(ruler("right")), pe: "0.5rem" },
      },
    },
    navStrip: {
      base: {
        ...square,
        backgroundColor: "transparent",
        boxShadow: "none",
        borderWidth: "0",
        // The rail scrolls: room for the selected entry's brackets inside it.
        "&[aria-orientation=vertical]": { p: "0.25rem" },
        "&::before": { display: "none" },
      },
    },
    navEntry: {
      base: {
        ...square,
        _first: square,
        _last: square,
        ...CAPS,
        position: "relative",
        backgroundColor: "transparent",
        color: V("hot"),
        _selected: NAV_SELECTED,
        _icon: { boxSize: { base: "5", md: "1.5rem" } },
        gap: "0.5",
        lineHeight: "1.2",
        // The rail is narrow for the words.
        "&:is([data-nav=rail] *)": { px: "0", letterSpacing: "0", fontSize: "0.75rem" },
        "&[data-pressing]": { boxShadow: "none", backgroundColor: TINT_CSS },
        "&[data-selected][data-pressing], &[aria-selected=true][data-pressing]": {
          backgroundColor: V("pale"),
        },
      },
    },
    // The toasts' group stands at the highest z-index there is; under the
    // scan lines here, still over every modal.
    toaster: { base: { zIndex: "2147480000 !important" } },
    // Still: the wall tablet's browser repaints nothing for it.
    overlay: {
      light: {
        bgImage:
          `repeating-linear-gradient(to bottom,rgba(120,0,0,0.05) 0 ${SCAN_LINE},transparent ${SCAN_LINE} ${SCAN_PITCH})`,
        boxShadow: "inset 0 0 7.5rem 1.25rem rgba(150,20,10,0.18)",
      },
      dark: {
        bgImage:
          `repeating-linear-gradient(to bottom,rgba(0,0,0,0.3) 0 ${SCAN_LINE},transparent ${SCAN_LINE} ${SCAN_PITCH})`,
        boxShadow: "inset 0 0 8rem 2rem rgba(0,0,0,0.8)",
      },
    },
  },
  vars: {
    light: {
      "--hud-hot": "#b00d06",
      "--hud-pale": "#2a0402",
      "--hud-muted": "#8c3a33",
      "--hud-line": "#d9594f",
      "--hud-faint": "#f0c2bd",
      "--hud-ink": "#fff3f1",
      // A lit tile's fill, its words, the glow round it, an inverse chip's
      // words on it; an off thing's glyph.
      "--hud-lit": "linear-gradient(135deg,#d0150c,#b80f07)",
      "--hud-lit-ink": "#ffffff",
      "--hud-lit-glow": "none",
      "--hud-chip-lit": "#b80f07",
      "--hud-off": "#c9473f",
      "--hud-glow": "none",
      ...HUD_TEXT,
    },
    dark: {
      "--hud-hot": "#ff3b30",
      "--hud-pale": "#ffd6d0",
      "--hud-muted": "#d9776e",
      "--hud-line": "#b3170f",
      "--hud-faint": "#4a0806",
      "--hud-ink": "#0a0000",
      "--hud-lit": "linear-gradient(135deg,#ff5245,#e8281d)",
      "--hud-lit-ink": "#0a0000",
      "--hud-lit-glow": "0 0 1rem rgba(255, 59, 48, 0.45)",
      "--hud-chip-lit": "#ff3b30",
      "--hud-off": "#c0201a",
      "--hud-glow": "0 0 0.3em rgba(255, 59, 48, 0.65)",
      ...HUD_TEXT,
    },
  },
  tokens: {
    "bg.subtle": by("#fdf1ef", "#120202"),
    "bg.muted": by("#f8e0dc", "#200605"),
    "bg.emphasized": by("#f0c2bd", "#3a0a08"),
    "bg.panel": by("#fffaf9", "#180302"),
    "bg.surface": by("rgba(255,250,249,0.8)", "rgba(28,3,2,0.85)"),
    // A cut card's foot must hide the rows under it: the face, opaque.
    "bg.cover": by("#fdf7f6", "#1a0302"),
    // What floats over the page must hide it: opaque.
    "bg.float": by("#fffaf9", "#140202"),
    fg: HOT,
    "fg.muted": by("#8c3a33", "#d9776e"),
    "fg.subtle": by("#9d4a42", "#bc645c"),
    "fg.inverted": INK,
    "fg.error": HOT,
    "fg.warning": HOT,
    "fg.success": HOT,
    "fg.info": HOT,
    border: HAIRLINE,
    "border.muted": hot("2b", "2b"),
    "border.subtle": hot("20", "20"),
    "border.emphasized": hot("70", "70"),
    "border.surface": HAIRLINE,
    "gray.fg": HOT,
    "gray.subtle": hot("12", "12"),
    "gray.muted": hot("2b", "2b"),
    "gray.emphasized": hot("45", "45"),
    "gray.solid": HOT,
    "gray.contrast": INK,
    "gray.border": hot("70", "70"),
    "gray.focusRing": HOT,
    ...oneHue,
    ...oneHueChips,
    // The steps a component names directly: a lit bulb's yellow, the energy
    // flow's and charts' colours (lib/energy), the grid's sparks. Told apart
    // by their icons, words, arrows and dashes.
    "yellow.400": HOT,
    "yellow.500": HOT,
    "green.600": HOT,
    "orange.600": HOT,
    "blue.500": HOT,
    "blue.300": PALE,
    "blue.700": PALE,
  },
  menuShadow: "0 0.5rem 2rem rgba(0, 0, 0, 0.6)",
  // Black-red glass with a thin red reticle: a circle and four ticks.
  swatch: {
    borderWidth: "0",
    bgImage: `url("data:image/svg+xml,${encodeURIComponent(RETICLE)}"), radial-gradient(circle,#4a0a0a,#0a0000)`,
    bgSize: "100% 100%",
  },
  fonts: {
    body: "'Share Tech Mono', ui-monospace, monospace",
    display: "VT323, 'Share Tech Mono', monospace",
  },
};

