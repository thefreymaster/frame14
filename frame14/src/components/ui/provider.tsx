"use client";

import {
  ChakraProvider,
  createSystem,
  defaultConfig,
  defineConfig,
} from "@chakra-ui/react";
import {
  actionBarAnatomy,
  alertAnatomy,
  cardAnatomy,
  dataListAnatomy,
  dialogAnatomy,
  drawerAnatomy,
  emptyStateAnatomy,
  fieldAnatomy,
  menuAnatomy,
  nativeSelectAnatomy,
  popoverAnatomy,
  statusAnatomy,
  progressAnatomy,
  segmentGroupAnatomy,
  sliderAnatomy,
  switchAnatomy,
  tabsAnatomy,
  toastAnatomy,
  tooltipAnatomy,
} from "@chakra-ui/react/anatomy";
import { ColorModeProvider } from "./color-mode";
import { PHONE_MEDIA } from "../../lib/homeLayout";
import { pressable, PRESSING, type Tween } from "../../lib/press";
import {
  PALETTE_STEPS,
  PALETTES,
  THEME_PALETTES,
  GLASS_PALETTES,
  SKIN_PALETTES,
  onGlass,
  wallpaperImage,
  type GlassMaterials,
  type PaletteColors,
} from "../../lib/themePalettes";
import { skin, SKINS } from "../../lib/skins";
import { useThemeMode } from "../../hooks/useThemeMode";

// Every palette but Chakra's own gray, each a condition on <html
// data-palette> (lib/themeMode sets it): `_apple`, `_jurassic`.
const TINTS = THEME_PALETTES.filter((p) => p !== "gray");
// The palettes whose cards are glass over a wallpaper (Apple Home), and
// those with corners other than Gray's (Apple Home's rounder ones, a skin's
// square ones).
const GLASS = GLASS_PALETTES;
const ROUNDED = TINTS.filter((p) => PALETTES[p].corners);

// A skin's colours and styles differ by mode as a glass palette's do, so it
// has the same pair of conditions of its own (`_jurassicLight` / `_jurassicDark`).
const SKIN_MODES = Object.fromEntries(
  SKIN_PALETTES.flatMap((p) => [
    [`${p}Light`, `[data-palette=${p}]:not(.dark) &`],
    [`${p}Dark`, `[data-palette=${p}].dark &`],
  ]),
);

// What a skin sets on <html> itself: the font of its big numbers and its own
// variables, by mode. (Its words' font is a token, below: Chakra's token
// layer lies over its global one.)
const SKIN_CSS = Object.fromEntries(
  SKIN_PALETTES.flatMap((p) => {
    const { fonts, vars } = SKINS[p]!;
    return [
      [
        `html[data-palette=${p}]`,
        { "--display-font": fonts.display },
      ],
      [`html[data-palette=${p}]:not(.dark)`, vars.light],
      [`html[data-palette=${p}].dark`, vars.dark],
    ];
  }),
);

/**
 * The colour tokens with each skin's own values laid over them, under its
 * conditions by day and by night (lib/skins' `tokens`). A token this file
 * doesn't name keeps Chakra's value beside the skin's.
 */
function withSkins<T>(colors: T): T {
  // The tree is Chakra's token shape: nested names down to a `value`.
  type Node = { value?: unknown; [name: string]: unknown };
  const tree = colors as unknown as Node;
  for (const p of SKIN_PALETTES) {
    for (const [path, { light, dark }] of Object.entries(SKINS[p]!.tokens)) {
      let node = tree;
      for (const name of path.split(".")) node = (node[name] ??= {}) as Node;
      // `bg` and `fg` themselves are their scale's DEFAULT.
      if (!path.includes(".")) node = (node.DEFAULT ??= {}) as Node;
      node.value = {
        // A plain value (the brand palette's) is every palette's base: spread
        // as it stands, a string would be its characters, and the base lost.
        ...(typeof node.value === "string"
          ? { base: node.value }
          : (node.value as object)),
        [`_${p}Light`]: light,
        [`_${p}Dark`]: dark,
      };
    }
  }
  return colors;
}

/** Chakra's own font, and each skin's in its place. */
function skinFont(name: "body" | "heading") {
  return {
    value: {
      base: defaultConfig.theme!.tokens!.fonts![name]!.value as string,
      ...Object.fromEntries(SKIN_PALETTES.map((p) => [`_${p}`, SKINS[p]!.fonts.body])),
    },
  };
}

