/**
 * The National Weather Service's severe alerts as the pages draw them (0.192.0,
 * the server's weather-alerts.js has the filtering and the cleaning).
 */
export interface WeatherAlert {
  id: string;
  /** NWS's name for it: "Tornado Warning". */
  event: string;
  severity: "severe" | "extreme";
  kind: "warning" | "watch";
  onset: string | null;
  /** Null: until further notice. */
  ends: string | null;
  summary: string | null;
  description: string;
  instruction: string | null;
  sender: string | null;
}

export interface WeatherAlertsAnswer {
  alerts: WeatherAlert[];
}

const DAY_MS = 86_400_000;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "8:15 PM", "tomorrow 7 AM", "Wednesday 7 AM", as seen from `now`. */
function moment(at: number, now: number): string {
  const d = new Date(at);
  const hours = d.getHours();
  const minutes = d.getMinutes();
  const time = `${hours % 12 || 12}${minutes ? `:${String(minutes).padStart(2, "0")}` : ""} ${hours < 12 ? "AM" : "PM"}`;
  // Whole days apart: rounded, as a day the clocks change isn't 24 hours.
  const days = Math.round((midnight(d) - midnight(new Date(now))) / DAY_MS);
  if (days === 0) return time;
  if (days === 1) return `tomorrow ${time}`;
  if (days > 1 && days < 7) return `${WEEKDAYS[d.getDay()]} ${time}`;
  // A week or more off, a weekday's name would be the wrong week's.
  return `${MONTHS[d.getMonth()]} ${d.getDate()} ${time}`;
}

/** When an alert is in force: "Until 8:15 PM", "From 7 PM until tomorrow 4 PM". */
export function alertTiming(alert: WeatherAlert, now: number): string {
  const until = alert.ends ? `until ${moment(Date.parse(alert.ends), now)}` : "until further notice";
  const onset = alert.onset ? Date.parse(alert.onset) : NaN;
  if (onset > now) return `From ${moment(onset, now)} ${until}`;
  return `U${until.slice(1)}`;
}

/** The Alert's colour: red for a warning, orange for a watch that isn't extreme. */
export function alertStatus(alert: WeatherAlert): "error" | "warning" {
  return alert.kind === "watch" && alert.severity !== "extreme" ? "warning" : "error";
}

/** Those not yet over: an alert goes at its end without waiting to be told. */
export function current(alerts: WeatherAlert[], now: number): WeatherAlert[] {
  return alerts.filter((a) => a.ends == null || Date.parse(a.ends) > now);
}

export interface AlertParagraph {
  /** NWS's own heading for the paragraph: "What", "Where". */
  label?: string;
  text: string;
}

const LABEL = /^(WHAT|WHERE|WHEN|IMPACTS|ADDITIONAL DETAILS|HAZARD|SOURCE|IMPACT)\.\.\.\s*/;

/**
 * NWS's hard-wrapped plain text as paragraphs: split at blank lines, the
 * wrapping undone, a list's items kept on lines of their own, and its
 * "* WHAT..." headings made labels.
 */
export function alertParagraphs(text: string): AlertParagraph[] {
  return text.split(/\n\s*\n/).flatMap((part) => {
    const joined = part
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .reduce((all, l) => (all === "" ? l : /^[-*] /.test(l) ? `${all}\n${l}` : `${all} ${l}`), "")
      .replace(/^\* /, "");
    if (!joined) return [];
    const found = LABEL.exec(joined);
    if (!found) return [{ text: joined }];
    const label = found[1].charAt(0) + found[1].slice(1).toLowerCase();
    return [{ label, text: joined.slice(found[0].length) }];
  });
}
