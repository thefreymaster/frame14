// The palettes the dashboard can wear: the neutrals every surface is drawn
// from, in Chakra's own light and dark modes alike. "gray" is Chakra's stock
// scale; the others re-tint it. components/ui/provider.tsx swaps the scale
// under `<html data-palette>` (lib/themeMode sets it), so every token built on
// gray — bg, fg, border, the gray colorPalette, the cards' DARK_RAISED
// steps — follows without a component knowing.
//
// The colours (0.164.0, "they use really ugly colors"): quiet neutrals, a
// whisper of hue rather than a colour. Sand, a warm gray, went in 0.169.0
// ("Get rid of the sand theme") and Slate, a blue gray, later: a device that
// wore either wears Gray, as for any name that isn't a palette's (paletteOf).
//
// - The light half (50–400, 600) keeps Chakra gray's lightness step for step
//   and changes only the hue, at a chroma that stays a gray's (TINT_CHROMA_MAX
//   in the test). Each palette's light page (`paper`) is a faint tint of it
//   under the white cards, lighter than the wells (100) inside them.
// - The dark half (700–950, `ink`, `card`) is gray's own near-black in Gray.
//
// The values were made in OKLCH (a hue, a chroma, and the lightness above) and
// are kept as hex; index.html's splash copies each `paper` and `ink`.

//
// Outlines (0.166.0, "the cards are just outline only with the same
// background color") isn't a tint but a way of drawing the cards: gray's
// scale, with the cards and the navs the page's own colour — white on white
// by day, gray's near-black on itself by night — so their 1px edge is all
// that sets them off, and no shadow under them (`outlined`).
//
// Embossed (0.168.0, "a new theme called embossed where all the cards are
// indented") is a way of drawing them too: gray's scale, and every card and
// both navs pressed into the page rather than floating over it — the
// `surface` shadow an inner one, the shade along a recess's top edge and the
// light on its lower lip (`embossed`). A recess is only seen in a page with
// some body to it, so its page isn't gray's near-white or near-black: a
// deeper off-white by day under the cards' white, and by night a charcoal
// with the cards darker than it, the one palette where they are.
//
// Apple Home (0.188.0, the user: "create a new theme that looks like the
// Apple home app") is a way of drawing as well: gray's scale, and the page
// a wallpaper — blue to teal (0.188.2), dimmed by night as the Home app
// dims its own — with the cards and the navs glass over it, the
// wallpaper's colour through them and no shade cast (`glass`). Its tiles
// are glass too, and a tile that is on is white, its words dark, as the
// Home app's are; its buttons and wells are iOS's translucent fills, with
// no outline; and its corners are rounder, still concentric. The page's own
// colour (`paper` / `ink`) is what lies under the wallpaper — the splash's,
// the header's frost and an overscroll's — a quiet neutral like the others.
//
// Jurassic Park and SKYNET are skins (`skin`): palettes whose components are
// drawn their own way too, not only in other colours — lib/skins holds what
// each draws. Their scales are their own (a grey chassis, one red), none of
// the quiet neutrals' rules apply to them, and their corners are square.

export type ThemePalette =
  | "gray"
  | "outlines"
  | "embossed"
  | "apple"
  | "jurassic"
  | "skynet";

export const THEME_PALETTES: readonly ThemePalette[] = [
  "gray",
  "outlines",
  "embossed",
  "apple",
  "jurassic",
  "skynet",
];

/**
 * What a device, or the frames, wear until someone picks: Apple Home
 * (0.189.0, the user: "Make color theme default to Apple home theme";
 * Embossed from 0.176.0, Gray before). Going forward: whoever has picked
 * keeps what they picked — the add-on keeps the frames' (theme.js) and each
 * remote its own (lib/themeMode), Gray and Embossed among them.
 */
export const DEFAULT_PALETTE: ThemePalette = "apple";

/**
 * What a kept name that is no palette's stands for — Sand, a palette until
 * 0.169.0, and Slate: Gray. Not the default, which is for a
 * device that has kept nothing: one that wore one of those is in Gray, and
 * stays there.
 */
export const FORMER_PALETTE: ThemePalette = "gray";

export const PALETTE_STEPS = [
  "50",
  "100",
  "200",
  "300",
  "400",
  "500",
  "600",
  "700",
  "800",
  "900",
  "950",
] as const;

