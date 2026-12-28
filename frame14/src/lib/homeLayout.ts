/**
 * Where each card sits on /home, how wide it is, and how a rearranged layout is
 * remembered.
 *
 * The page is one grid of equal columns, and the layout is an ordered list of
 * cards, each spanning some of them. How many columns depends on the screen
 * (see `homeColumnsFor`): four on a desktop or a landscape tablet, two on the
 * Frame14 in portrait, one on a phone. The four- and two-column grids keep
 * their own layouts, because widths that suit one rarely suit the other; a
 * phone shows the two-column order with every card full width.
 *
 * A card can also be hidden (since 0.98): it stays in the list, in its place
 * and at its width, and the board leaves it off the page until it is shown
 * again.
 *
 * Saved per device in localStorage — the frame and a phone in remote mode are
 * arranged independently. Nothing is written until someone actually moves,
 * resizes or hides a card, so a device that never customises keeps following
 * the defaults below.
 */

export const HOME_CARD_IDS = [
  "weatherAlerts",
  "header",
  "teamTracker",
  "radar",
  "energy",
  "climate",
  "fan",
  "calendar",
  "lights",
  "printer",
  "vacuum",
] as const;

export type HomeCardId = (typeof HOME_CARD_IDS)[number];
export type HomeColumns = 1 | 2 | 4;
/** The grids that keep a layout of their own; a one-column phone reads the two-column one. */
export type HomeGrid = 2 | 4;
/** `hidden`: taken off the page by its user (the eye while arranging). */
export type HomeCardPlacement = {
  id: HomeCardId;
  span: number;
  hidden?: boolean;
};
export type HomeLayout = HomeCardPlacement[];

/** Shown while arranging — for a card that is hidden right now, the hint says when it appears. */
export const HOME_CARDS: Record<
  HomeCardId,
  { label: string; hiddenHint?: string }
> = {
  weatherAlerts: {
    label: "Weather alerts",
    hiddenHint: "Shows during a severe weather alert",
  },
  header: { label: "Time & weather" },
  teamTracker: { label: "Football", hiddenHint: "Shows around game day" },
  radar: { label: "Rain radar", hiddenHint: "Shows while it's raining" },
  energy: { label: "Energy" },
  climate: { label: "Climate" },
  fan: { label: "Fans", hiddenHint: "Shows when fans are set up" },
  calendar: { label: "Calendar" },
  lights: {
    label: "Lights",
    hiddenHint: "Shows your favorite lights, or while a light is on",
  },
  printer: { label: "3D printer", hiddenHint: "Shows while printing" },
  vacuum: { label: "Vacuum", hiddenHint: "Shows while cleaning" },
};

/** Phones (below Chakra's md) get one column. */
export const HOME_ONE_COLUMN_QUERY = "(max-width: 767.98px)";
/** Desktops and landscape tablets (Chakra's lg and up, held sideways) get four. */
export const HOME_FOUR_COLUMN_QUERY =
  "(orientation: landscape) and (min-width: 1024px)";

/**
 * Where /home fits the screen instead of scrolling (0.171.0, the user: "I
 * want the Home Screen on frame14 and desktops to not scroll"): every screen
 * wider than a phone's with the height to hold a few cards — the frame, a
 * tablet, a desktop. A phone scrolls, as its apps do; so does a phone on its
 * side, wide but with room for a card's header and little else.
 */
export const HOME_FIT_QUERY = "(min-width: 768px) and (min-height: 560px)";

/**
 * How tall the button along a cut card's foot is, in rem (0.171.1): a row to
 * tap — 44px on a desktop, 77 on the frame, whose type is larger. The board
 * leaves this much room for it (HomeBoard's fit) and hands it to the
 * stylesheet as `--home-more-height` (index.css's `.home-card-more`).
 */
export const HOME_MORE_REM = 2.75;

/**
 * A phone: the one-column screens. The theme's `phone` condition, which
 * narrows spacing.gutter (between and around cards) from md to sm.
 */
export const PHONE_MEDIA = `@media ${HOME_ONE_COLUMN_QUERY}`;

/** Columns for the current screen; everything else — the frame in portrait, a phone on its side — gets two. */
export function homeColumnsFor(
  oneColumn: boolean,
  fourColumns: boolean,
): HomeColumns {
  if (oneColumn) return 1;
  return fourColumns ? 4 : 2;
}

export function homeGridFor(columns: HomeColumns): HomeGrid {
  return columns === 4 ? 4 : 2;
}

/** Widths a card can take on a grid, as fractions of the row. */
export const HOME_WIDTHS: Record<HomeGrid, { span: number; label: string }[]> =
  {
    2: [
      { span: 1, label: "½" },
      { span: 2, label: "Full" },
    ],
    4: [
      { span: 1, label: "¼" },
      { span: 2, label: "½" },
      { span: 3, label: "¾" },
      { span: 4, label: "Full" },
    ],
  };

