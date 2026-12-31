import { useContext, useState } from "react";
import {
  Box,
  Card,
  chakra,
  Collapsible,
  Flex,
  IconButton,
  Stack,
} from "@chakra-ui/react";
import { IoClose } from "react-icons/io5";
import { LuChevronDown } from "react-icons/lu";
import { BoardFrame } from "../lib/boardFrame";
import * as Modal from "./Modal";
import { CARD_TILE_CORNER, DARK_RAISED } from "../lib/floatingSurface";
import { pressable } from "../lib/press";
import { skin } from "../lib/skins";
import { SectionTitle } from "./SectionTitle/SectionTitle";
import { Well } from "./Well";

const STORAGE_PREFIX = "board-collapsed:";

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function readOpen(key: string | undefined, fallback: boolean): boolean {
  if (!key) return fallback;
  try {
    const v = localStorage.getItem(key);
    if (v === "1") return false;
    if (v === "0") return true;
  } catch {
    // ignore
  }
  return fallback;
}

function writeOpen(key: string | undefined, open: boolean) {
  if (!key) return;
  try {
    localStorage.setItem(key, open ? "0" : "1");
  } catch {
    // ignore
  }
}

/**
 * A section card: Chakra's Card, optionally collapsible.
 *
 * A collapsible board is a Collapsible whose trigger is the card header.
 * Collapse state persists per board in localStorage under
 * `board-collapsed:<key>`.
 *
 * A card that isn't collapsible can be one big button instead (`onClick`,
 * named for screen readers by `label`): the whole card is the tap target, and
 * Enter or Space presses it from the keyboard.
 *
 * An `action` sits at the right of the header, before the chevron. It can't
 * live inside the trigger (a button in a button), so the trigger wraps only
 * the title and stretches an ::after over the whole header; the action is
 * raised above that, and a tap anywhere else in the header still toggles.
 *
 * Below Chakra's md breakpoint (768px, a phone) the card is size sm, and its
 * padding and header-to-body gap drop further, from sm's spacing.4 to
 * spacing.3, to give a phone's narrow column more room (spacing.6 above md).
 *
 * Every card has the theme's `surface` corners (set on the Card recipe, and
 * shared with the floating side rail); tiles inside a card use the smaller
 * `sm`, so none is rounder than its card: concentric with it, as an inset
 * outline is — the card's radius less the gap, which here is always `sm`
 * (0.145.4; corners.spec checks every page). A thermostat's or fan's tile
 * takes the card's `--tile-corner` instead (0.188.5): concentric to the
 * pixel, which is rounder than `sm` only in Apple Home on a phone.
 *
 * Its 1px edge is the theme's `border.surface` (gray.700 in dark mode), the
 * same as the floating navs'.
 *
 * Its colour is the theme's `bg.surface`: #1C1C1E in dark mode (iOS's
 * grouped-cell grey, since 0.71; #23242b before) rather than the Card's
 * `bg.panel` (gray.950), which on the frame's matte NXTPAPER screen sat so
 * close to the page that the cards disappeared. That's a hair under gray.800,
 * which is what Chakra's `bg.emphasized`, `border` and the gray palette's
 * `muted` / `border` are in dark mode, so inside the card those step up one
 * shade (DARK_RAISED) —
 * otherwise skeleton bars, switch tracks, outline buttons and field borders
 * vanish into it. Rows and tiles inside a card stay `bg.muted` / `bg.panel`
 * and read as wells.
 *
 * Inside a modal (lib/boardFrame: a /home card opened out, 0.171.0) it is
 * not a card but that modal's parts: a header of its title and action, with
 * the close button, over a body of its contents — always whole, whatever its
 * collapse.
 *
 * And in a detail panel (lib/boardFrame's `"panel"`, 0.176.0: the Energy
 * page's cards in the Home card's drawer) it is one of the panel's sections:
 * its title and action in a row, over a `Well` holding its contents — what
 * the Weather sheet's sections are, so a page's card and a sheet's section
 * are one component. Whole too, whatever its collapse, and as tall as its
 * contents: `fill` is a page's.
 */
