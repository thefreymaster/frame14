// The navs' floating surface (frosted, NAV_SURFACE), its entries' corners,
// and the dark-mode shades for anything sitting on the cards' `bg.surface`.

import { keyframes } from "@emotion/react";
import { GLASS_PALETTES, onGlass } from "./themePalettes";

/** Space between a floating surface's edge and its entries. */
export const NAV_PAD = "0.375rem";

/**
 * The drop shadow of a floating surface — and, since 0.126, of every card
 * (Board, and the framed Photos on a desktop): the user asked for the cards
 * to have the same shade as the side navigation. The theme's `surface`
 * shadow: Chakra's `lg`, none in Apple Home, whose cards and navs are
 * glass over the wallpaper, and a skin's own.
 */
export const SURFACE_SHADOW = "surface";

/**
 * A tile's face and its outline's width: the theme's `emboss.tile` colour
 * (the panel's, glass in Apple Home) and `edge` border width (1px, none in
 * Apple Home), so no tile need name the palette.
 */
export const TILE_FACE = "emboss.tile";
export const TILE_EDGE = "edge";
/** That edge's width in a calc(): what a ring leaves for its inset shadow. */
export const TILE_EDGE_WIDTH = "var(--chakra-border-widths-edge)";

/**
 * The corner a tile takes to lie concentric in its card (0.188.5, the user:
 * "like a 3d print where the outer is a higher number … the thermostat card
 * should use a higher level"): the card's `surface` less its 1px outline
 * (Chakra's outline Card) and its padding, so the gap is as wide round the
 * corner as along the sides — never under `sm`. Worked out on the card
 * (Board's `--tile-corner`), where `--card-padding` is the card's own: a
 * tile that is a Card itself sets one of its own. In Apple Home on a phone
 * that is 2rem less 1px and 0.75rem, 19px, where `sm` was 16; everywhere
 * else it comes to the floor, `sm` — the other palettes' cards are less
 * round than their padding, and Apple Home's above a phone (1.5rem) too.
 */
export const CARD_TILE_CORNER =
  "max(var(--chakra-radii-sm), calc(var(--chakra-radii-surface) - 1px - var(--card-padding)))";
/** A tile's corner where it takes its card's (lib/hvac's tileRing): `sm` outside a card. */
export const TILE_CORNER = "var(--tile-corner, var(--chakra-radii-sm))";

/**
 * A tile that is read rather than pressed (an Unraid container or VM, a
 * signed-in device's row): an outlined card of the theme's `emboss.well`
 * colour (the panel's, glass in Apple Home), with no outline there
 * (TILE_EDGE).
 */
export const TILE_WELL = {
  bg: "emboss.well",
  borderWidth: TILE_EDGE,
} as const;

/** How long a tile's ring takes to come and go. */
export const TILE_RING_MS = "400ms";

/**
 * A tile that is on, where the theme draws one so (Apple Home, 0.188.0: a
 * white tile, its words dark, as the Home app's): the theme's `lit` tokens,
 * which are a tile's own colours in every other palette, so no tile names
 * the palette. LIT_FACE is an on thermostat's or fan's face (lib/hvac's
 * tileRing: a tile's own face elsewhere); LIT_MIX is what a lit light's
 * colour is mixed over (LightControl: `emboss.face` elsewhere, clear);
 * LIT_INK, spread on the tile, its words —
 * the colour they inherit and the `fg` / `fg.muted` those that name one
 * read (the page's own elsewhere, so a no-op).
 */
export const LIT_FACE = "lit.face";
export const LIT_MIX = "var(--chakra-colors-lit-mix)";
export const LIT_INK = {
  color: "lit.fg",
  "--chakra-colors-fg": "colors.lit.fg",
  "--chakra-colors-fg-muted": "colors.lit.muted",
} as const;

/**
 * A tile's icon where tiles are drawn as the Home app's (Apple Home, 0.188.0,
 * the user's screenshot of it): in a round well a step off the tile
 * (`lit.well`), its glyph in the colour of its kind (`kind`: a light's
 * yellow) — and, when the thing is on, the well in its own colour (`on`)
 * with the glyph white. For the icon's own box, whose child (the glyph, or a
 * spinner) it sizes; nothing at all in any other palette, where the glyph
 * stands alone (no badge round a light's bulb: 0.139).
 */
export function iconWell(on: string | null, kind: string) {
  return onGlass({
    boxSize: "10",
    rounded: "full",
    bg: on ?? "lit.well",
    color: on ? "white" : kind,
    "& > *": { boxSize: "6" },
  });
}

/**
 * A tile's name where tiles are drawn as the Home app's: bolder, as its
 * accessories' names are. The tile's own weight elsewhere.
 */
export const TILE_NAME = onGlass({ fontWeight: "semibold" });

