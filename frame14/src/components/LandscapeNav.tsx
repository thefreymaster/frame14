import { useRef } from "react";
import { Box, Spacer, Tabs, type SystemStyleObject } from "@chakra-ui/react";
import { useLocation, useNavigate } from "react-router";
import { socket } from "../lib/socket";
import { useDeviceMode } from "../lib/deviceMode";
import { useLiveGame } from "../hooks/useLiveGame";
import { useHalloween } from "../hooks/useHalloween";
import { useFeatures } from "../hooks/useFeatures";
import {
  ENTRY_RADIUS,
  NAV_PAD,
  NAV_SURFACE,
  PHONE_BAR,
} from "../lib/floatingSurface";
import { PHONE_MEDIA } from "../lib/homeLayout";
import {
  HEADER_CLEARANCE,
  NAV_BAR_BOTTOM,
  NAV_BAR_CLEARANCE,
  NAV_BAR_END_ENTRY_RADIUS,
  NAV_BAR_HEIGHT,
  NAV_BAR_INSET,
  NAV_BAR_LIFT,
  NAV_BAR_SIDE_BORDER,
  NAV_BAR_SIDE_ROOM,
  NAV_BAR_RADIUS,
  NAV_RAIL_BOTTOM,
  NAV_RAIL_WIDTH,
  PAGE_GUTTER,
} from "../lib/navMetrics";
import {
  NAV_BAR_ENTRIES,
  SETTINGS_PATH,
  splitForBar,
  type NavItem,
} from "../lib/navItems";
import { useNavItems } from "../lib/navLayout";
import { pageOf } from "../lib/pagePath";
import { WITH_RAIL } from "../lib/navPlace";
import { skin } from "../lib/skins";
import { onGlass } from "../lib/themePalettes";
import { ArrangingVeil } from "./ArrangingVeil";
import { NavMoreMenu } from "./NavMoreMenu";

// Entries a frame's tap opens on that frame alone: the others stay where
// they are, and the server never hears of it (so it isn't the view a frame
// wakes onto). The speed test is one device's measurement (0.167.0), and a
// chat one device's conversation (0.183.0).
const LOCAL_ONLY_PATHS = new Set([
  "/control",
  "/lights",
  "/radar",
  "/timer",
  "/album",
  "/speedtest",
  "/chat",
]);

// Each nav entry's look. In the portrait bar entries fill its height, and on
// a phone the labels drop to xs, Apple Music's small captions; the end
// entries' outer bottom corners follow an iPhone's curve (see navMetrics).
// 20px icons on a phone and a little larger wherever the type scale grows.
// The selected entry has no fill (the subtle tab's is cleared): its icon and
// label are the full foreground against the others' muted grey, and that alone
// says which view is on screen — but where the palette is the Home app's
// (Apple Home, 0.188.0) the others are white and the selected one is the
// Home app's orange on a pill of iOS's fill, as its tab bar's: the theme's
// `nav` colours, which are the rule's everywhere else.
function entryCss(placement: "bar" | "rail"): SystemStyleObject {
  const inBar = placement === "bar";
  return {
    flexDirection: "column",
    justifyContent: "center",
    height: inBar ? "100%" : "auto",
    rounded: ENTRY_RADIUS,
    _first: inBar ? { roundedBottomLeft: NAV_BAR_END_ENTRY_RADIUS } : {},
    _last: inBar ? { roundedBottomRight: NAV_BAR_END_ENTRY_RADIUS } : {},
    px: "1",
    py: inBar ? "0" : "2",
    gap: "1",
    textStyle: inBar ? { base: "xs", md: "sm" } : undefined,
    _icon: { boxSize: { base: "5", md: "1.375rem" } },
    color: "nav.idle",
    _selected: { bg: "nav.chosen", color: "nav.selected" },
    // Held, an entry is pushed into the bar's floor, where things are
    // pressed in (Embossed, 0.171.3: the cards' recess — "depress when
    // button pressing", asked of a bar that stood up then and kept now it is
    // pressed in itself, 0.172.0; the shadow is none elsewhere, where an
    // entry only goes in — the tabs recipe's press).
    "&[data-pressing]": { boxShadow: "recess" },
    // Where the selected entry wears a pill (Apple Home), it is a capsule in
    // the bar, as iOS 26's tab bar's is — the bar a capsule itself there.
    // Not in the rail (0.189.0, the user: "the border radius of the active
    // route is wrong, fix it to match the others"): an entry there is nearly
    // square, and as a capsule it was rounder than the rail's own corner
    // round it; it keeps ENTRY_RADIUS, concentric with the rail, as every
    // other palette's does.
    ...(inBar
      ? onGlass({
          rounded: "full",
          _first: { rounded: "full" },
          _last: { rounded: "full" },
        })
      : {}),
  };
}