// The arrangement /home had before cards could change width: in portrait the
// clock, the game and the active-only cards across the top and bottom, climate
// beside a rail of energy and calendar; in landscape two equal columns. The
// Lights card (0.143, active-only too: it shows while a light is on) goes
// with the printer's and the vacuum's. The severe weather alerts (0.192.0),
// there only while there is one, go across the very top.
const DEFAULTS: Record<HomeGrid, HomeLayout> = {
  2: [
    { id: "weatherAlerts", span: 2 },
    { id: "header", span: 2 },
    { id: "teamTracker", span: 2 },
    { id: "climate", span: 1 },
    { id: "radar", span: 1 },
    { id: "energy", span: 1 },
    { id: "calendar", span: 1 },
    { id: "lights", span: 2 },
    { id: "printer", span: 2 },
    { id: "vacuum", span: 2 },
    { id: "fan", span: 2 },
  ],
  4: [
    { id: "weatherAlerts", span: 4 },
    { id: "header", span: 2 },
    { id: "climate", span: 2 },
    { id: "teamTracker", span: 2 },
    { id: "fan", span: 2 },
    { id: "radar", span: 2 },
    { id: "calendar", span: 2 },
    { id: "energy", span: 2 },
    { id: "lights", span: 2 },
    { id: "printer", span: 2 },
    { id: "vacuum", span: 2 },
  ],
};

const STORAGE_PREFIX = "home-layout:";
const storageKey = (grid: HomeGrid) => `${STORAGE_PREFIX}${grid}col`;
// Layouts saved before widths, as zones of card ids per orientation.
const LEGACY_KEY: Record<HomeGrid, string> = {
  2: `${STORAGE_PREFIX}portrait`,
  4: `${STORAGE_PREFIX}landscape`,
};

const isCardId = (v: unknown): v is HomeCardId =>
  typeof v === "string" && (HOME_CARD_IDS as readonly string[]).includes(v);

export function defaultHomeLayout(grid: HomeGrid): HomeLayout {
  return structuredClone(DEFAULTS[grid]);
}

/**
 * Trusts nothing it reads back: unknown ids and duplicates are dropped, a width
 * is clamped to the grid, a card is hidden only by an explicit `true`, and any
 * card missing from the saved layout — one added in a later version, say — is
 * appended at its default width rather than vanishing. The weather alerts are
 * put first instead (0.192.0, the user: "at the very top"): at the foot of a
 * board arranged before them, a warning would go unseen.
 */
function normalize(grid: HomeGrid, saved: unknown): HomeLayout {
  const fallback = defaultHomeLayout(grid);
  if (!Array.isArray(saved)) return fallback;

  const seen = new Set<HomeCardId>();
  const layout: HomeLayout = [];
  for (const entry of saved) {
    const id = (entry as { id?: unknown } | null)?.id;
    if (!isCardId(id) || seen.has(id)) continue;
    seen.add(id);
    const span = Math.round(Number((entry as { span?: unknown }).span));
    const hidden = (entry as { hidden?: unknown }).hidden === true;
    layout.push({
      id,
      span: Number.isFinite(span) ? Math.min(Math.max(span, 1), grid) : 1,
      ...(hidden ? { hidden } : {}),
    });
  }
  for (const card of fallback) {
    if (seen.has(card.id)) continue;
    if (card.id === "weatherAlerts") layout.unshift(card);
    else layout.push(card);
  }
  return layout;
}

/**
 * A layout saved before widths existed was zones per orientation. Keep its
 * order: bands become full-width cards, and the two columns become half-width
 * cards taken alternately, left then right. The grid packs them by height, so
 * a card can end up on the other side from its old column; the order and the
 * widths are what carry over.
 */
function fromZones(grid: HomeGrid, zones: unknown): HomeLayout | null {
  if (!zones || typeof zones !== "object") return null;
  const z = zones as Record<string, unknown>;
  const ids = (name: string) =>
    Array.isArray(z[name]) ? (z[name] as unknown[]) : [];
  const half = grid / 2;
  const layout: { id: unknown; span: number }[] = [];
  for (const id of ids("top")) layout.push({ id, span: grid });
  const left = ids("left");
  const right = ids("right");
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    if (i < left.length) layout.push({ id: left[i], span: half });
    if (i < right.length) layout.push({ id: right[i], span: half });
  }
  for (const id of ids("bottom")) layout.push({ id, span: grid });
  return normalize(grid, layout);
}

export function loadHomeLayout(grid: HomeGrid): HomeLayout {
  try {
    const raw = localStorage.getItem(storageKey(grid));
    if (raw) return normalize(grid, JSON.parse(raw));
    const legacy = localStorage.getItem(LEGACY_KEY[grid]);
    if (legacy)
      return fromZones(grid, JSON.parse(legacy)) ?? defaultHomeLayout(grid);
  } catch {
    // Unreadable or blocked storage — the defaults still render.
  }
  return defaultHomeLayout(grid);
}

export function saveHomeLayout(grid: HomeGrid, layout: HomeLayout) {
  try {
    localStorage.setItem(storageKey(grid), JSON.stringify(layout));
  } catch {
    // ignore
  }
}

export function clearHomeLayout(grid: HomeGrid) {
  try {
    localStorage.removeItem(storageKey(grid));
    localStorage.removeItem(LEGACY_KEY[grid]);
  } catch {
    // ignore
  }
}
