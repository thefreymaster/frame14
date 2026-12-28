import { describe, expect, it } from "vitest";
import {
  alertParagraphs,
  alertStatus,
  alertTiming,
  current,
  type WeatherAlert,
} from "../../src/lib/weatherAlerts";

// TZ is pinned to America/New_York.
const NOW = Date.parse("2026-12-28T12:00:00-05:00"); // a Monday

const alert = (over: Partial<WeatherAlert> = {}): WeatherAlert => ({
  id: "a",
  event: "High Wind Warning",
  severity: "severe",
  kind: "warning",
  onset: "2026-12-28T10:00:00-05:00",
  ends: "2026-12-28T20:15:00-05:00",
  summary: null,
  description: "",
  instruction: null,
  sender: null,
  ...over,
});

describe("alertTiming", () => {
  const until = (ends: string | null) => alertTiming(alert({ ends }), NOW);

  it("says the time, and the day where it isn't today's", () => {
    expect(until("2026-12-28T20:15:00-05:00")).toBe("Until 8:15 PM");
    expect(until("2026-12-29T07:00:00-05:00")).toBe("Until tomorrow 7 AM");
    expect(until("2026-12-30T00:00:00-05:00")).toBe("Until Wednesday 12 AM");
    expect(until("2027-01-04T07:00:00-05:00")).toBe("Until Jan 4 7 AM");
    expect(until(null)).toBe("Until further notice");
  });

  it("counts days across a clock change", () => {
    const before = Date.parse("2026-03-07T23:00:00-05:00");
    expect(alertTiming(alert({ onset: null, ends: "2026-03-09T01:00:00-04:00" }), before)).toBe("Until Monday 1 AM");
  });

  it("says from when, for one not begun", () => {
    const onset = "2026-12-28T19:00:00-05:00";
    expect(alertTiming(alert({ onset, ends: "2026-12-29T16:00:00-05:00" }), NOW)).toBe("From 7 PM until tomorrow 4 PM");
    expect(alertTiming(alert({ onset, ends: null }), NOW)).toBe("From 7 PM until further notice");
  });
});

describe("alertStatus", () => {
  it("is red for a warning, orange for a watch unless it is extreme", () => {
    expect(alertStatus(alert())).toBe("error");
    expect(alertStatus(alert({ kind: "watch" }))).toBe("warning");
    expect(alertStatus(alert({ kind: "watch", severity: "extreme" }))).toBe("error");
  });
});

describe("current", () => {
  it("drops those past their end, never one without", () => {
    const over = alert({ id: "b", ends: "2026-12-28T11:59:00-05:00" });
    const open = alert({ id: "c", ends: null });
    expect(current([alert(), over, open], NOW).map((a) => a.id)).toEqual(["a", "c"]);
  });
});

describe("alertParagraphs", () => {
  it("unwraps each paragraph and makes NWS's headings labels", () => {
    expect(
      alertParagraphs("* WHAT...West winds 30 to 40 mph\nexpected.\n\n* WHERE...New York City.\n\n  IMPACT...Debris.\n\nStay\nin."),
    ).toEqual([
      { label: "What", text: "West winds 30 to 40 mph expected." },
      { label: "Where", text: "New York City." },
      { label: "Impact", text: "Debris." },
      { text: "Stay in." },
    ]);
  });

  it("keeps a list's items on lines of their own", () => {
    expect(alertParagraphs("* ADDITIONAL DETAILS...\n- At 7.5 feet, streets\nflood.\n- Flood stage is 7 feet.")).toEqual([
      { label: "Additional details", text: "- At 7.5 feet, streets flood.\n- Flood stage is 7 feet." },
    ]);
    expect(alertParagraphs("* At 5 PM\n* At 6 PM")).toEqual([{ text: "At 5 PM\n* At 6 PM" }]);
  });

  it("is nothing for no text", () => {
    expect(alertParagraphs("")).toEqual([]);
  });
});
