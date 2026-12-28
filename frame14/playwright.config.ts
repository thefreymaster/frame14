import { existsSync } from "node:fs";
import os from "node:os";
import { defineConfig, devices, type PlaywrightTestConfig } from "@playwright/test";
import { APP_URL, appPort, appUrl, stubPort, stubUrl } from "./tests/e2e/ports";
import { SUITE_DEVICE } from "./tests/e2e/settingsCards";

// End-to-end: the real server (index.js, the built client in dist/) against
// the stub Home Assistant (tests/stub/stub-ha.mjs), a pair for every worker,
// started here on the ports in tests/e2e/ports.ts. Build first
// (`npm run build`).
if (!existsSync(new URL("./dist/index.html", import.meta.url))) {
  throw new Error("No build in dist/ — run `npm run build` before the end-to-end tests.");
}

// How many spec files run at once, each against a stub and a server of its
// own (tests/e2e/ports.ts): one for every core, four at most, and no more
// than the machine has memory for — a worker is a browser, a server and a
// stub, about 1.5 GB to be safe. Four on GitHub's runners, two on a 4 GB
// machine. `E2E_WORKERS=1` is the suite as it ran through 0.178.1; don't
// raise it with `--workers`, which starts no servers for the extra ones.
const WORKERS =
  Number(process.env.E2E_WORKERS) ||
  Math.max(1, Math.min(4, os.availableParallelism(), Math.floor(os.totalmem() / 1.5e9)));

type WebServer = Extract<NonNullable<PlaywrightTestConfig["webServer"]>, unknown[]>[number];

/** Worker `slot`'s stub Home Assistant, and its server — started in that order. */
const serversFor = (slot: number): WebServer[] => [
  {
    command: "node tests/stub/stub-ha.mjs",
    url: `${stubUrl(slot)}/api/`,
    env: { STUB_PORT: String(stubPort(slot)) },
    reuseExistingServer: false,
    timeout: 15_000,
  },
  {
    // The frames' theme saved as Gray first (tests/e2e/seed.mjs): the
    // suite's pages are Gray's, which was the default until 0.176.0.
    command: "node tests/e2e/seed.mjs && node index.js",
    url: `${appUrl(slot)}/api`,
    env: {
      PORT: String(appPort(slot)),
      HA_URL: stubUrl(slot),
      HA_TOKEN: "e2e-token",
      FRAME14_CONFIG: "tests/stub/frame14.test.json",
      // What the server keeps (screen.js's schedule, the theme, who was
      // here), cleared with each run and its own for each worker's server.
      FRAME14_DATA_DIR: `test-results/data-${slot}`,
      // The stub's stand-in push service (/_stub/push/:id) counts as one.
      FRAME14_PUSH_ORIGINS: stubUrl(slot),
      // Who is signed in (0.168.0): the stub is the Cloudflare Access team
      // too — its keys page, and tokens signed with that key.
      CLOUDFLARE_ACCESS_TEAM: "e2e",
      FRAME14_ACCESS_CERTS_URL: `${stubUrl(slot)}/_stub/access/certs`,
      // The Stocks page (0.179.0): the stub is Finnhub too — its quotes, its
      // market status and its trades socket — and the server asks it quickly:
      // a fresh server's cards are up well inside an expect's ten seconds, a
      // dropped socket is back in half a second, and a socket nobody sends a
      // trade on is never taken for a dead one.
      // The screen's switch (0.185.0): its word is taken a second after a
      // command rather than 45, so a test can turn the stub's switch itself.
      FRAME14_SCREEN_HOLD_MS: "1000",
      FINNHUB_API_KEY: "e2e-finnhub",
      FRAME14_FINNHUB_URL: `${stubUrl(slot)}/_stub/finnhub/api/v1`,
      FRAME14_FINNHUB_WS_URL: `${stubUrl(slot).replace(/^http/, "ws")}/_stub/finnhub/ws`,
      FRAME14_STOCKS_TIMINGS: JSON.stringify({
        pace: 50,
        rateLimit: 1000,
        delayedPoll: 1000,
        market: 1000,
        idle: 2000,
        silent: 3_600_000,
        handshake: 3000,
        backoff: 500,
        backoffMax: 2000,
        fresh: 1000,
      }),
      // Severe weather alerts (0.192.0): the stub is the National Weather
      // Service too, asked twice a second.
      WEATHER_ALERTS: "true",
      FRAME14_WEATHER_ALERTS_URL: `${stubUrl(slot)}/_stub/nws`,
      FRAME14_WEATHER_ALERTS_TIMINGS: JSON.stringify({ poll: 500 }),
      PLEX_URL: "",
      PLEX_TOKEN: "",
      WEB_UI_URL: "",
    },
    reuseExistingServer: false,
    timeout: 15_000,
  },
];

export default defineConfig({
  testDir: "tests/e2e",
  // A spec file's tests steer its worker's stub and server, so they run one
  // at a time, in order — a light turned off in one isn't counted on in
  // another. The files themselves run side by side, a worker each.
  fullyParallel: false,
  workers: WORKERS,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: APP_URL,
    // Settings' cards start out folded (0.173.0), a device that has picked
    // no colours wears Apple Home (0.189.0; Embossed from 0.176.0) and a new
    // device is a remote with Settings' Advanced switch off (0.189.0); the
    // suite's browsers are devices that have opened the cards, picked Gray
    // and turned Advanced on, as they all were until then. A test of a
    // default uses FRESH_DEVICE (tests/e2e/settingsCards.ts).
    storageState: SUITE_DEVICE,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // A desktop browser: frame mode (a desktop user agent), four home columns.
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1920, height: 1080 } },
    },
    // A phone: remote mode (an Android user agent), one column.
    {
      name: "phone",
      use: { ...devices["Pixel 7"] },
    },
  ],
  webServer: Array.from({ length: WORKERS }, (_, slot) => serversFor(slot)).flat(),
});
