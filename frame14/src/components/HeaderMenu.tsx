import { useId, useState } from "react";
import {
  HStack,
  Icon,
  IconButton,
  Popover,
  Portal,
  Text,
} from "@chakra-ui/react";
import {
  ENTRY_RADIUS,
  MENU_ROW_H,
  MENU_RULE_INSET,
  MENU_TEXT_INSET,
  menuSurface,
  NAV_PAD,
} from "../lib/floatingSurface";
import { HEADER_ICON_SIZE, PAGE_GUTTER } from "../lib/navMetrics";
import { skin } from "../lib/skins";
import { onGlass } from "../lib/themePalettes";
import { MenuRule } from "./MenuRule";
import { Tooltip } from "./ui/tooltip";

// The menu where the cards are glass (Apple Home, 0.189.2), as the Home
// app's own (the user's screenshot of it): its words as far in from its edge
// as there, and in sections, a line between (components/MenuRule, a little
// less far in) — the title a row of its own, then the facts, then an action
// if the menu has one (`data-menu-action`, ConnectionMenu's Reload), drawn as
// a row of the menu: its icon and words where the others' begin, no face,
// the fill under a finger. The facts are an iOS list: a row's label in the
// page's words at its start and its value in the muted ones at its far end,
// at a size read at arm's length (DataList's `sm` rows are 12px on a phone).
// Elsewhere as DataList and the button draw them.
const ROW_PAD = `calc(${MENU_TEXT_INSET} - 1px - ${NAV_PAD})`;
const GLASS_BODY = onGlass({
  px: `calc(${MENU_TEXT_INSET} - 1px)`,
  py: "0.5rem",
  "& [data-menu-title]": { minH: MENU_ROW_H, mb: "0", textStyle: "md" },
  "& [data-menu-rule]": { mx: `calc(${MENU_RULE_INSET} - ${MENU_TEXT_INSET})` },
  "& .chakra-data-list__root": { gap: "0" },
  "& .chakra-data-list__item": { textStyle: "sm", minH: "2rem" },
  // The label as wide as its words (DataList holds it to 120px), so a long
  // value — an address — keeps to one line where it can.
  "& .chakra-data-list__itemLabel": {
    color: "fg",
    minW: "auto",
    flexShrink: 0,
  },
  "& .chakra-data-list__itemValue": {
    color: "fg.muted",
    justifyContent: "flex-end",
    textAlign: "end",
  },
  "& [data-menu-action]": {
    // Out to the menu's padding, as a More row is, so its fill under a
    // finger is a row's pill, concentric with the menu.
    width: `calc(100% + 2 * ${ROW_PAD})`,
    mx: `calc(-1 * ${ROW_PAD})`,
    px: ROW_PAD,
    mt: "0",
    h: MENU_ROW_H,
    justifyContent: "flex-start",
    gap: "3",
    bg: "transparent",
    color: "fg",
    fontWeight: "normal",
    textStyle: "md",
    rounded: ENTRY_RADIUS,
    "& svg": { w: "5", h: "5" },
    _hover: { bg: "bg.muted" },
  },
});

/** A turn of a glyph that turns (`turning`): unhurried, something at work. */
const TURN_SECONDS = 2;