export const Board = ({
  children,
  onClick,
  label,
  title,
  action,
  collapsible = false,
  defaultOpen = true,
  storageKey,
  span,
  fill = false,
  bg,
  listPane = false,
}: {
  children: React.ReactNode;
  /** Makes a non-collapsible card a button. */
  onClick?: () => void;
  /** What pressing the card does, e.g. "Open the weather page". */
  label?: string;
  title?: React.ReactNode;
  /** A control at the right of the header, e.g. a button. */
  action?: React.ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  storageKey?: string;
  /** Span both columns of the home bento grid. Ignored outside a grid. */
  span?: 1 | 2;
  /**
   * Take the remaining height of a flex-column page and let the content scroll
   * or size inside it — used by the pages built around a chart or a long list.
   */
  fill?: boolean;
  /**
   * The card's colour in place of `bg.surface`, e.g. the page's own `bg` for
   * the framed clock. DARK_RAISED is for `bg.surface`, so it's dropped.
   */
  bg?: string;
  /** The body is a list, which a skin may draw as paper. */
  listPane?: boolean;
}) => {
  const paneKind = listPane ? { "data-list-pane": "" } : undefined;
  const frame = useContext(BoardFrame);
  const persistKey = collapsible
    ? storageKey || (typeof title === "string" ? slugify(title) : undefined)
    : undefined;
  const fullKey = persistKey ? `${STORAGE_PREFIX}${persistKey}` : undefined;
  const [open, setOpen] = useState(() => readOpen(fullKey, defaultOpen));

  const titleNode =
    typeof title === "string" ? (
      <Card.Title data-card-title="">{title}</Card.Title>
    ) : (
      title
    );

  const actionNode =
    action != null && action !== false ? (
      <Box position="relative" zIndex="1" flexShrink={0}>
        {action}
      </Box>
    ) : null;

  const clickable = onClick != null && !collapsible;

  if (frame === "modal")
    return (
      <>
        <Modal.Header alignItems="center" gap="3">
          <Box flex="1" minW="0">
            {typeof title === "string" ? (
              <Modal.Title>{title}</Modal.Title>
            ) : (
              title
            )}
          </Box>
          {actionNode}
          <Modal.CloseTrigger asChild inRow>
            <IconButton aria-label="Close" variant="subtle" size="xs">
              <IoClose />
            </IconButton>
          </Modal.CloseTrigger>
        </Modal.Header>
        {children != null && children !== false && (
          <Modal.Body>
            {/* A card's own contents, on a skin's pane as in the card. */}
            <Box css={skin("cardBody")} data-board-pane="" {...paneKind}>
              {children}
            </Box>
          </Modal.Body>
        )}
      </>
    );

  const hasBody = children != null && children !== false;

  if (frame === "panel")
    return (
      <Stack gap="3" minW="0" data-board-panel="">
        {title != null && (
          <Flex align="center" gap="3" css={skin("cardHeader")}>
            <Box flex="1" minW="0">
              {typeof title === "string" ? (
                <SectionTitle>{title}</SectionTitle>
              ) : (
                title
              )}
            </Box>
            {actionNode}
          </Flex>
        )}
        {hasBody && (
          <Well css={skin("cardBody")} {...paneKind}>
            <Card.Body>{children}</Card.Body>
          </Well>
        )}
      </Stack>
    );

  const body = hasBody ? (
    <Card.Body
      flex={fill ? "1" : undefined}
      minH={fill ? "0" : undefined}
      {...paneKind}
    >
      {children}
    </Card.Body>
  ) : null;

  return (
    <Card.Root
      // The theme's card with a skin's panel, tab and pane in its slots
      // (provider.tsx; the cast, as Chakra's typing knows only its own).
      variant={"panel" as "outline"}
      size={{ base: "sm", md: "md" }}
      bg={bg}
      css={{
        _dark: bg ? undefined : DARK_RAISED,
        "--card-padding": { mdDown: "spacing.3" },
        // The corner a thermostat's or fan's tile takes to lie concentric
        // in this card (lib/floatingSurface's CARD_TILE_CORNER): worked out
        // here, where the padding is the card's.
        "--tile-corner": CARD_TILE_CORNER,
        // One big button goes in as one (lib/press), a little: it is large.
        ...(clickable && pressable("card", { shade: false })),
      }}
      minW="0"
      flex={fill ? "1" : undefined}
      minH={fill ? "0" : undefined}
      gridColumn={span === 2 ? "1 / -1" : undefined}
      onClick={clickable ? onClick : undefined}
      cursor={clickable ? "pointer" : undefined}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      aria-label={clickable ? label : undefined}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      _focusVisible={
        clickable
          ? {
              outline: "2px solid",
              outlineColor: "colorPalette.focusRing",
              outlineOffset: "2px",
            }
          : undefined
      }
    >
      {collapsible ? (
        <Collapsible.Root
          open={open}
          onOpenChange={(e) => {
            setOpen(e.open);
            writeOpen(fullKey, e.open);
          }}
        >
          <Card.Header
            position="relative"
            flexDirection="row"
            alignItems="center"
            gap="3"
            // Collapsed, the header is the whole card.
            pb={open ? undefined : "var(--card-padding)"}
          >
            <Collapsible.Trigger asChild>
              <chakra.button
                type="button"
                flex="1"
                minW="0"
                textAlign="start"
                cursor="pointer"
                // Stretched over the header — which an iPhone's haptic
                // label must be too (lib/haptics's STRETCHED).
                data-stretched=""
                _after={{ content: '""', position: "absolute", inset: "0" }}
                // The ring goes round the whole header, like the tap target.
                _focusVisible={{
                  outline: "none",
                  _after: {
                    outline: "2px solid",
                    outlineColor: "colorPalette.focusRing",
                    outlineOffset: "-2px",
                    borderRadius: "surface",
                  },
                }}
              >
                {titleNode}
              </chakra.button>
            </Collapsible.Trigger>
            {actionNode}
            <Collapsible.Indicator
              color="fg.muted"
              transition="transform 0.2s"
              _closed={{ transform: "rotate(-90deg)" }}
              // The header's tap, not its own: turned (collapsed) it paints
              // over the trigger's stretch, and a tap on the arrow itself
              // opened nothing (until 0.170.0).
              pointerEvents="none"
            >
              <LuChevronDown />
            </Collapsible.Indicator>
          </Card.Header>
          <Collapsible.Content>{body}</Collapsible.Content>
        </Collapsible.Root>
      ) : (
        <>
          {title != null && (
            <Card.Header
              flexDirection="row"
              alignItems="center"
              // A title-only card (a page header) is all header.
              pb={hasBody ? undefined : "var(--card-padding)"}
            >
              <Box flex="1" minW="0">
                {titleNode}
              </Box>
              {actionNode}
            </Card.Header>
          )}
          {body}
        </>
      )}
    </Card.Root>
  );
};
