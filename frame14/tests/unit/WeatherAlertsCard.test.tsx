import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WeatherAlert } from "../../src/lib/weatherAlerts";
import { renderWithProviders } from "./helpers/render";

const state = vi.hoisted(() => ({ alerts: [] as WeatherAlert[] }));
vi.mock("../../src/hooks/useWeatherAlerts", () => ({
  useWeatherAlerts: () => ({ alerts: state.alerts, loading: false }),
}));

import { WeatherAlertsCard } from "../../src/components/WeatherAlertsCard";

const alert = (event: string, over: Partial<WeatherAlert> = {}): WeatherAlert => ({
  id: event,
  event,
  severity: "severe",
  kind: "warning",
  onset: null,
  ends: null,
  summary: `${event} summed up`,
  description: "* WHAT...Gusts to 65 mph.",
  instruction: "Stay indoors.",
  sender: "NWS Upton NY",
  ...over,
});

beforeEach(() => {
  state.alerts = [alert("Tornado Warning"), alert("Flood Warning", { instruction: null })];
});

describe("WeatherAlertsCard", () => {
  it("draws nothing without alerts", () => {
    state.alerts = [];
    const { container } = renderWithProviders(<WeatherAlertsCard />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("draws each alert as a button of its own, with no card for the board to cut", () => {
    const { container } = renderWithProviders(<WeatherAlertsCard />);
    expect(screen.getAllByRole("button").map((e) => e.getAttribute("aria-label"))).toEqual([
      "Tornado Warning, Until further notice. Show in full",
      "Flood Warning, Until further notice. Show in full",
    ]);
    expect(screen.getByText("Tornado Warning summed up")).toBeInTheDocument();
    expect(container.querySelector(".chakra-card__root")).toBeNull();
    expect(container.querySelector("[data-fit-row]")).toBeNull();
    expect(screen.queryByText("Stay indoors.")).toBeNull();
  });

  it.each(["tap", "Enter", " "])("opens all the alerts in full from the second (%j)", async (how) => {
    renderWithProviders(<WeatherAlertsCard />);
    const second = screen.getByRole("button", { name: /^Flood Warning, / });
    if (how === "tap") fireEvent.click(second);
    else fireEvent.keyDown(second, { key: how });
    expect(await screen.findByText("Stay indoors.")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Weather alerts" })).toBeInTheDocument());
    expect(screen.getAllByText("What to do")).toHaveLength(1);
    expect(screen.getAllByText("NWS Upton NY")).toHaveLength(2);
  });
});