/**
 * A tile that is a capsule where tiles are drawn as the Home app's (a
 * scene's, as its scenes' are).
 */
export const TILE_CAPSULE = onGlass({
  borderRadius: "full",
});

/** The face and edge of a tile with no ring (a light's, a scene's), to spread on it. */
export const TILE_SURFACE = {
  bg: TILE_FACE,
  borderWidth: TILE_EDGE,
} as const;

/**
 * The cards' colour (the theme's `bg.surface`) and corners (the theme's
 * `surface` radius), set apart from a card passing beneath by a border and
 * shadow. Spread onto a Box; the caller places it.
 */
export const FLOATING_SURFACE = {
  position: "fixed",
  bg: "bg.surface",
  borderWidth: "1px",
  borderColor: "border.surface",
  rounded: "surface",
  shadow: SURFACE_SHADOW,
  zIndex: "sticky",
  p: NAV_PAD,
} as const;

/**
 * How far the navs blur what passes beneath them. The user chose 8px from a
 * sheet of 0 / 8 / 16 / 24 / 40: a card's shapes still read through it.
 */
export const NAV_BLUR = "8px";

/**
 * How much of its own colour a frosted surface keeps over that blur, in
 * percent.
 */
export const NAV_SURFACE_TINT = 72;

const FROST_FILTER = `blur(${NAV_BLUR}) saturate(1.8)`;

/**
 * The frost itself: a NAV_BLUR blur of what passes beneath, a little more
 * saturated, under a colour at NAV_SURFACE_TINT — iOS's classic bar material,
 * not Liquid Glass (no refraction, no highlight). Spread onto a Box with such
 * a colour: the navs (NAV_SURFACE, the cards' colour) and the header
 * (StatusBanner, the page's).
 */
export const FROST = {
  backdropFilter: FROST_FILTER,
  // Older WebKit knows only the prefixed property.
  css: { WebkitBackdropFilter: FROST_FILTER },
} as const;

/**
 * How far what floats over the page where the cards are glass (Apple Home) —
 * a menu, a modal — blurs what is under it: three times the navs', so the
 * words under a menu are a wash of colour, as under iOS's, not text to read
 * through it.
 */
export const FLOAT_BLUR = "24px";
const FLOAT_FILTER = `blur(${FLOAT_BLUR}) saturate(1.8)`;
const FLOAT_FROSTED = {
  backdropFilter: FLOAT_FILTER,
  WebkitBackdropFilter: FLOAT_FILTER,
} as const;

/**
 * A modal's sheet, dialog or side panel where the cards are glass (Apple
 * Home, 0.189.1): `bg.float`, frosted, so the wallpaper's colour comes
 * through it as through the cards. Frosted only where the page behind a
 * modal is blurred (`<html data-backdrop-blur>`, which no Android browser
 * has: a sheet's backdrop-filter recomputed on every frame of its slide is
 * what made the frame's drawers lag, see components/Modal); there it is the
 * same glass laid over the page's own colour, opaque. For the modal's
 * `css`; nothing in any other palette, where it is Chakra's `bg.panel`.
 */
export const FLOAT_SHEET = Object.fromEntries(
  GLASS_PALETTES.flatMap((p) => [
    [`html[data-palette=${p}][data-backdrop-blur] &`, { bg: "bg.float", ...FLOAT_FROSTED }],
    [
      `html[data-palette=${p}]:not([data-backdrop-blur]) &`,
      {
        bgColor: "bg",
        backgroundImage:
          "linear-gradient(var(--chakra-colors-bg-float), var(--chakra-colors-bg-float))",
      },
    ],
  ]),
);

/**
 * The navs' surface: FLOATING_SURFACE made frosted — the cards' colour at
 * NAV_SURFACE_TINT over FROST, so the page scrolling beneath shows through
 * and the colour stays the cards'. The lights strip keeps the opaque surface.
 *
 * The cards' shadow with it, in every palette.
 */
export const NAV_SURFACE = {
  ...FLOATING_SURFACE,
  bg: `bg.surface/${NAV_SURFACE_TINT}`,
  ...FROST,
} as const;

/**
 * Corner radius of an entry on a floating surface (the navs' entries, the
 * lights strip's buttons): the surface's (the theme's `surface`, the cards'
 * too), less the border and padding between them, so the two corners share a
 * centre — an inner outline offset from the outer one, as a slicer offsets a
 * print's walls. An equal radius would look fatter than the corner around it.
 */
export const ENTRY_RADIUS = `calc(var(--chakra-radii-surface) - 1px - ${NAV_PAD})`;

/**
 * Chakra's dark-mode shades that equal gray.800 — a hair above the cards' and
 * these surfaces' `bg.surface` (the palette's card) — one step up for everything on them,
 * so skeleton bars, switch tracks, outline buttons and borders don't vanish.
 * Apply under `_dark` (see Board).
 */
