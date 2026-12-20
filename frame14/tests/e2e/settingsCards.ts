import { APP_URL } from "./ports";

/**
 * Settings' cards that fold — every card of the Display and Device tabs —
 * by the name each is kept under on a device (`board-collapsed:settings-…`).
 */
export const SETTINGS_CARDS = [
  "display",
  "screen",
  "album",
  "account",
  "appearance",
  "notifications",
  "software",
  "navigation",
  "voice",
] as const;

/**
 * A browser that has opened every one of them. They start out folded
 * (0.173.0, the user: "All settings should be collapsed by default"), and
 * the suite is of what is in the cards: playwright.config starts every
 * browser as one of these (SUITE_DEVICE) — a context a test makes itself
 * too. A test of the default asks for FRESH_DEVICE.
 */
export const SETTINGS_OPEN = {
  cookies: [],
  origins: [
    {
      origin: APP_URL,
      localStorage: SETTINGS_CARDS.map((name) => ({
        name: `board-collapsed:settings-${name}`,
        value: "0",
      })),
    },
  ],
};

/**
 * Settings' Advanced switch turned on (0.189.0): off, which it is on a new
 * device, the device is a remote with its own cards alone — no Frame /
 * Remote switch, no Views or Display tab, no Software or Navigation card, no
 * chat, refresh or power button in the header. On, a desktop is a frame by
 * default, as it was before.
 */
const ADVANCED = { name: "advanced-settings", value: "on" };

/**
 * The suite's browsers: ones that have opened every Settings card, that
 * chose Gray — the frames' palette as a frame last heard it, and a remote's
 * own — and that turned Advanced on. Gray was the default until 0.176.0
 * (the user: "Make embossed theme the default theme going forward"; Apple
 * Home since 0.189.0), and the suite is of the pages as Gray draws them;
 * what Embossed and Apple Home do is embossed.spec's and applehome.spec's,
 * which wear them. The suite is of everything there is, so of Advanced too
 * (what its being off hides is control.spec's). The server the suite runs
 * against has Gray saved for the frames too (tests/e2e/seed.mjs). A test of
 * the default asks for FRESH_DEVICE.
 */
export const SUITE_DEVICE = {
  cookies: [],
  origins: [
    {
      origin: APP_URL,
      localStorage: [
        ...SETTINGS_OPEN.origins[0].localStorage,
        { name: "theme-palette", value: "gray" },
        { name: "local-theme-palette", value: "gray" },
        ADVANCED,
      ],
    },
  ],
};

/** A browser that has kept nothing: a device opening Frame14 for the first time. */
export const FRESH_DEVICE = { cookies: [], origins: [] };

/** A browser that has kept nothing but Advanced turned on. */
export const FRESH_ADVANCED_DEVICE = {
  cookies: [],
  origins: [{ origin: APP_URL, localStorage: [ADVANCED] }],
};