// Radii a skin squares besides `sm` and `surface` (its `corners`): the rest of
// Chakra's steps, which a menu, a dialog and a field are rounded with. `full`
// is left: switches and progress bars stay pills.
function squared(otherwise: string) {
  return {
    value: {
      base: otherwise,
      ...Object.fromEntries(SKIN_PALETTES.map((p) => [`_${p}`, "0px"])),
    },
  };
}

// A glass palette's materials differ by mode, and a palette's token value
// can't nest a mode (see lib/themePalettes). So each glass palette has two
// conditions of its own, the palette and the mode at once on <html> —
// `_appleLight` / `_appleDark` — which outrank the mode's own (`.dark`) and
// the palette's alone, wherever they sit in a token's value.
const GLASS_MODES = Object.fromEntries(
  GLASS.flatMap((p) => [
    [`${p}Light`, `[data-palette=${p}]:not(.dark) &`],
    [`${p}Dark`, `[data-palette=${p}].dark &`],
  ]),
);

/**
 * A token as it is everywhere (`otherwise`: by mode, or by palette), and a
 * glass palette's material by day and by night in that palette.
 */
function glassy(
  material: Exclude<keyof GlassMaterials, "wallpaper">,
  otherwise: Record<string, string>,
) {
  return {
    value: {
      ...otherwise,
      ...Object.fromEntries(
        GLASS.flatMap((p) => {
          const { light, dark } = PALETTES[p].glass![material];
          return [
            [`_${p}Light`, light],
            [`_${p}Dark`, dark],
          ];
        }),
      ),
    },
  };
}

/** A value of the glass palettes' own, by day and by night alike. */
function glassOnly(value: string, otherwise: string) {
  return {
    value: {
      base: otherwise,
      ...Object.fromEntries(GLASS.map((p) => [`_${p}`, value])),
    },
  };
}

// The rows a /home card is cut above, to fit the screen (hooks/usePackedGrid
// makes them inert): unseen under the card's foot (index.css), which is the
// card's colour — but clear where the cards are glass (`bg.cover`), so there
// they are hidden. Elsewhere they stay as they were, clipped and covered.
const CUT_ROWS_HIDDEN = Object.fromEntries(
  GLASS.map((p) => [
    `[data-palette=${p}] .home-card[data-fit-cut] [data-fit-row][inert]`,
    { visibility: "hidden" },
  ]),
);

// The shadow a skin's cards and navs wear: its card part's own.
const SKIN_SURFACE = Object.fromEntries(
  SKIN_PALETTES.map((p) => [
    `_${p}`,
    (SKINS[p]!.parts.card?.base?.boxShadow as string | undefined) ?? "none",
  ]),
);

// Where the navigation bar floats as a capsule even on an iPhone (Apple
// Home, as iOS 26's tab bar does) rather than docking flush with the
// screen's foot: lib/navMetrics' ROUNDED_SCREEN reads `--nav-docks`, 1
// unless a glass palette says 0.
const BAR_FLOATS = Object.fromEntries(
  GLASS.map((p) => [`[data-palette=${p}]`, { "--nav-docks": "0" }]),
);

/** A corner: Gray's, and another palette's where it has its own. */
function corner(pick: (c: { sm: string; surface: string }) => string) {
  return {
    value: {
      base: pick(PALETTES.gray.corners!),
      ...Object.fromEntries(
        ROUNDED.map((p) => [`_${p}`, pick(PALETTES[p].corners!)]),
      ),
    },
  };
}

// A segmented control where the cards are glass (Apple Home): iOS's capsule,
// the fill with no inner shade, the chosen segment the `knob`.
const GLASS_SEGMENTS = onGlass({
  "--segment-radius": "radii.full",
  boxShadow: "none",
});

// The shadow under a slider's thumb where the cards are glass (Apple Home):
// iOS's, soft and close, so the white disc stands on the track.
const GLASS_THUMB_SHADOW =
  "0 0.125rem 0.375rem rgba(0, 0, 0, 0.3), 0 0 0 0.03125rem rgba(0, 0, 0, 0.08)";

// A menu's shade where the cards are glass (Apple Home; the `menu` shadow,
// lib/floatingSurface's menuSurface), as iOS 26's: a line of light inside
// its top edge — the glass's rim — and a soft shade cast wide, by night and
// by day.
const MENU_SHADOW_NIGHT =
  "inset 0 0.0625rem 0 rgba(255, 255, 255, 0.16), 0 0.75rem 2.5rem rgba(0, 0, 0, 0.4)";
const MENU_SHADOW_DAY =
  "inset 0 0.0625rem 0 rgba(255, 255, 255, 0.9), 0 0.75rem 2.5rem rgba(0, 0, 0, 0.14)";