/**
 * A header icon that opens a small menu of facts about what it shows (the
 * connection, a running appliance) on a tap: a stock Popover on the bar's
 * surface (the cards' colour, edge and corners, raised shades in dark mode),
 * headed by the icon and a title, then the rows the caller gives it (DataList
 * rows, a few of them: these menus are small and local). The icon is an
 * IconButton the mic's and the power button's size and shape (xs) but
 * `plain` — no fill, no highlight, the glyph at the header's icon size — so
 * every header button takes the same room and they sit evenly apart
 * (0.163.0, the user's ask); a focus ring when keyboard-focused. The menu
 * opens below it, its right edge on the icon's, so from the header's
 * right end it stays on screen. It mounts only while open, so a menu's own
 * polling (the connection's round trip) runs only then.
 *
 * Two things an icon may have besides (0.181.0, the install under way —
 * SoftwareInstallIndicator): a `tooltip`, what a pointer resting on it is
 * told (a touch only taps, and gets the menu), put away while the menu is
 * open so the two never lie over each other; and `turning`, the header's
 * glyph going round on Chakra's `spin` — a transform alone — and standing
 * still under reduced motion (`data-header-turning`). The menu's own copy
 * of the glyph stands still.
 *
 * Where the cards are glass (Apple Home) the menu is the Home app's
 * (0.189.2, the user: "Menus need to be Apple home ified", with a screenshot
 * of the Home app's own): menuSurface's glass, rim and soft shade, growing
 * out of its icon, and its title, its facts and an action in sections
 * (GLASS_BODY) — nothing of that in any other palette.
 */
export function HeaderMenu({
  icon,
  label,
  color,
  title = label,
  tooltip,
  turning = false,
  led = "ok",
  children,
  onOpenChange,
}: {
  /** The glyph, as the header shows it. */
  icon: React.ReactNode;
  /** What the icon means, for screen readers (and the title by default). */
  label: string;
  /** The icon's colour: the status colour it has in the header. */
  color?: string;
  title?: React.ReactNode;
  /** What a pointer resting on the icon is told. */
  tooltip?: string;
  /** The header's glyph goes round: something is under way. */
  turning?: boolean;
  /** Its lamp where a theme draws one: green, or red for something wrong. */
  led?: "ok" | "bad";
  children: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
}) {
  // The tooltip and the menu hang off one button, which each must know by
  // the same id (Chakra's way for a trigger of two things).
  const id = useId();
  const [open, setOpen] = useState(false);
  const [hinted, setHinted] = useState(false);
  const trigger = (
    <Popover.Trigger asChild>
      <IconButton
        aria-label={label}
        variant="plain"
        size="xs"
        flexShrink={0}
        color={color}
        css={skin("statusIcon")}
        data-led={led}
      >
        <Icon
          boxSize={HEADER_ICON_SIZE}
          animation={
            turning ? `spin ${TURN_SECONDS}s linear infinite` : undefined
          }
          _motionReduce={{ animation: "none" }}
          data-header-turning={turning ? "" : undefined}
        >
          {icon}
        </Icon>
      </IconButton>
    </Popover.Trigger>
  );
  return (
    <Popover.Root
      lazyMount
      unmountOnExit
      ids={tooltip ? { trigger: id } : undefined}
      positioning={{ placement: "bottom-end", gutter: 8 }}
      onOpenChange={(e) => {
        setOpen(e.open);
        onOpenChange?.(e.open);
      }}
    >
      {tooltip ? (
        <Tooltip
          ids={{ trigger: id }}
          content={tooltip}
          showArrow
          open={hinted && !open}
          onOpenChange={(e) => setHinted(e.open)}
        >
          {trigger}
        </Tooltip>
      ) : (
        trigger
      )}
      <Portal>
        <Popover.Positioner>
          <Popover.Content
            width="auto"
            minW="16rem"
            maxW={`calc(100vw - 2 * ${PAGE_GUTTER})`}
            // The cards' colour, but what floats over the page must hide it:
            // where the cards are glass (Apple Home), iOS 26's menu.
            {...menuSurface()}
          >
            <Popover.Body p="3" css={GLASS_BODY}>
              <HStack gap="2" mb="2" color={color} data-menu-title="">
                <Icon boxSize={HEADER_ICON_SIZE}>{icon}</Icon>
                <Text fontWeight="semibold" color="fg">
                  {title}
                </Text>
              </HStack>
              <MenuRule />
              {children}
            </Popover.Body>
          </Popover.Content>
        </Popover.Positioner>
      </Portal>
    </Popover.Root>
  );
}