export type PaletteStep = (typeof PALETTE_STEPS)[number];

export interface PaletteColors {
  label: string;
  /** The gray scale, 50–950. */
  scale: Record<PaletteStep, string>;
  /** The page in light mode (where Chakra has `white`), under the white cards. */
  paper: string;
  /** The page in dark mode and the text in light mode (Chakra's `black`). */
  ink: string;
  /** The cards and the navs in dark mode (`bg.surface`; light uses bg.panel). */
  card: string;
  /**
   * The cards and the navs are drawn by their edge alone: the page's colour
   * (`card` is `ink`, `paper` the light cards' white) and no shadow.
   */
  outlined?: boolean;
  /**
   * The cards and the navs are pressed into the page: an inner shadow in
   * place of the one they cast, and in dark mode a `card` darker than `ink`.
   */
  embossed?: boolean;
  /**
   * The page is a wallpaper and the cards and the navs are glass over it
   * (Apple Home): these materials, by day and by night, in place of the
   * flat colours. `card` is then the glass as it shows over `ink`.
   */
  glass?: GlassMaterials;
  /**
   * The components are drawn this palette's own way, beyond its tokens
   * (lib/skins).
   */
  skin?: boolean;
  /**
   * Corners of its own, where they aren't the theme's: a tile's and a
   * button's (`sm`, Chakra's 0.25rem elsewhere) and a card's and a nav's
   * (`surface`, 0.75rem elsewhere). Still concentric: a tile's corner is no
   * rounder than its card's less the card's padding (1rem, 0.75rem on a
   * phone).
   */
  corners?: { sm: string; surface: string };
}

/** A material by day (Chakra's light mode) and by night (its dark mode). */
export interface ByMode {
  light: string;
  dark: string;
}

/**
 * A wallpaper: a wash from top to bottom, and soft glows of colour over it,
 * each fading to nothing from where it is centred. Every colour is a hex,
 * a glow's with its strength as alpha (#rrggbbaa).
 */
export interface Wallpaper {
  wash: readonly string[];
  glows: readonly { colour: string; at: string; size: string }[];
}

/**
 * What a glass palette draws with. Colours are hexes, translucent ones with
 * alpha (#rrggbbaa): every one lies over what is under it, as glass does.
 */
export interface GlassMaterials {
  /** What lies behind the page (components/Wallpaper). */
  wallpaper: { light: Wallpaper; dark: Wallpaper };
  /** The cards and the navs (`bg.surface`): glass over the wallpaper. */
  card: ByMode;
  /** Their edge (`border.surface`): a hairline of light. */
  edge: ByMode;
  /** A tile that is a button while it's off (TILE_FACE): glass on glass. */
  tile: ByMode;
  /**
   * iOS's translucent fill: a well's floor and a subtle button's face
   * (Chakra's `bg.muted` and the gray palette's `subtle`), and an outline
   * button's, which has no outline here.
   */
  fill: ByMode;
  /**
   * What floats over the page — a menu, a modal's sheet or dialog
   * (`bg.float`): a thicker glass than a card's, frosted where it lies
   * (lib/floatingSurface's menuSurface and FLOAT_SHEET), so what is under
   * it is a blur of colour rather than words, as iOS's menus and sheets.
   */
  float: ByMode;
  /**
   * A menu (`bg.menu`: the header's small menus and the bar's More), as
   * the Home app's own (0.189.2, from the user's screenshot of it): by night
   * a mid-grey glass, lighter than a sheet's, by day the sheets' white one;
   * frosted (lib/floatingSurface's menuSurface).
   */
  menu: ByMode;
  /** The line between a menu's sections (`menu.rule`), iOS's separator. */
  menuRule: ByMode;
  /**
   * The muted words on a menu (`fg.muted` there, `menu.muted`): by night
   * lighter than the page's, to read on the lighter glass over whatever
   * lies under it — a white tile that is on, at worst. Opaque.
   */
  menuMuted: ByMode;
  /**
   * The chosen segment of a segmented control (`knob`): iOS's — white by
   * day, a grey by night, a step up from the track's fill. Opaque.
   */
  knob: ByMode;
  /**
   * The round well a tile's icon sits in (`lit.well`), a step off the
   * tile — darker by night, lighter by day — as the Home app's are.
   */
  well: ByMode;
  /** The Home app's orange, opaque: the selected tab (`nav.selected`). */
  accent: ByMode;
}