// What a button animates besides its press (lib/press): Chakra's `common`
// transition, at its `moderate` pace, as the recipe had it.
const BUTTON_TWEENS: Tween[] = [
  "background-color",
  "border-color",
  "color",
  "fill",
  "stroke",
  "opacity",
  "box-shadow",
  "translate",
  "transform",
].map((property) => [property, "{durations.moderate}"] as const);

// A button with no face of its own (ghost, plain) has no top edge to shade:
// held down it goes in without the shadow.
const UNSHADED = { _after: { display: "none" }, boxShadow: "none" };

// A tab and a segment of a segmented control go in under a finger too: a
// word, or an icon over one, with nothing round it to shade.
const UNFACED_PRESS = pressable("button", { shade: false });

// A modal's parts in a skin, the same for a dialog and a drawer.
const MODAL_SLOTS = {
  backdrop: skin("backdrop"),
  content: skin("sheet"),
  header: skin("sheetHeader"),
  title: skin("sheetTitle"),
  body: skin("sheetBody"),
  closeTrigger: skin("closeButton"),
};

/**
 * One neutral as a token per palette: Gray's value as the base, each tint's
 * under its condition.
 */
function paletteToken(pick: (colors: PaletteColors) => string) {
  return {
    value: {
      base: pick(PALETTES.gray),
      ...Object.fromEntries(TINTS.map((p) => [`_${p}`, pick(PALETTES[p])])),
    },
  };
}

/**
 * Chakra's stock system with a few additions.
 *
 * Buttons and segmented controls have a tile's corner: `sm`, the inner
 * radius of the tiles in a card — a thermostat's, a light's — not the card's
 * own (0.169.1, the user: "it should've been the inner radius, like on the
 * thermostats"; 0.169.0 had given them the cards' `surface` radius, and they
 * were fully rounded before that, pills and circles). It is on the button
 * recipe, which also drives IconButton and CloseButton, and on a segmented
 * control's track and indicator. Chakra's `l2` resolves to it for both; it is
 * named here as the tiles name it, so the two are one. Fields (an input, a
 * select, a textarea) have it too, by `l2`.
 * Buttons go in under a finger (0.170.0, lib/press's `pressable`): smaller
 * while held, shaded along the top edge by the `press` shadow, and sprung
 * back when let go. A ghost button, which has no fill until a pointer is over
 * it — and a touch never is — takes its hover fill while held instead of the
 * shade. Tabs (the navs' entries among them) and a segmented control's
 * segments go in the same way, unshaded.
 * Progress bars stay pills (0.138.1, the user's ask): the `full` shape for
 * the track, and the range rounded with it, so the fill ends round rather
 * than cut square by the track's clip — and the logo's blue (0.139, "matching
 * the logo"): the `brand` palette below, the app icon's #18a0ff, the recipe's
 * default colorPalette, so a task's progress is blue everywhere (the print
 * job's, the install's, a circuit's) unless a card says otherwise (a battery,
 * a wear part, where the colour is the warning).
 *
 * Cards have the `bg.surface` colour (#2c2c2a in Gray's dark mode),
 * `surface` corners (0.75rem in Gray) and a 1px `border.surface` edge, both floating navs' too;
 * the corners replace the Card recipe's `l3`. Tiles inside a card set Chakra's
 * smaller `sm` themselves, so none is rounder than its card (the thermostat
 * tiles excepted).
 *
 * Dialog and drawer backdrops (a phone's and the frame's modals since 0.134 /
 * 0.135, see components/Modal) dim the page behind them and nothing more:
 * their 4px blur (2px for a day in 0.135) went in 0.135.1 — the frame's
 * browser recomputed the full-screen backdrop-filter on every frame of a
 * drawer's slide, and the user chose speed over it.
 *
 * Toasts are outlined, not solid (0.125, the user's ask): every type keeps the
 * panel face and `fg` text, with a 1px border in its colour — green, red,
 * orange — where Chakra fills the whole toast with it; the snippet
 * (ui/toaster.tsx) colours the indicator to match.
 *
 * The neutrals come in palettes (lib/themePalettes): Gray, the Claude app's
 * grays and corners (0.195.0), and Apple Home (0.188.0: Chakra's gray on a
 * wallpaper, its cards and navs glass, a tile that is on white, iOS's fills
 * and rounder corners — the `glass` materials by day and by night under
 * `_appleLight` / `_appleDark`, GLASS_MODES above). The gray scale
 * is redefined as semantic tokens whose base is Gray's value and whose
 * `_apple` / `_jurassic` conditions (`<html
 * data-palette>`) are the palette's, so everything Chakra builds on gray — bg, fg, border, the
 * gray colorPalette — and every `gray.N` here follows; `neutral.paper` (the
 * light page, where Chakra has white), `neutral.ink` (the dark page and the
 * light text, Chakra's black) and `neutral.card` (the dark cards) carry what
 * isn't on the scale.
 *
 * A skin (Jurassic Park) goes further than the scale: it gives the semantic
 * colours its own values by day and by night (`withSkins`), its own fonts and
 * variables on <html> (SKIN_CSS), square corners, and the parts components
 * draw with `skin()` (lib/skins).
 *
 * Spacing has a named `xs` (0.25rem, 4px at the base size), `sm` (0.5rem) and
 * `md` (1rem), and `gutter`, the page's padding around the cards and the gap
 * between them — the same, always: md, or sm on a phone (the `phone`
 * condition, PHONE_MEDIA: the one-column screens).
 */
