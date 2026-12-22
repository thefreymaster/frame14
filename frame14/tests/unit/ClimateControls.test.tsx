import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HomeClimate } from "../../src/hooks/useHomeData";
import { renderWithProviders } from "./helpers/render";

const calls = vi.hoisted(() => ({ callClimateService: vi.fn() }));
vi.mock("../../src/lib/callService", () => ({
  callClimateService: calls.callClimateService,
}));

// NumberFlow animates with web APIs jsdom lacks; the figure is what matters
// (0.149.0: the dial's reading is one).
vi.mock("@number-flow/react", () => ({
  default: ({ value, suffix }: { value: number; suffix?: string }) => (
    <span>
      {value}
      {suffix}
    </span>
  ),
}));

import { ClimateControls } from "../../src/components/ClimateControls";

function unit(overrides: Partial<HomeClimate> = {}): HomeClimate {
  return {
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
    ...overrides,
  };
}

const raise = () => screen.getByRole("button", { name: "Raise the target temperature" });
const lower = () => screen.getByRole("button", { name: "Lower the target temperature" });

beforeEach(() => {
  calls.callClimateService.mockReset();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("ClimateControls' −/+ buttons", () => {
  it("move the reading at once and send one target once the taps stop", async () => {
    renderWithProviders(<ClimateControls unit={unit()} />);
    await act(async () => {
      raise().click();
    });
    await act(async () => {
      raise().click();
    });
    expect(screen.getByText("72°")).toBeInTheDocument();
    expect(calls.callClimateService).not.toHaveBeenCalled();

    await act(async () => {
      vi.advanceTimersByTime(800);
    });
    expect(calls.callClimateService.mock.calls).toEqual([
      ["climate.first_floor", "set_temperature", { temperature: 72 }],
    ]);
  });

  it("turn the arc's marked tick to the new target, to slide there (0.149.0)", async () => {
    const { container } = renderWithProviders(<ClimateControls unit={unit()} />);
    const marker = () => container.querySelector<SVGLineElement>("[data-dial-marker]")!;
    const degrees = () => Number(/^rotate\((.+)deg\)$/.exec(marker().style.transform)?.[1]);
    // 70° of 50–85° on the 120° arc from −150°: −81.4°.
    expect(degrees()).toBeCloseTo(-150 + (20 / 35) * 120);
    await act(async () => {
      raise().click();
    });
    expect(degrees()).toBeCloseTo(-78);
  });

  it("step down too", async () => {
    renderWithProviders(<ClimateControls unit={unit()} />);
    await act(async () => {
      lower().click();
    });
    await act(async () => {
      vi.advanceTimersByTime(800);
    });
    expect(calls.callClimateService).toHaveBeenCalledWith("climate.first_floor", "set_temperature", {
      temperature: 69,
    });
  });

  it("stop at the dial's ends", () => {
    const { unmount } = renderWithProviders(<ClimateControls unit={unit({ targetTemp: 85 })} />);
    expect(raise()).toBeDisabled();
    expect(lower()).toBeEnabled();
    unmount();
    renderWithProviders(<ClimateControls unit={unit({ targetTemp: 50 })} />);
    expect(lower()).toBeDisabled();
    expect(raise()).toBeEnabled();
  });

  it("go below 60°, down to 50° (0.187.2)", async () => {
    renderWithProviders(<ClimateControls unit={unit({ targetTemp: 60 })} />);
    expect(lower()).toBeEnabled();
    await act(async () => {
      lower().click();
    });
    await act(async () => {
      vi.advanceTimersByTime(800);
    });
    expect(calls.callClimateService).toHaveBeenCalledWith("climate.first_floor", "set_temperature", {
      temperature: 59,
    });
  });

  it("aren't there while the unit is off or only fanning", () => {
    const { unmount } = renderWithProviders(
      <ClimateControls unit={unit({ state: "off", hvacMode: "off", hvacAction: "off" })} />,
    );
    expect(screen.queryByRole("button", { name: /target temperature/ })).toBeNull();
    unmount();
    renderWithProviders(
      <ClimateControls unit={unit({ state: "fan_only", hvacMode: "fan_only", hvacAction: "fan" })} />,
    );
    expect(screen.queryByRole("button", { name: /target temperature/ })).toBeNull();
  });
});

describe("ClimateControls' fan speed", () => {
  const fanUnit = (fanMode = "auto") =>
    unit({ fanMode, fanModes: ["auto", "low", "medium", "high"] });
  // By its label attribute: the thumb's aria-labelledby names a label the
  // slider hasn't got, which jsdom's name computation stops at; and it stays
  // `visibility: hidden` here (a contained thumb shows once its size is
  // measured, which needs a ResizeObserver that fires).
  const thumb = () => {
    const el = document.querySelector('[data-part="thumb"][aria-label="Fan speed"]');
    if (!el) throw new Error("no fan speed thumb");
    return el;
  };

  it("holds a mode it sent until Home Assistant reports it, an older echo not snapping it back", async () => {
    const { rerender } = renderWithProviders(<ClimateControls unit={fanUnit()} />);
    // Two steps, each sent.
    await act(async () => {
      // The keys count once the thumb has the focus.
      fireEvent.focus(thumb());
      fireEvent.keyDown(thumb(), { key: "ArrowRight" });
    });
    expect(calls.callClimateService).toHaveBeenLastCalledWith("climate.first_floor", "set_fan_mode", { fan_mode: "low" });
    await act(async () => {
      // The keys count once the thumb has the focus.
      fireEvent.focus(thumb());
      fireEvent.keyDown(thumb(), { key: "ArrowRight" });
    });
    expect(calls.callClimateService).toHaveBeenLastCalledWith("climate.first_floor", "set_fan_mode", { fan_mode: "medium" });
    expect(thumb()).toHaveAttribute("aria-valuenow", "2");

    // The first step's echo lands after the second went: the slider stays.
    rerender(<ClimateControls unit={fanUnit("low")} />);
    expect(thumb()).toHaveAttribute("aria-valuenow", "2");
    // The second's: in step, and following Home Assistant again.
    rerender(<ClimateControls unit={fanUnit("medium")} />);
    expect(thumb()).toHaveAttribute("aria-valuenow", "2");
    rerender(<ClimateControls unit={fanUnit("high")} />);
    expect(thumb()).toHaveAttribute("aria-valuenow", "3");
  });

  it("a step back to the mode Home Assistant still has is sent too", async () => {
    renderWithProviders(<ClimateControls unit={fanUnit()} />);
    await act(async () => {
      // The keys count once the thumb has the focus.
      fireEvent.focus(thumb());
      fireEvent.keyDown(thumb(), { key: "ArrowRight" });
    });
    await act(async () => {
      fireEvent.focus(thumb());
      fireEvent.keyDown(thumb(), { key: "ArrowLeft" });
    });
    expect(calls.callClimateService.mock.calls.map((c) => c[2])).toEqual([{ fan_mode: "low" }, { fan_mode: "auto" }]);
  });

  it("gives a mode up after 10s without Home Assistant reporting it", async () => {
    const { rerender } = renderWithProviders(<ClimateControls unit={fanUnit()} />);
    await act(async () => {
      // The keys count once the thumb has the focus.
      fireEvent.focus(thumb());
      fireEvent.keyDown(thumb(), { key: "ArrowRight" });
    });
    rerender(<ClimateControls unit={fanUnit()} />);
    expect(thumb()).toHaveAttribute("aria-valuenow", "1");
    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    expect(thumb()).toHaveAttribute("aria-valuenow", "0");
  });
});

describe("ClimateControls' mode", () => {
  // The segment shown as chosen, by its words.
  const chosen = () =>
    document.querySelector('[data-part="item"][data-state="checked"]')?.textContent ?? null;
  const pick = async (label: string) => {
    await act(async () => {
      fireEvent.click(screen.getByRole("radio", { name: label }));
    });
  };
  const offUnit = () => unit({ state: "off", hvacMode: "off", hvacAction: null });

  it("holds a mode it sent until Home Assistant reports it, the steps on the way not showing (0.190.1)", async () => {
    // The LocalThings Samsungs (2026-12-22): Fan picked on a unit that is
    // off, and Home Assistant reports it on in its last mode, heat, 0.4s
    // before it reports fan_only.
    const { rerender } = renderWithProviders(<ClimateControls unit={offUnit()} />);
    expect(chosen()).toBe("Off");
    await pick("Fan");
    expect(calls.callClimateService).toHaveBeenLastCalledWith("climate.first_floor", "set_hvac_mode", { hvac_mode: "fan_only" });
    expect(chosen()).toBe("Fan");
    expect(screen.getByText("Fan running")).toBeInTheDocument();

    // On its way: still Fan, and nothing of heat's.
    rerender(<ClimateControls unit={unit({ hvacAction: null })} />);
    expect(chosen()).toBe("Fan");
    expect(screen.getByText("Fan running")).toBeInTheDocument();
    expect(screen.queryByText("Heating now")).toBeNull();
    // Another report with the mode on the way still heat (its target moving).
    rerender(<ClimateControls unit={unit({ hvacAction: null, targetTemp: 64 })} />);
    expect(chosen()).toBe("Fan");

    // There: in step, and following Home Assistant again.
    rerender(<ClimateControls unit={unit({ state: "fan_only", hvacMode: "fan_only", hvacAction: null })} />);
    expect(chosen()).toBe("Fan");
    rerender(<ClimateControls unit={unit({ state: "cool", hvacMode: "cool", hvacAction: null })} />);
    expect(chosen()).toBe("Cool");
  });

  it("doesn't show the old mode's running while the new one is on its way", async () => {
    // Heating, Fan picked: Home Assistant still says heating until it hears.
    renderWithProviders(<ClimateControls unit={unit()} />);
    expect(screen.getByText("Heating now")).toBeInTheDocument();
    await pick("Fan");
    expect(chosen()).toBe("Fan");
    expect(screen.getByText("Fan running")).toBeInTheDocument();
    expect(screen.queryByText("Heating now")).toBeNull();
  });

  it("a mode picked and picked back before Home Assistant has reported is held to the last", async () => {
    const { rerender } = renderWithProviders(<ClimateControls unit={unit({ hvacAction: null })} />);
    await pick("Fan");
    await pick("Heat");
    expect(calls.callClimateService.mock.calls.map((c) => c[2])).toEqual([{ hvac_mode: "fan_only" }, { hvac_mode: "heat" }]);
    // A report with the mode unchanged, then the first pick's echo: Heat.
    rerender(<ClimateControls unit={unit({ hvacAction: null, targetTemp: 76 })} />);
    rerender(<ClimateControls unit={unit({ state: "fan_only", hvacMode: "fan_only", hvacAction: null })} />);
    expect(chosen()).toBe("Heat");
    rerender(<ClimateControls unit={unit({ hvacAction: null })} />);
    expect(chosen()).toBe("Heat");
  });

  it("gives a mode up after 10s without Home Assistant reporting it", async () => {
    const { rerender } = renderWithProviders(<ClimateControls unit={offUnit()} />);
    await pick("Fan");
    rerender(<ClimateControls unit={unit({ hvacAction: null })} />);
    expect(chosen()).toBe("Fan");
    await act(async () => {
      vi.advanceTimersByTime(10_000);
    });
    expect(chosen()).toBe("Heat");
  });
});