/**
 * A wallpaper as a CSS image: its glows, each a radial gradient fading to
 * clear, over its wash, a linear gradient from top to bottom.
 */
export function wallpaperImage({ wash, glows }: Wallpaper): string {
  return [
    ...glows.map(
      ({ colour, at, size }) =>
        `radial-gradient(${size} at ${at}, ${colour}, transparent 70%)`,
    ),
    `linear-gradient(180deg, ${wash.join(", ")})`,
  ].join(", ");
}

// Chakra's gray scale (Tailwind's zinc, with a #111 950).
const GRAY_SCALE: Record<PaletteStep, string> = {
  "50": "#fafafa",
  "100": "#f4f4f5",
  "200": "#e4e4e7",
  "300": "#d4d4d8",
  "400": "#a1a1aa",
  "500": "#71717a",
  "600": "#52525b",
  "700": "#3f3f46",
  "800": "#27272a",
  "900": "#18181b",
  "950": "#111111",
};

/** The light cards' colour in every palette: Chakra's `bg.panel` by day. */
export const LIGHT_CARD = "#ffffff";

export const PALETTES: Record<ThemePalette, PaletteColors> = {
  // Chakra's own: its gray scale (Tailwind's zinc, with a #111 950), its
  // #09090B black, and iOS's #1C1C1E grouped-cell grey for the cards (0.71,
  // the user's pick). The light page alone isn't Chakra's white: a soft gray,
  // so the white cards stand on it.
  gray: {
    label: "Gray",
    scale: GRAY_SCALE,
    paper: "#f6f6f8",
    ink: "#09090B",
    card: "#1C1C1E",
  },
  // Gray with nothing filled in: the page is the cards' white by day and
  // gray's near-black by night, and a card is the same colour as the page it
  // is on — its outline alone draws it.
  outlines: {
    label: "Outlines",
    scale: GRAY_SCALE,
    paper: LIGHT_CARD,
    ink: "#09090B",
    card: "#09090B",
    outlined: true,
  },
  // Gray with the cards pressed in. By day the cards keep their white, in a
  // page a step deeper than gray's so the recess has an edge to catch the
  // light; by night the page is a charcoal and the cards the darker floor of
  // it, their tiles (900) standing back up from that.
  embossed: {
    label: "Embossed",
    scale: GRAY_SCALE,
    paper: "#ececf0",
    ink: "#1f1f23",
    card: "#111113",
    embossed: true,
  },
  // Gray under glass, on a wallpaper. The wash runs blue at the top to teal
  // at the foot (0.188.2, the user: "Replace the gradient with a blue to
  // teal gradient"; a warm wash of amber, rose and blue until then), with a
  // blue glow in the top corner and a teal one at the foot: sky blue to aqua
  // by day, and by night navy to a dark teal — dark enough that a card's
  // faintest words read on the glass wherever it lies (themePalettes.test).
  // The glass is iOS's: a
  // dark material by night and a white one by day, a tile a step off it (a
  // little lighter by night, a little greyer by day, so a white tile that is
  // on stands out from both), and the system's tertiary fill for wells and
  // buttons.
  apple: {
    label: "Apple Home",
    scale: GRAY_SCALE,
    paper: "#e9edee",
    ink: "#121b22",
    card: "#191c1f",
    glass: {
      wallpaper: {
        light: {
          wash: ["#cfe0fb", "#d4ebf0", "#c6ebe9"],
          glows: [
            { colour: "#9cc2ff8c", at: "15% 0%", size: "90% 60%" },
            { colour: "#88dcd88c", at: "85% 100%", size: "95% 60%" },
          ],
        },
        dark: {
          wash: ["#12284a", "#0e2331", "#0a2b2c"],
          glows: [
            { colour: "#2f6fd64d", at: "15% 0%", size: "90% 60%" },
            { colour: "#19a1a038", at: "85% 100%", size: "95% 60%" },
          ],
        },
      },
      card: { light: "#ffffff73", dark: "#1c1c1ea6" },
      edge: { light: "#ffffff8c", dark: "#ffffff1a" },
      tile: { light: "#76768029", dark: "#ffffff14" },
      fill: { light: "#7676801f", dark: "#7676803d" },
      // Thicker than a card's glass, and frosted where it lies (0.189.1, the
      // user: "Apple home theme should influence the thermostat and menu
      // components"; nearly opaque and unfrosted until then, a flat grey
      // slab with the page's words faint through it).
      float: { light: "#f9f9fbd9", dark: "#252528d9" },
      // The Home app's menu, read off the user's screenshot of it (iOS 26.2,
      // dark mode, 2026-12-20): a grey glass of about #3a3a3c at 85% over
      // its photo, its separators a faint white — lighter than a sheet's by
      // night; by day the sheets' white.
      menu: { light: "#f9f9fbd9", dark: "#3a3a3cd9" },
      menuRule: { light: "#3c3c434a", dark: "#ffffff1f" },
      menuMuted: { light: "#52525b", dark: "#d4d4d8" },
      knob: { light: "#ffffff", dark: "#636366" },
      well: { light: "#ffffffb3", dark: "#00000047" },
      // iOS's systemOrange by night; by day deeper than its #ff9500 (2:1 on
      // the white glass), so a selected tab's word reads on its pill (3:1).
      accent: { light: "#ad5c00", dark: "#ff9f0a" },
    },
    // Rounder, as iOS 26's are — a tile's corner a quarter of its height, a
    // button's a capsule: a card's is its tile's plus the card's padding
    // (1rem), so the two stay concentric — and on a phone, whose cards'
    // padding is 0.75rem, a tile is a little less round than its card.
    corners: { sm: "1rem", surface: "2rem" },
  },
  // A 1990s control room: a grey chassis in both modes, lighter by day. Its
  // words are dark in both (lib/skins/jurassicPark).
  jurassic: {
    label: "Jurassic Park",
    scale: {
      "50": "#fcfcfc",
      "100": "#e6e6e6",
      "200": "#d4d4d4",
      "300": "#c4c4c4",
      "400": "#a8a8a8",
      "500": "#868686",
      "600": "#7c7c7c",
      "700": "#747474",
      "800": "#606060",
      "900": "#464646",
      "950": "#222222",
    },
    paper: "#a9a9a9",
    ink: "#8d8d8d",
    card: "#9a9a9a",
    skin: true,
    // "0px", not "0": the radii go into calc()s.
    corners: { sm: "0px", surface: "0px" },
  },
  // A red head-up display: near-black red glass by night, pale pink by day
  // (lib/skins/skynet). `card` is its translucent face as it shows over `ink`.
  skynet: {
    label: "SKYNET",
    scale: {
      "50": "#fff3f1",
      "100": "#fbe6e3",
      "200": "#f0c2bd",
      "300": "#ffa59f",
      "400": "#d9776e",
      "500": "#bc645c",
      "600": "#8c3a33",
      "700": "#5a1410",
      "800": "#3a0a08",
      "900": "#200605",
      "950": "#120202",
    },
    paper: "#fbe6e3",
    ink: "#0d0101",
    card: "#1a0302",
    skin: true,
    corners: { sm: "0px", surface: "0px" },
  },
};

