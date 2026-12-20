import { act, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "./helpers/render";

const state = vi.hoisted(() => ({
  status: "connected" as "connecting" | "connected" | "disconnected",
  reloadApp: vi.fn(),
  infoAsked: [] as boolean[],
}));
vi.mock("../../src/hooks/useSocket", () => ({
  useSocket: () => ({ status: state.status, connected: state.status === "connected" }),
}));
vi.mock("../../src/hooks/useConnectionInfo", () => ({
  useConnectionInfo: (open: boolean) => {
    state.infoAsked.push(open);
    return { data: undefined };
  },
}));
vi.mock("../../src/lib/appVersion", () => ({
  RUNNING_VERSION: "0.158.0",
  reloadApp: state.reloadApp,
}));
vi.mock("../../src/lib/connection", () => ({
  useConnectionSince: () => Date.now(),
  connectionLabel: (s: string) =>
    s === "connected" ? "Connected" : s === "disconnected" ? "Disconnected" : "Reconnecting…",
}));
vi.mock("../../src/lib/socket", () => ({
  socket: {
    io: { engine: { transport: { name: "websocket" } } },
    timeout: () => ({ emit: vi.fn() }),
  },
}));

import { ConnectionMenu } from "../../src/components/ConnectionMenu";

async function openMenu(label: string) {
  renderWithProviders(<ConnectionMenu />);
  await act(async () => {
    screen.getByRole("button", { name: label }).click();
  });
  await waitFor(() => expect(screen.getByText("Round trip")).toBeInTheDocument());
}

const reload = () => screen.queryByRole("button", { name: "Reload" });

beforeEach(() => {
  state.reloadApp.mockReset();
  state.infoAsked = [];
  // Settings' Advanced switch on (0.189.0): the menu as it was.
  localStorage.setItem("advanced-settings", "on");
});

// 0.189.0, the user: "Hide everything in the connection dialog except the
// connected" without Settings' Advanced switch.
describe("the connection menu without Advanced", () => {
  it("says the status alone, asks the server nothing and has no Reload", async () => {
    localStorage.removeItem("advanced-settings");
    state.status = "connected";
    renderWithProviders(<ConnectionMenu />);
    await act(async () => {
      screen.getByRole("button", { name: "Connected" }).click();
    });
    await waitFor(() => expect(screen.getByText("Status")).toBeInTheDocument());
    for (const label of ["Since", "Round trip", "Transport", "This device", "Server", "Home Assistant", "Version"]) {
      expect(screen.queryByText(label), label).toBeNull();
    }
    expect(reload()).toBeNull();
    expect(state.infoAsked).not.toContain(true);
  });
});

describe("the connection menu's Reload", () => {
  it.each([
    ["connected", "Connected"],
    ["connecting", "Reconnecting…"],
    ["disconnected", "Disconnected"],
  ] as const)("is offered while %s, and reloads the page", async (status, label) => {
    state.status = status;
    await openMenu(label);
    await act(async () => {
      reload()!.click();
    });
    expect(state.reloadApp).toHaveBeenCalledTimes(1);
  });
});