export const system = createSystem(
  defaultConfig,
  defineConfig({
    globalCss: {
      html: { "--display-font": "var(--chakra-fonts-body)" },
      ...CUT_ROWS_HIDDEN,
      ...BAR_FLOATS,
      ...SKIN_CSS,
    },
    conditions: {
      phone: PHONE_MEDIA,
      ...Object.fromEntries(TINTS.map((p) => [p, `[data-palette=${p}] &`])),
      ...GLASS_MODES,
      ...SKIN_MODES,
    },
    theme: {
      tokens: {
        spacing: {
          xs: { value: "0.25rem" },
          sm: { value: "0.5rem" },
          md: { value: "1rem" },
        },
      },
      semanticTokens: {
        fonts: { body: skinFont("body"), heading: skinFont("heading") },
        // The cards' and the navs' corner, and a tile's, a button's and a
        // field's — `sm`, which Chakra's `l2` names too — Gray's (the Claude
        // app's), and another palette's own (Apple Home's rounder ones).
        radii: {
          surface: corner((c) => c.surface),
          sm: corner((c) => c.sm),
          // A dialog's and a popover's (their recipes): Gray's is the
          // card's, round enough for the buttons inside; elsewhere Chakra's
          // own `l3`, which is `md`.
          overlay: {
            value: {
              base: PALETTES.gray.corners!.float!,
              ...Object.fromEntries(
                TINTS.map((p) => [`_${p}`, PALETTES[p].corners?.float ?? "{radii.md}"]),
              ),
            },
          },
          xs: squared("0.125rem"),
          md: squared("0.375rem"),
          lg: squared("0.5rem"),
          xl: squared("0.75rem"),
          "2xl": squared("1rem"),
        },
        colors: withSkins({
          // The palette's neutrals (see above) — and the gray palette's
          // `subtle`, Chakra's own (100 / 900) but in a glass palette, where
          // a subtle button's face is iOS's translucent fill.
          gray: {
            ...Object.fromEntries(
              PALETTE_STEPS.map((step) => [
                step,
                paletteToken((c) => c.scale[step]),
              ]),
            ),
            subtle: glassy("fill", {
              _light: "{colors.gray.100}",
              _dark: "{colors.neutral.subtle}",
            }),
            // And its `muted`, a subtle button's face under a pointer:
            // Chakra's own (200 / 800) unless the palette says by night.
            muted: {
              value: {
                _light: "{colors.gray.200}",
                _dark: "{colors.neutral.hover}",
              },
            },
          },
          neutral: {
            paper: paletteToken((c) => c.paper),
            ink: paletteToken((c) => c.ink),
            card: paletteToken((c) => c.card),
            // The night surfaces a palette may colour itself (`night`), each
            // what it was where it names none.
            subtle: paletteToken((c) => c.night?.subtle ?? "{colors.gray.900}"),
            hover: paletteToken((c) => c.night?.hover ?? "{colors.gray.800}"),
            tile: paletteToken((c) => c.night?.tile ?? "{colors.bg.panel}"),
            panel: paletteToken((c) => c.night?.panel ?? "{colors.gray.950}"),
          },
          // A tile that is on, where the theme draws it so (Apple Home: a
          // white tile, its words dark, as the Home app's): an on
          // thermostat's or fan's face (`face`; elsewhere a tile's own),
          // what a lit light's colour is mixed over (`mix`; elsewhere
          // `emboss.face`), and the words on either (`fg`, `muted`; elsewhere
          // the page's own). lib/floatingSurface's LIT_FACE / LIT_MIX /
          // LIT_INK.
          lit: {
            face: glassOnly("{colors.white}", "{colors.emboss.tile}"),
            mix: glassOnly("{colors.white}", "{colors.emboss.face}"),
            fg: glassOnly("{colors.gray.900}", "{colors.fg}"),
            muted: glassOnly("{colors.gray.600}", "{colors.fg.muted}"),
            // The round well a tile's icon sits in where tiles are the Home
            // app's (lib/floatingSurface's iconWell): clear elsewhere, where
            // there is no well.
            well: glassy("well", { base: "transparent" }),
          },
          // The navigation's entries (LandscapeNav's entryCss): the others'
          // words muted and the selected one's the page's own, with no fill
          // (the rule since 0.55) — and where the palette is the Home app's,
          // the others' white and the selected one in its orange on a pill
          // of iOS's fill, as its tab bar's.
          nav: {
            idle: glassOnly("{colors.fg}", "{colors.fg.muted}"),
            selected: glassy("accent", { base: "{colors.fg}" }),
            chosen: glassy("fill", { base: "transparent" }),
          },
          // The chosen segment of a segmented control (the segment group
          // recipe's `--segment-indicator-bg`): Chakra's own — the page by
          // day, `bg.emphasized` by night — but where the cards are glass
          // (Apple Home, 0.189.1) iOS's: white by day, a grey by night.
          knob: glassy("knob", {
            _light: "{colors.bg}",
            _dark: "{colors.bg.emphasized}",
          }),
          // A dial's face (ThermostatDial: the thermostat's, a fan's, a
          // light's): the page's colour, a disc set into its card or sheet —
          // and where the cards are glass (Apple Home, 0.189.1) iOS's
          // translucent fill, a platter of glass on the sheet's.
          dial: {
            face: glassy("fill", { base: "{colors.bg}" }),
          },
          // The shade inside the top edge of anything held down (the `press`
          // shadow): black at what each mode can show. And the faces of the
          // tiles and outline buttons, which a glass palette draws its own way.
          emboss: {
            shade: {
              value: { _light: "{colors.blackAlpha.400}", _dark: "{colors.blackAlpha.900}" },
            },
            // `tile` for a tile, whose face is the panel's; `face` for what
            // has none of its own — an outline button (and, through
            // `lit.mix`, a lit light's tile under its colour). Glass where
            // the cards are glass (Apple Home): a tile glass on the card's
            // glass, and an outline button, which has no outline there,
            // iOS's translucent fill.
            tile: glassy("tile", {
              base: "{colors.bg.panel}",
              _dark: "{colors.neutral.tile}",
            }),
            face: glassy("fill", { base: "transparent" }),
            // The floor of a tile that is no button (lib/floatingSurface's
            // TILE_WELL: an Unraid container's or VM's): the panel's, as an
            // outlined card; glass, as a tile is, where the cards are glass
            // (Apple Home), whose tiles have no outline.
            well: glassy("tile", {
              base: "{colors.bg.panel}",
              _dark: "{colors.neutral.tile}",
            }),
          },
          // The logo's blue as a palette: `colorPalette="brand"`.
          brand: {
            solid: { value: "#18a0ff" },
            contrast: { value: "white" },
            fg: { value: { _light: "#0b78d4", _dark: "#5bb8ff" } },
            subtle: { value: "rgba(24, 160, 255, 0.14)" },
            muted: { value: "rgba(24, 160, 255, 0.28)" },
            emphasized: { value: "rgba(24, 160, 255, 0.45)" },
            focusRing: { value: "#18a0ff" },
          },
          bg: {
            // A dialog's and a toast's face, and by day a card's: Chakra's
            // white, and by night its gray 950 unless the palette says
            // (`night.panel`).
            panel: {
              value: {
                _light: "{colors.white}",
                _dark: "{colors.neutral.panel}",
              },
            },
            // The page: the palette's paper / ink, where Chakra has white /
            // black.
            DEFAULT: {
              value: {
                _light: "{colors.neutral.paper}",
                _dark: "{colors.neutral.ink}",
              },
            },
            // The colour of every card and both floating navs: the palette's
            // card in dark mode (`neutral.card`; Gray's is the Claude app's,
            // #2c2c2a), Chakra's own panel white in light mode, and glass
            // over the wallpaper, by day and by night, where the cards are
            // glass (Apple Home).
            surface: glassy("card", {
              _light: "{colors.bg.panel}",
              _dark: "{colors.neutral.card}",
            }),
            // What floats over the page and must hide what is under it — the
            // header's and the nav's menus, a modal: the cards' colour, but
            // where the cards are glass a thicker glass, frosted.
            float: glassy("float", { base: "{colors.bg.surface}" }),
            // A menu — the header's small menus and the bar's More
            // (lib/floatingSurface's menuSurface): what floats, and where
            // the cards are glass the Home app's own menu (0.189.2), a grey
            // glass lighter than a sheet's by night.
            menu: glassy("menu", { base: "{colors.bg.float}" }),
            // What closes a card over its own content — a cut /home card's
            // foot (index.css): the cards' colour, and clear where they are
            // glass, whose foot would be a second pane of it (the rows under
            // it are hidden instead).
            cover: glassOnly("transparent", "{colors.bg.surface}"),
            // A well's floor — Chakra's `bg.muted` (100 / 900) — and in a
            // glass palette iOS's translucent fill, a step off the glass
            // under it.
            muted: glassy("fill", {
              _light: "{colors.gray.100}",
              _dark: "{colors.gray.900}",
            }),
          },
          // What a menu draws besides its glass where the cards are glass
          // (Apple Home, 0.189.2; lib/floatingSurface's menuSurface and
          // components/MenuRule): the line between its sections, iOS's
          // separator, and its muted words, lighter than the page's by night
          // to read on its lighter glass. Chakra's border and fg.muted
          // elsewhere, where no menu draws a rule or names them.
          menu: {
            rule: glassy("menuRule", { base: "{colors.border}" }),
            muted: glassy("menuMuted", {
              _light: "{colors.gray.600}",
              _dark: "{colors.gray.400}",
            }),
          },
          // The text: Chakra's black in light mode, the palette's ink.
          fg: {
            DEFAULT: {
              value: {
                _light: "{colors.neutral.ink}",
                _dark: "{colors.gray.50}",
              },
            },
          },
          border: {
            // The 1px edge every card and both floating navs share — where
            // they are glass (Apple Home), a hairline of light.
            surface: glassy("edge", {
              _light: "{colors.gray.200}",
              _dark: "{colors.gray.700}",
            }),
          },
        }),
        // What lies behind the page where it is a wallpaper (Apple Home):
        // components/Wallpaper's image, by day and by night. None elsewhere.
        gradients: {
          wallpaper: {
            value: {
              base: "none",
              ...Object.fromEntries(
                GLASS.flatMap((p) => {
                  const { light, dark } = PALETTES[p].glass!.wallpaper;
                  return [
                    [`_${p}Light`, wallpaperImage(light)],
                    [`_${p}Dark`, wallpaperImage(dark)],
                  ];
                }),
              ),
            },
          },
        },
        shadows: {
          // The shade under every card and both floating navs (lib/
          // floatingSurface's SURFACE_SHADOW): Chakra's `lg`, none in a
          // palette that draws them as glass, and a skin's own.
          surface: {
            value: {
              base: "{shadows.lg}",
              ...Object.fromEntries(GLASS.map((p) => [`_${p}`, "none"])),
              ...SKIN_SURFACE,
            },
          },
          // A menu's shade (lib/floatingSurface's menuSurface): Chakra's
          // `lg`, as a menu's recipe has it — and where the cards are glass
          // (Apple Home, 0.189.2), iOS 26's, its rim and a soft shade cast
          // wide, where `lg` was a dark halo close round it.
          menu: {
            value: {
              base: "{shadows.lg}",
              ...Object.fromEntries(
                GLASS.flatMap((p) => [
                  [`_${p}Light`, MENU_SHADOW_DAY],
                  [`_${p}Dark`, MENU_SHADOW_NIGHT],
                ]),
              ),
              ...Object.fromEntries(
                SKIN_PALETTES.flatMap((p) =>
                  SKINS[p]!.menuShadow ? [[`_${p}`, SKINS[p]!.menuShadow!]] : [],
                ),
              ),
            },
          },
          // The shade inside the top edge of anything held down (lib/press).
          press: {
            value: "inset 0 0.125rem 0.3125rem {colors.emboss.shade}",
          },
        },
        spacing: {
          gutter: { value: { base: "{spacing.md}", _phone: "{spacing.sm}" } },
        },
        // The outline of a tile or an outline button: none where they are
        // glass (Apple Home), whose tiles and buttons are a fill alone.
        borderWidths: {
          edge: {
            value: {
              base: "1px",
              ...Object.fromEntries(GLASS.map((p) => [`_${p}`, "0px"])),
            },
          },
          // The ring a thermostat or fan wears while it is on (lib/hvac's
          // tileRing, TILE_RING_WIDTH) — none where the tiles are glass
          // (Apple Home, 0.188.5, the user: "remove the borders for the
          // thermostat and fan cards when in Apple home theme"): a tile that
          // is on is white there, as the Home app's, and says so by that,
          // its mode's colour left to its icon and its words.
          ring: {
            value: {
              base: "0.25rem",
              ...Object.fromEntries(GLASS.map((p) => [`_${p}`, "0px"])),
            },
          },
        },
      },
      recipes: {
        button: {
          base: {
            borderRadius: "sm",
            ...pressable("button", { also: BUTTON_TWEENS }),
            ...skin("button"),
          },
          variants: {
            variant: {
              // A skin's solid and subtle buttons keep their palette's colour.
              solid: skin("buttonColor"),
              subtle: skin("buttonColor"),
              ghost: {
                ...UNSHADED,
                [`&[${PRESSING}]`]: { bg: "colorPalette.subtle" },
                ...skin("buttonBare"),
              },
              plain: { ...UNSHADED, ...skin("buttonBare") },
              // An outline button is its outline on its card's colour — where
              // the cards are glass, iOS's fill and no outline.
              outline: { bg: "emboss.face", borderWidth: "edge" },
            },
          },
        },
        badge: {
          base: skin("chip"),
          variants: {
            variant: { outline: skin("chipOutline") },
          },
        },
        // A skin's form fields and small parts (lib/skins); Chakra's own
        // elsewhere.
        input: { base: skin("field") },
        textarea: { base: skin("field") },
        skeleton: { base: skin("skeleton") },
        spinner: { base: skin("spinner") },
        separator: { base: skin("separator") },
        link: { base: skin("link") },
      },
      slotRecipes: {
        nativeSelect: {
          slots: nativeSelectAnatomy.keys(),
          base: {
            field: skin("selectField"),
            indicator: skin("selectArrow"),
          },
        },
        field: {
          slots: fieldAnatomy.keys(),
          base: {
            label: skin("fieldLabel"),
            helperText: skin("fieldHelp"),
            errorText: skin("fieldError"),
          },
        },
        dataList: {
          slots: dataListAnatomy.keys(),
          base: { itemLabel: skin("dataLabel"), itemValue: skin("dataValue") },
        },
        emptyState: {
          slots: emptyStateAnatomy.keys(),
          base: {
            indicator: skin("emptyIcon"),
            title: skin("emptyTitle"),
            description: skin("emptyText"),
          },
        },
        progressCircle: {
          slots: progressAnatomy.keys(),
          base: {
            circleTrack: skin("ringTrack"),
            circleRange: skin("ringRange"),
          },
        },
        actionBar: {
          slots: actionBarAnatomy.keys(),
          base: {
            content: skin("actionBar"),
            separator: skin("actionBarRule"),
          },
        },
        card: {
          slots: cardAnatomy.keys(),
          base: { root: { borderRadius: "surface" } },
          variants: {
            variant: {
              // A section card (components/Board): the outline card, and a
              // skin's panel, tab and pane in its slots. A variant of its
              // own, so that no tile — an outline card too — takes them.
              panel: {
                // The section cards' colour, edge and shade (lib/
                // floatingSurface's SURFACE_SHADOW): here rather than as
                // Board's props, which would lie over a skin's (a style prop
                // outranks every recipe).
                root: {
                  bg: "bg.surface",
                  borderWidth: "1px",
                  borderColor: "border.surface",
                  boxShadow: "surface",
                  ...skin("card"),
                },
                header: skin("cardHeader"),
                title: skin("cardTitle"),
                body: skin("cardBody"),
              },
            },
          },
        },
        // An Alert as a card of its own (Home's weather alerts): a card's
        // padding, corners, edge and shade. And a skin's Alert, every one of
        // them a row (lib/skins): in the variant every one wears, since a
        // recipe's base lies under its variants.
        alert: {
          slots: alertAnatomy.keys(),
          variants: {
            variant: {
              subtle: {
                root: skin("alert"),
                content: skin("alertContent"),
                title: skin("alertTitle"),
                description: skin("alertDescription"),
                indicator: skin("alertIndicator"),
              },
            },
            card: {
              true: {
                root: {
                  // `lg` is named too, or the recipe's own `lg` size would
                  // win there.
                  px: { base: "3", md: "6", lg: "6" },
                  py: { base: "3", md: "6", lg: "6" },
                  borderRadius: "surface",
                  borderWidth: "1px",
                  borderColor: "colorPalette.muted",
                  boxShadow: "surface",
                },
              },
            },
          },
        },
        segmentGroup: {
          slots: segmentGroupAnatomy.keys(),
          base: {
            root: {
              "--segment-radius": "radii.sm",
              "--segment-indicator-bg": "colors.knob",
              // Where the cards are glass (Apple Home, 0.189.1), iOS's: a
              // capsule of the fill with no shade inside it, the chosen
              // segment a capsule too (`knob`).
              ...GLASS_SEGMENTS,
              ...skin("segmentRoot"),
            },
            item: { ...UNFACED_PRESS, ...skin("segmentItem") },
            indicator: skin("segmentIndicator"),
          },
        },
        // A slider where the cards are glass (Apple Home, 0.189.1) is
        // iOS's: its track the fill with no shade inside it, its thumb a
        // white disc with a shadow under it and no ring. As Chakra draws it
        // everywhere else.
        slider: {
          slots: sliderAnatomy.keys(),
          base: {
            track: {
              ...onGlass({ bg: "bg.muted", boxShadow: "none" }),
              ...skin("sliderTrack"),
            },
            range: skin("sliderRange"),
            thumb: {
              ...onGlass({
                bg: "white",
                borderWidth: "0",
                boxShadow: GLASS_THUMB_SHADOW,
                _disabled: { bg: "gray.400" },
              }),
              ...skin("sliderThumb"),
            },
            marker: skin("sliderMarker"),
            markerIndicator: skin("sliderMarkerTick"),
          },
        },
        // A skin's switch and tooltip (lib/skins); Chakra's own elsewhere.
        switch: {
          slots: switchAnatomy.keys(),
          base: {
            control: skin("switchControl"),
            thumb: skin("switchThumb"),
          },
        },
        tooltip: {
          slots: tooltipAnatomy.keys(),
          base: { content: skin("tooltip") },
        },
        // Both navs' entries are tabs too.
        tabs: {
          slots: tabsAnatomy.keys(),
          base: {
            list: skin("tabList"),
            trigger: { ...UNFACED_PRESS, ...skin("tab") },
          },
        },
        progress: {
          slots: progressAnatomy.keys(),
          base: {
            root: { colorPalette: "brand" },
            track: skin("progressTrack"),
            range: { borderRadius: "full", ...skin("progressRange") },
          },
          defaultVariants: { shape: "full" },
        },
        // A skin's modals, menus and status dots (lib/skins' parts); Chakra's
        // own elsewhere.
        dialog: {
          slots: dialogAnatomy.keys(),
          base: {
            ...MODAL_SLOTS,
            content: { borderRadius: "overlay", ...MODAL_SLOTS.content },
          },
        },
        drawer: { slots: drawerAnatomy.keys(), base: MODAL_SLOTS },
        popover: {
          slots: popoverAnatomy.keys(),
          base: {
            content: { borderRadius: "overlay", ...skin("menu") },
            body: skin("menuFacts"),
          },
        },
        menu: {
          slots: menuAnatomy.keys(),
          base: { content: skin("menu"), item: skin("menuRow") },
        },
        status: {
          slots: statusAnatomy.keys(),
          base: { indicator: skin("statusLamp") },
        },
        toast: {
          slots: toastAnatomy.keys(),
          base: {
            title: skin("toastText"),
            description: skin("toastText"),
            indicator: skin("toastIndicator"),
            closeTrigger: skin("toastClose"),
            root: {
              borderWidth: "1px",
              borderColor: "border",
              boxShadow: "lg",
              ...skin("toast"),
              ...Object.fromEntries(
                (
                  [
                    ["warning", "orange"],
                    ["success", "green"],
                    ["error", "red"],
                  ] as const
                ).map(([type, palette]) => [
                  `&[data-type=${type}]`,
                  {
                    bg: "bg.panel",
                    color: "fg",
                    borderColor: `${palette}.solid`,
                    "--toast-trigger-bg": "colors.bg.muted",
                    "--toast-border-color": "colors.border",
                  },
                ]),
              ),
            },
          },
        },
      },
    },
  }),
);

/**
 * The dashboard's Auto / Device / Bright / Dark preference (lib/themeMode.ts —
 * the daylight window, the system's setting and the socket sync) picks
 * Chakra's own light or dark mode; the palette is on <html> (see above).
 * next-themes leaves `color-scheme` to lib/themeMode: its plain `light` let
 * Android's WebView darken a Bright page (0.163.2).
 */
export function Provider({ children }: { children: React.ReactNode }) {
  const { effectiveMode } = useThemeMode();
  return (
    <ChakraProvider value={system}>
      <ColorModeProvider
        forcedTheme={effectiveMode === "bright" ? "light" : "dark"}
        enableColorScheme={false}
      >
        {children}
      </ColorModeProvider>
    </ChakraProvider>
  );
}