/** The palettes whose cards are glass over a wallpaper (Apple Home). */
export const GLASS_PALETTES: readonly ThemePalette[] = THEME_PALETTES.filter(
  (p) => PALETTES[p].glass,
);

/** The palettes whose components are drawn their own way (lib/skins). */
export const SKIN_PALETTES: readonly ThemePalette[] = THEME_PALETTES.filter(
  (p) => PALETTES[p].skin,
);

/**
 * A style worn only where the palette is glass (Apple Home), under each
 * glass palette's condition (`_apple`): for what a component draws as the
 * Home app does there and as it always has everywhere else — a tile's icon
 * in its round well, a scene's capsule — where the value depends on the
 * element itself (a light's own colour), which a token can't hold (a
 * token's value is resolved at the root). The component names no palette.
 */
export function onGlass<T>(style: T): Record<string, T> {
  return Object.fromEntries(GLASS_PALETTES.map((p) => [`_${p}`, style]));
}

export function isThemePalette(value: unknown): value is ThemePalette {
  return (
    typeof value === "string" &&
    (THEME_PALETTES as readonly string[]).includes(value)
  );
}

/**
 * The palette a kept value says: itself if it is one, the default if nothing
 * was kept, and Gray for a name that is a palette no more.
 */
export function paletteOf(kept: unknown): ThemePalette {
  if (kept == null) return DEFAULT_PALETTE;
  return isThemePalette(kept) ? kept : FORMER_PALETTE;
}
