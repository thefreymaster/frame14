import type { IconType } from "react-icons";
import { MdLightbulb, MdOutlineLightbulb, MdOutlet } from "react-icons/md";

export type LightEntry = {
  entity_id: string;
  name: string;
  Icon: IconType;
  /** The icon while on (a lit bulb); the same as Icon for a switch. */
  ActiveIcon: IconType;
};

export type LightSection = {
  title: string;
  entries: LightEntry[];
};

/** The tiles' columns (LightsSection, and LightsSkeleton standing in for it):
 *  two across on a phone, three on the frame and tablets, four in landscape. */
// A skin whose tiles are rows gives its own template as `--tile-columns`
// (lib/skins), which each of these takes first.
export const LIGHT_TILE_COLUMNS = {
  base: "var(--tile-columns, repeat(2, minmax(0, 1fr)))",
  // Two across on the frame and tablets too since 0.139 (three before): a
  // tile is a row — the bulb beside the name — and a third of a room card
  // broke "Backyard" in two.
  md: "var(--tile-columns, repeat(2, minmax(0, 1fr)))",
  _landscape: "var(--tile-columns, repeat(4, minmax(0, 1fr)))",
};

/** The narrowest a tile in a room's card is on a desktop: the bulb beside a
 *  name of two words, on one line. */
export const LIGHT_TILE_MIN_GROUP = "11rem";

/** The tiles' columns where the group is a third of the screen (/lights on a
 *  desktop): two a row, never more (0.170.1, the user, of a laptop: "On a
 *  big screen, each light card should only max have two cards per row so the
 *  text does not wrap") — and one where two would each be under
 *  LIGHT_TILE_MIN_GROUP (a 1280px window's card), for the same reason. A
 *  tile is a row, the bulb beside the name, and a third of a third-width
 *  card left the name a word a line: until then it was as many 8rem tiles as
 *  the card held (0.123), three across from about 1500px. A track is half
 *  the card (less half the tiles' gap) or the minimum, whichever is wider,
 *  so three never fit and two only where they are wide enough. Not
 *  LIGHT_TILE_COLUMNS, whose landscape four go by the viewport. */
export const LIGHT_TILE_COLUMNS_GROUP = `var(--tile-columns, repeat(auto-fill, minmax(max(${LIGHT_TILE_MIN_GROUP}, calc((100% - var(--chakra-spacing-3)) / 2)), 1fr)))`;

/** The tiles' columns on /home's Lights card (0.143) and /lights' Favorites
 *  (0.153.0): as many 10rem-or-wider tiles as the card's own width holds —
 *  two across a half-width card on the frame, the page's two there, and two
 *  across a phone's card; more across a wider card. */
export const LIGHT_TILE_COLUMNS_CARD =
  "var(--tile-columns, repeat(auto-fill, minmax(10rem, 1fr)))";

/**
 * A light's name as the tile shows it (0.139, the user: "drop the word lights
 * from any room that has it"): "Kitchen Cabinet Lights" is "Kitchen Cabinet",
 * "Kid's Hatch Light" "Kid's Hatch" — the word is the page's; a name that is
 * only that word keeps it. A plug's word Outlet too (0.181.1, the user: "drop
 * the word outlet"): Home Assistant names a HomeKit plug's switch "Outlet"
 * after its device, so the Christmas tree's was "Christmas Tree Outlet" — the
 * tile's icon says what it is.
 */
export function displayLightName(name: string): string {
  const trimmed = name
    .replace(/\s*\b(?:lights?|outlets?)\b\s*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return trimmed || name;
}

function entityName(entityId: string): string {
  const slug = entityId.split(".")[1] ?? entityId;
  return slug
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function domainIcons(
  entityId: string,
): Pick<LightEntry, "Icon" | "ActiveIcon"> {
  const domain = entityId.split(".")[0];
  if (domain === "switch") return { Icon: MdOutlet, ActiveIcon: MdOutlet };
  return { Icon: MdOutlineLightbulb, ActiveIcon: MdLightbulb };
}

/** A light or switch as a tile's entry: its name from its id, its icons from its domain. */
export function lightEntry(entityId: string): LightEntry {
  return {
    entity_id: entityId,
    name: entityName(entityId),
    ...domainIcons(entityId),
  };
}

/** A room as GET /api/entities gives it (useEntitiesConfig's LightRoom). */
export type LightRoomLike = { id: string; name: string; lights: string[] };

/**
 * The page's groups: a section per room (0.122: Home Assistant's areas, in
 * the server's order, each holding the configured lights and switches in
 * it), then the lights in no room ("Lights" when there are no rooms — the
 * page's one untitled group, as before — else "Other lights") and the
 * switches in no room ("Switches").
 */
export function buildLightSections(
  entityIds: string[],
  rooms: LightRoomLike[] = [],
): LightSection[] {
  const ids = new Set(entityIds);
  const placed = new Set<string>();
  const sections: LightSection[] = [];

  for (const room of rooms) {
    const entries = room.lights
      .filter((id) => ids.has(id) && !placed.has(id))
      .map(lightEntry);
    if (entries.length === 0) continue;
    for (const e of entries) placed.add(e.entity_id);
    sections.push({ title: room.name, entries });
  }

  const lights: LightEntry[] = [];
  const switches: LightEntry[] = [];
  for (const id of entityIds) {
    if (placed.has(id)) continue;
    (id.startsWith("switch.") ? switches : lights).push(lightEntry(id));
  }
  if (lights.length > 0) {
    sections.push({
      title: sections.length > 0 ? "Other lights" : "Lights",
      entries: lights,
    });
  }
  if (switches.length > 0)
    sections.push({ title: "Switches", entries: switches });
  return sections;
}

/**
 * The entries in alphabetical order of `labelOf` — the name each tile shows
 * (Home Assistant's friendly name once known) — ignoring case, with numbers
 * in order ("Lamp 2" before "Lamp 10"). The /home card's list (0.143), and
 * /lights' Favorites (0.153.0).
 */
export function sortLightEntries(
  entries: LightEntry[],
  labelOf: (entry: LightEntry) => string,
): LightEntry[] {
  const collator = new Intl.Collator(undefined, {
    sensitivity: "base",
    numeric: true,
  });
  return [...entries].sort((a, b) => collator.compare(labelOf(a), labelOf(b)));
}

/**
 * The sections with their entries in that order. Since 0.101.
 */
export function sortLightSections(
  sections: LightSection[],
  labelOf: (entry: LightEntry) => string,
): LightSection[] {
  return sections.map((section) => ({
    ...section,
    entries: sortLightEntries(section.entries, labelOf),
  }));
}
