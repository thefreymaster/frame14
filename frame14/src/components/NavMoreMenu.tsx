import { Fragment } from "react";
import {
  chakra,
  Menu,
  Portal,
  useTabsStyles,
  type SystemStyleObject,
} from "@chakra-ui/react";
import { IoEllipsisHorizontal } from "react-icons/io5";
import { SETTINGS_PATH, type NavItem } from "../lib/navItems";
import {
  ENTRY_RADIUS,
  MENU_MIN_W,
  MENU_ROW_H,
  MENU_RULE_INSET,
  MENU_TEXT_INSET,
  menuSurface,
  NAV_PAD,
} from "../lib/floatingSurface";
import { onGlass } from "../lib/themePalettes";
import { MenuRule } from "./MenuRule";

// The menu where the cards are glass (Apple Home, 0.189.2), as the Home
// app's own: the Home app's width, and a little room above the first row and
// below the last.
const GLASS_MENU = onGlass({
  minW: MENU_MIN_W,
  py: "0.5rem",
  "& [data-menu-rule]": { mx: `calc(${MENU_RULE_INSET} - 1px - ${NAV_PAD})` },
});

// Its surface, grown out of More: the bar's trailing end, where the menu's
// right edge is (its anchor is the whole bar, whose middle the positioner's
// origin would be).
const { css: SURFACE_CSS, ...SURFACE } = menuSurface("right bottom");

// A row there: 36pt to the next, its words — and the icon before them — as
// far in as the Home app's, at the regular weight, and under a pointer or a
// finger the fill (`bg.muted`, iOS's) — the selected row's pill — in place
// of Chakra's opaque grey.
const GLASS_ROW = onGlass({
  minH: MENU_ROW_H,
  px: `calc(${MENU_TEXT_INSET} - 1px - ${NAV_PAD})`,
  fontWeight: "normal",
  _highlighted: { bg: "bg.muted" },
});

/**
 * The portrait bar's More, for a nav longer than the bar holds: an entry like
 * the others (dots over "More"), selected while the view on screen is one of
 * its own, that opens the rest of the nav as a menu over the bar's trailing
 * end, as the iPhone's Home Assistant dashboard does. The menu is the bar's
 * surface (colour, edge, corners, padding), a gap above it and its right edge
 * on the bar's (at least the theme's `xs` from the bar and the screen's edge
 * where the bar is flush to them, on an iPhone); its rows have the entries'
 * concentric corners, and the view on
 * screen is bright against the others' muted grey, as the bar's selected
 * entry is (no fill) — the bar's own `nav` colours, so in Apple Home the
 * rows are white and the view on screen orange on a pill, and the menu a
 * frosted glass (0.189.1) — and there the Home app's menu (0.189.2, the
 * user: "Menus need to be Apple home ified", with a screenshot of the Home
 * app's own): menuSurface's glass, rim, soft shade and growing out of More,
 * the Home app's width and margins, its rows at the regular weight with the
 * fill under a finger, and Settings, where it ends the list, a section of its
 * own under a rule (MenuRule) — nothing of that in any other palette.
 *
 * It sits in the bar's Tabs list but isn't a tab (a tab can't also be a menu's
 * trigger), so it takes the tabs' own styles from the list's context.
 */
export function NavMoreMenu({
  items,
  activeView,
  onSelect,
  bar,
  entryCss,
}: {
  items: NavItem[];
  activeView: string;
  onSelect: (path: string) => void;
  /** The bar, which the menu lines up with. */
  bar: React.RefObject<HTMLElement | null>;
  /** The bar entries' styles on top of the tabs', so More looks like one. */
  entryCss: SystemStyleObject[];
}) {
  const tabs = useTabsStyles();
  const current = items.some((i) => i.path === activeView);

  return (
    <Menu.Root
      positioning={{
        placement: "top-end",
        gutter: 0,
        flip: false,
        // Its right edge is meant to be on the bar's, closer to the screen's
        // edge than the default keep-off would allow on a phone.
        overflowPadding: 0,
        // The bar's box, raised by its gap from the screen's side, which in
        // portrait is also its gap from the bottom: the menu sits one gap
        // above the bar, as the bar sits one gap above the screen's edge.
        // Where the bar is flush to the screen (an iPhone) the gap is the
        // theme's `xs` instead, above the bar and in from the screen's edge.
        getAnchorElement: () => {
          const el = bar.current;
          if (!el) return null;
          return {
            contextElement: el,
            getBoundingClientRect: () => {
              const r = el.getBoundingClientRect();
              const xs =
                0.25 *
                parseFloat(getComputedStyle(document.documentElement).fontSize);
              const gap = Math.max(r.left, xs);
              return new DOMRect(
                r.left,
                r.top - gap,
                r.width - Math.max(0, xs - r.left),
                r.height + gap,
              );
            },
          };
        },
      }}
      onSelect={(e) => onSelect(e.value)}
    >
      <Menu.Trigger asChild>
        <chakra.button
          type="button"
          css={[tabs.trigger, ...entryCss]}
          data-selected={current ? "" : undefined}
        >
          <IoEllipsisHorizontal />
          <span data-nav-label="">More</span>
        </chakra.button>
      </Menu.Trigger>
      <Portal>
        <Menu.Positioner>
          <Menu.Content
            minW="12rem"
            p={NAV_PAD}
            // The cards' colour, but what floats over the page must hide it:
            // where the cards are glass (Apple Home), the Home app's menu.
            {...SURFACE}
            css={[SURFACE_CSS, GLASS_MENU]}
          >
            {items.map((item, i) => {
              const active = item.path === activeView;
              const Icon = active ? item.activeIcon : item.icon;
              // Settings ending the list is a section of its own, as the Home
              // app's Home Settings is (a rule only where it draws one).
              const own =
                item.path === SETTINGS_PATH && i > 0 && i === items.length - 1;
              return (
                <Fragment key={item.path}>
                  {own && <MenuRule />}
                  <Menu.Item
                    value={item.path}
                    data-selected={active ? "" : undefined}
                    // A 2.75rem row: 44pt on a phone, Apple's smallest target.
                    minH="11"
                    px="3"
                    gap="3"
                    rounded={ENTRY_RADIUS}
                    textStyle="md"
                    fontWeight="medium"
                    // The bar's entries' words (the theme's `nav` colours):
                    // the others muted and the view on screen the page's own,
                    // with no fill — and where the bar is the Home app's
                    // (Apple Home, 0.189.1), white and its orange on a pill.
                    color="nav.idle"
                    _icon={{ boxSize: "5" }}
                    _selected={{ color: "nav.selected", bg: "nav.chosen" }}
                    css={GLASS_ROW}
                  >
                    <Icon />
                    {item.label}
                  </Menu.Item>
                </Fragment>
              );
            })}
          </Menu.Content>
        </Menu.Positioner>
      </Portal>
    </Menu.Root>
  );
}