interface LandscapeNavProps {
  hidden?: boolean;
  /** /home is being arranged: both navs blurred, dimmed and out of reach (ArrangingVeil). */
  veiled?: boolean;
}

export function LandscapeNav({
  hidden = false,
  veiled = false,
}: LandscapeNavProps) {
  const location = useLocation();
  const navigate = useNavigate();
  // The selected entry is the route on screen (0.127). The nav used to keep
  // its own state and move it on every change_view broadcast — the frames'
  // — so on a remote, or on /control, which stay put, it showed Home (or
  // wherever the frames were sent) while the page didn't move. The devices
  // that follow a broadcast are navigated by SocketViewListener, and the
  // location says so here.
  // The page, not its tab (0.138): /energy/circuits selects Energy.
  const activeView = pageOf(location.pathname);
  const mode = useDeviceMode();
  const isFrame = mode === "frame";
  const { games } = useLiveGame();
  // This device's entries in its order, as /control sets them (lib/navLayout).
  const halloween = useHalloween();
  const features = useFeatures();
  const items = useNavItems({
    gameDay: games.length > 0,
    halloween,
    features,
  });
  const { bar, more } = splitForBar(items, NAV_BAR_ENTRIES[mode]);
  const barRef = useRef<HTMLDivElement>(null);

  function handleClick(path: string) {
    navigate(path);
    if (isFrame && !LOCAL_ONLY_PATHS.has(path)) {
      socket.emit("change", path.replace("/", ""));
    }
  }

  // Each nav entry is a Tabs trigger: the selected tab is the view on screen.
  // Navigation happens on click rather than onValueChange, so tapping the tab
  // you are already on still re-sends it to the other frames, as before.
  // Both navs float, frosted (NAV_SURFACE); the selected entry is bright, not
  // filled, and the entries' corners (ENTRY_RADIUS, for the focus ring) are
  // concentric with the nav's.
  function renderItem(item: NavItem, placement: "bar" | "rail") {
    const isActive = activeView === item.path;
    const Icon = isActive ? item.activeIcon : item.icon;
    return (
      <Tabs.Trigger
        key={item.path}
        value={item.path}
        onClick={() => handleClick(item.path)}
        css={[entryCss(placement), skin("navEntry")]}
      >
        <Icon />
        <span data-nav-label="">{item.label}</span>
      </Tabs.Trigger>
    );
  }

  // The rail has room for every entry. Settings, when it ends the nav, sits
  // at the rail's foot.
  const settingsLast = items.at(-1)?.path === SETTINGS_PATH;
  const railTop = settingsLast ? items.slice(0, -1) : items;
  const railFoot = settingsLast ? items.slice(-1) : [];

  return (
    <>
      {/* The bar — an upright window, and any window on an upright screen
          (lib/navPlace): a bar like Apple Music's tab bar, frosted — the page
          scrolling on underneath it shows through a heavy blur (NAV_SURFACE;
          the classic material, not Liquid Glass). On an iPhone it is flush with
          the screen's sides and bottom, over the home indicator, with only a
          top edge and square corners — the screen's own corners round its
          bottom, whatever the model (0.145.1); elsewhere it floats a gap in
          from the edges with the cards' corners (NAV_BAR_RADIUS) and a full
          border. It has six slots on the
          frame and five on a phone (NAV_BAR_ENTRIES); a longer nav keeps all
          but the last and puts the rest under More there (NavMoreMenu), as an
          iPhone tab bar does. */}
      <Box
        ref={barRef}
        data-nav="bar"
        inert={veiled || undefined}
        {...NAV_SURFACE}
        borderLeftWidth={NAV_BAR_SIDE_BORDER}
        borderRightWidth={NAV_BAR_SIDE_BORDER}
        borderBottomWidth={NAV_BAR_SIDE_BORDER}
        rounded={NAV_BAR_RADIUS}
        // A phone's bar stands up out of the page in Embossed, where the
        // frame's and the rail are pressed in (PHONE_BAR, 0.184.1).
        css={{
          [WITH_RAIL]: { display: "none" },
          [PHONE_MEDIA]: PHONE_BAR,
          ...skin("nav"),
        }}
        top={`calc(var(--app-height, 100dvh) - ${NAV_BAR_CLEARANCE})`}
        left={`calc(env(safe-area-inset-left, 0px) + ${NAV_BAR_INSET})`}
        right={`calc(env(safe-area-inset-right, 0px) + ${NAV_BAR_INSET})`}
        height={`calc(${NAV_BAR_HEIGHT} + ${NAV_BAR_LIFT})`}
        px={`calc(${NAV_PAD} + ${NAV_BAR_SIDE_ROOM})`}
        pb={`calc(${NAV_PAD} + ${NAV_BAR_LIFT})`}
        // Down past the screen edge, shadow and all.
        transform={
          hidden
            ? `translateY(calc(100% + ${NAV_BAR_BOTTOM} + 1rem))`
            : "translateY(0)"
        }
        transition="transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)"
      >
        <Tabs.Root
          variant="subtle"
          size="sm"
          fitted
          value={activeView}
          activationMode="manual"
          height="100%"
        >
          <Tabs.List height="100%" gap="1" css={skin("navStrip")}>
            {bar.map((item) => renderItem(item, "bar"))}
            {more.length > 0 && (
              <NavMoreMenu
                items={more}
                activeView={activeView}
                onSelect={handleClick}
                bar={barRef}
                entryCss={[entryCss("bar"), skin("navEntry")]}
              />
            )}
          </Tabs.List>
        </Tabs.Root>
        <ArrangingVeil shown={veiled} />
      </Box>

      {/* The rail — a landscape window on a screen that is on its side: the
          same frosted surface down the left, on the cards' PAGE_GUTTER: its
          top lines up with the first card's. */}
      <Box
        data-nav="rail"
        inert={veiled || undefined}
        {...NAV_SURFACE}
        display="none"
        css={{ [WITH_RAIL]: { display: "block" }, ...skin("nav") }}
        top={`calc(${HEADER_CLEARANCE} + ${PAGE_GUTTER})`}
        left={`calc(env(safe-area-inset-left, 0px) + ${PAGE_GUTTER})`}
        width={NAV_RAIL_WIDTH}
        height={`calc(var(--app-height, 100dvh) - ${HEADER_CLEARANCE} - ${PAGE_GUTTER} - ${NAV_RAIL_BOTTOM})`}
        // Off past the screen edge, shadow and all.
        transform={
          hidden
            ? `translateX(calc(-100% - ${PAGE_GUTTER} - env(safe-area-inset-left, 0px) - 1rem))`
            : "translateX(0)"
        }
        transition="transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)"
      >
        <Tabs.Root
          variant="subtle"
          size="sm"
          orientation="vertical"
          value={activeView}
          activationMode="manual"
          height="100%"
        >
          <Tabs.List
            width="100%"
            height="100%"
            gap="1"
            // More entries than the rail is tall — a game day that is also
            // Halloween, on a 1080px screen (0.129) — and the list scrolls,
            // its scrollbar hidden, instead of running Settings off the foot.
            overflowY="auto"
            css={{
              scrollbarWidth: "none",
              "&::-webkit-scrollbar": { display: "none" },
              ...skin("navStrip"),
            }}
          >
            {railTop.map((item) => renderItem(item, "rail"))}
            <Spacer />
            {railFoot.map((item) => renderItem(item, "rail"))}
          </Tabs.List>
        </Tabs.Root>
        <ArrangingVeil shown={veiled} />
      </Box>
    </>
  );
}