export const DARK_RAISED = {
  "--chakra-colors-bg-emphasized": "colors.gray.700",
  "--chakra-colors-border": "colors.gray.700",
  "--chakra-colors-border-emphasized": "colors.gray.600",
  "--chakra-colors-gray-muted": "colors.gray.700",
  "--chakra-colors-gray-border": "colors.gray.700",
  "--chakra-colors-gray-emphasized": "colors.gray.600",
  "--chakra-colors-color-palette-muted": "colors.gray.700",
  "--chakra-colors-color-palette-border": "colors.gray.700",
  "--chakra-colors-color-palette-emphasized": "colors.gray.600",
};

/**
 * A row of a menu where the cards are glass (Apple Home), as the Home app's
 * (0.189.2, read off the user's screenshot of it): 36pt from one to the
 * next, its words — and an icon before them — 29pt in from the menu's edge,
 * the lines between sections (components/MenuRule) 24pt in.
 */
export const MENU_ROW_H = "2.25rem";
/** Where a glass menu's rows' words begin, from the menu's outer edge. */
export const MENU_TEXT_INSET = "1.8125rem";
/** Where its rules begin, from the same edge. */
export const MENU_RULE_INSET = "1.5rem";
/** A glass menu's width at least: the Home app's, about 250pt. */
export const MENU_MIN_W = "15.5rem";

/**
 * Where a menu where the cards are glass (Apple Home) starts from as it
 * opens and ends at as it closes: this share of its size, about the side
 * of the button that opened it (`--transform-origin`, the positioner's).
 */
export const MENU_FROM = 0.6;
/** How long a glass palette's menu takes to grow out of its button. */
export const MENU_OPEN_MS = 380;
/** How long it takes to go back into it: quicker, as iOS's does. */
export const MENU_CLOSE_MS = 180;
// A spring a little past full size and back, as iOS's menus land.
const MENU_SPRING = "cubic-bezier(0.3, 1.3, 0.5, 1)";
const menuOpen = keyframes`from { scale: ${MENU_FROM}; opacity: 0; } to { scale: 1; opacity: 1; }`;
const menuClose = keyframes`from { scale: 1; opacity: 1; } to { scale: ${MENU_FROM}; opacity: 0; }`;

/**
 * A menu's surface — the header's small menus (HeaderMenu) and the bar's
 * More (NavMoreMenu) — spread as props onto its Content: the cards'
 * colour, edge and corners (`bg.menu`, which is `bg.surface` but where the
 * cards are glass), dark mode's raised shades for what is on it, and the
 * `menu` shadow, Chakra's `lg` as a menu's recipe has it.
 *
 * Where the cards are glass (Apple Home) it is iOS 26's menu (0.189.2, the
 * user, of the More menu: "Menus need to be Apple home ified", then a
 * screenshot of the Home app's own, "Only in the Apple home theme"): its
 * glass (`bg.menu`, by night a mid grey lighter than a sheet's, as the Home
 * app's), frosted — a menu is small, as the navs' strips are, so on Android
 * too (Modal's rule is for a full-screen blur) —, its muted words
 * `menu.muted` (lighter by night, to read on that glass), the `menu`
 * shadow there a line of light inside its top edge, the glass's rim, and a
 * soft shade cast wide in place of `lg`'s dark halo close round it; and it
 * grows out of the button that opened it, from MENU_FROM of its size on a
 * spring, and goes back into it as it closes — scale and opacity alone, a
 * fade alone under reduced motion. Nothing of that in any other palette,
 * where `bg.float` is the cards' own opaque colour and the menu comes and
 * goes as Chakra's recipe has it.
 *
 * `origin` is the point it grows out of: by default the positioner's
 * (`--transform-origin`, the side of the button it hangs from), but a menu
 * hung from something larger than its button says where the button is.
 */
export const menuSurface = (origin = "var(--transform-origin)") => ({
  bg: "bg.menu",
  borderWidth: "1px",
  borderColor: "border.surface",
  rounded: "surface",
  shadow: "menu",
  css: {
    _dark: DARK_RAISED,
    ...onGlass({
      ...FLOAT_FROSTED,
      "--chakra-colors-fg-muted": "colors.menu.muted",
      transformOrigin: origin,
      _open: {
        animationName: `${menuOpen}`,
        animationDuration: `${MENU_OPEN_MS}ms`,
        animationTimingFunction: MENU_SPRING,
      },
      _closed: {
        animationName: `${menuClose}`,
        animationDuration: `${MENU_CLOSE_MS}ms`,
        animationTimingFunction: "ease-in",
      },
      _motionReduce: {
        _open: { animationName: "fade-in" },
        _closed: { animationName: "fade-out" },
      },
    }),
  },
});
