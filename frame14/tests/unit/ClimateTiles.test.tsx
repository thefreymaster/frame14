import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HomeClimate } from "../../src/hooks/useHomeData";
import { renderWithProviders } from "./helpers/render";

const live = vi.hoisted(() => ({ callClimateService: vi.fn(), toast: vi.fn() }));
vi.mock("../../src/lib/callService", () => ({ callClimateService: live.callClimateService }));
vi.mock("../../src/components/ui/toaster", () => ({ toaster: { create: live.toast } }));

// NumberFlow animates with web APIs jsdom lacks; the dialog's dial has one.
vi.mock("@number-flow/react", () => ({
  default: ({ value, suffix }: { value: number; suffix?: string }) => (
    <span>
      {value}
      {suffix}
    </span>
  ),
}));

import { ClimateTiles } from "../../src/components/ClimateTiles";

const unit = (over: Partial<HomeClimate> = {}): HomeClimate => ({
  entity_id: "climate.first_floor",
  name: "1st Floor AC",
  state: "heat",
  currentTemp: 64,
  currentHumidity: null,
  targetTemp: 70,
  hvacMode: "heat",
  hvacAction: "heating",
  fanMode: null,
  fanModes: [],
  ...over,
});

// 0.169.2, the user: "Remove the word AC from the names".
describe("a thermostat's name", () => {
  it("is shown without the word AC, on the tile and in its label", () => {
    renderWithProviders(
      <ClimateTiles
        climate={[
          unit(),
          unit({ entity_id: "climate.bedroom", name: "Main Bedroom AC", state: "off", hvacMode: "off", hvacAction: null }),
          unit({ entity_id: "climate.den", name: "Den" }),
        ]}
      />,
    );
    expect(screen.getByRole("button", { name: /^1st Floor: 64°, Heating to 70°/ })).toHaveTextContent(/^1st Floor(?! AC)/);
    expect(screen.getByRole("button", { name: /^Main Bedroom: 64°, Off/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Den: 64°/ })).toBeInTheDocument();
    expect(screen.getByText("1st Floor", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("Main Bedroom", { exact: true })).toBeInTheDocument();
    expect(screen.queryByText(/\bAC\b/)).toBeNull();
  });

  it("is the title of the dialog its tile opens, without the word too", async () => {
    renderWithProviders(<ClimateTiles climate={[unit()]} />);
    await userEvent.click(screen.getByRole("button", { name: /^1st Floor:/ }));
    await screen.findByRole("dialog");
    expect(screen.getByRole("heading", { name: "1st Floor" })).toBeInTheDocument();
  });
});

// 0.193.0, the user: "allow double tap of a thermostat card on the home
// screen to turn it off".
describe("a double tap, where it turns a unit off", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    live.callClimateService.mockReset();
    live.callClimateService.mockResolvedValue({ ok: true });
    live.toast.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const off = unit({ entity_id: "climate.bedroom", name: "Bedroom", state: "off", hvacMode: "off", hvacAction: null });
  const tile = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}:`) });
  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  it("opens the dialog on one tap, once no second one has come", async () => {
    renderWithProviders(<ClimateTiles climate={[unit()]} doubleTapOff />);
    fireEvent.click(tile("1st Floor"));
    await pass(299);
    expect(screen.queryByRole("dialog")).toBeNull();
    await pass(1);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(live.callClimateService).not.toHaveBeenCalled();
  });

  it("turns a unit that's on off on two, and opens nothing", async () => {
    renderWithProviders(<ClimateTiles climate={[unit()]} doubleTapOff />);
    fireEvent.click(tile("1st Floor"));
    await pass(200);
    fireEvent.click(tile("1st Floor"));
    await pass(1000);
    expect(live.callClimateService.mock.calls).toEqual([["climate.first_floor", "set_hvac_mode", { hvac_mode: "off" }]]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(live.toast).not.toHaveBeenCalled();
  });

  it("does nothing on two for a unit that's off", async () => {
    renderWithProviders(<ClimateTiles climate={[off]} doubleTapOff />);
    fireEvent.click(tile("Bedroom"));
    fireEvent.click(tile("Bedroom"));
    await pass(1000);
    expect(live.callClimateService).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("starts over for a tap on another tile, dropping the waiting one", async () => {
    renderWithProviders(<ClimateTiles climate={[unit(), off]} doubleTapOff />);
    fireEvent.click(tile("1st Floor"));
    await pass(100);
    fireEvent.click(tile("Bedroom"));
    await pass(299);
    expect(screen.queryByRole("dialog")).toBeNull();
    await pass(1);
    expect(screen.getByRole("heading", { name: "Bedroom" })).toBeInTheDocument();
    expect(live.callClimateService).not.toHaveBeenCalled();
  });

  it("says a refusal", async () => {
    live.callClimateService.mockResolvedValue({ ok: false, error: "The unit isn't answering" });
    renderWithProviders(<ClimateTiles climate={[unit()]} doubleTapOff />);
    fireEvent.click(tile("1st Floor"));
    fireEvent.click(tile("1st Floor"));
    await pass(0);
    expect(live.toast).toHaveBeenCalledWith({
      type: "error",
      title: "Couldn't turn off 1st Floor",
      description: "The unit isn't answering",
    });
  });
});
