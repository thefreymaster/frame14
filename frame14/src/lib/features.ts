import type { EntitiesConfig } from "../hooks/useEntitiesConfig";

/**
 * What this install has set up, read from its entity config (/api/entities).
 * Nothing about the house is hard-coded, and a feature whose entities are
 * left empty is left out everywhere (0.159.0, the user: "if the entities are
 * not provided then those cards and routes are not shown"): its nav entry
 * and Settings' Navigation row, a remote's Views tile, its Home card, its
 * page (RequireFeature sends a visit home) and its queries.
 *
 * - `solar`: both power-now sensors and a pair of totals, today's two or the
 *   two lifetime meters (all of what /api/energy needs, which answers 503
 *   without any of them); `circuits`: a monitored circuit; `energy`, the
 *   Energy page: either.
 * - `lights`: a configured light or switch, a light area, or a scene (the
 *   Lights page holds the scenes, 0.165.0).
 * - `cameras`: the Cameras page has something — a camera, the printer's, or
 *   a vacuum's map.
 * - `photos`: an album in `immich_album_ids` (0.162.0; Immich's address and
 *   key from 0.145.0); `unraid`: Home Assistant has a server
 *   (0.151.0), found rather than configured.
 * - `account`: `cloudflare_access_team` names a Cloudflare Access team
 *   (0.168.0), so the server knows who each visitor is — Settings' Account
 *   card.
 * - `stocks`: a ticker in `stock_tickers` and a `finnhub_api_key` (0.179.0) —
 *   the server sends the tickers only with the key, so a ticker is enough.
 * - `weatherAlerts`: the `weather_alerts` option is on (0.192.0) — Home's
 *   severe weather card.
 * - `music`: `music_player_entity` names a player (0.195.0) — the chip at Home's
 *   top with the song playing.
 */
export type Feature =
  | "lights"
  | "climate"
  | "fans"
  | "solar"
  | "circuits"
  | "energy"
  | "weather"
  | "printer"
  | "vacuum"
  | "cameras"
  | "football"
  | "photos"
  | "unraid"
  | "account"
  | "stocks"
  | "weatherAlerts"
  | "music";

export type Features = Record<Feature, boolean>;

/**
 * Before the config has loaded (a first launch: it's persisted after), every
 * feature counts as set up but Unraid, the account, Stocks, the weather
 * alerts and Music — a page that has one can't flicker it out and back — and
 * those arrive instead, as most installs have none of them (Stocks needs a key
 * of its own, the alerts are off until turned on). Music's chip is there only
 * while something plays, so it has nothing to flicker.
 */
export const FEATURES_UNTIL_LOADED: Features = {
  lights: true,
  climate: true,
  fans: true,
  solar: true,
  circuits: true,
  energy: true,
  weather: true,
  printer: true,
  vacuum: true,
  cameras: true,
  football: true,
  photos: true,
  unraid: false,
  account: false,
  stocks: false,
  weatherAlerts: false,
  music: false,
};

const some = (list: readonly unknown[] | undefined) => (list?.length ?? 0) > 0;

export function featuresOf(config: EntitiesConfig | undefined): Features {
  if (!config) return FEATURES_UNTIL_LOADED;
  const e = config.energy;
  // What /api/energy (routes/energy.js) answers without a 503 for: the live
  // pair and either whole pair of totals. One lifetime meter beside the other
  // quantity's today sensor is no pair.
  const solar = Boolean(
    e?.currentProduction &&
      e?.currentConsumption &&
      ((e.lifetimeProduction && e.lifetimeConsumption) ||
        (e.productionToday && e.consumptionToday)),
  );
  const circuits = some(config.circuits?.items);
  const printer = Boolean(config.printer);
  const vacuum = some(config.vacuums);
  return {
    lights:
      some(config.lights) || some(config.lightAreas) || some(config.scenes),
    climate: some(config.climate),
    fans: some(config.fans),
    solar,
    circuits,
    energy: solar || circuits,
    weather: Boolean(config.weather?.current),
    printer,
    vacuum,
    cameras: some(config.cameras) || Boolean(config.camera) || printer || vacuum,
    football: some(config.teamTracker),
    // Absent from a config restored from before 0.145.0: set up.
    photos: config.photos !== false,
    unraid: some(config.unraid),
    account: config.account === true,
    stocks: some(config.stocks),
    weatherAlerts: config.weatherAlerts === true,
    music: Boolean(config.musicPlayer),
  };
}
