// The motion watcher with no route helper (`route_entity` empty): the add-on
// keeps the last view itself, so motion brings the frames back to the page
// they were last sent to instead of throwing them Home. ha-socket.js against
// the stub Home Assistant over a real WebSocket, as ha-socket.test.js does.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createStub } from "../stub/stub-ha.mjs";

const PORT = 8398;
const MOTION = "binary_sensor.kitchen_motion_sensor_motion";
const ROUTE = "input_select.oledos_route";

vi.mock("../../config.js", async (orig) => ({
  ...(await orig()),
  HA_URL: `http://127.0.0.1:${PORT}`,
  HA_TOKEN: "test-token",
}));
vi.mock("../../entities.js", () => ({
  ENTITIES: {
    lights: [],
    lightAreas: [],
    climate: [],
    climateNames: {},
    energy: {},
    circuits: { main: "", balance: "", items: [] },
    vacuums: [],
    fans: [],
    mediaPlayer: "",
    printer: "",
    teamTracker: [],
    person: "",
    camera: "",
    cameras: [],
    motion: MOTION,
    route: "",
    scenes: [],
  },
}));

/** Waits for `check` to come true. */
async function until(check, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error("timed out waiting");
}

let stub;
let io;
let changeView;
let routeBefore;

/** One motion event: on, then off again for the next case. */
async function motion() {
  stub.setState(MOTION, "on");
  await until(() => io.emit.mock.calls.some(([name]) => name === "change_view"));
  stub.setState(MOTION, "off");
}

beforeAll(async () => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  stub = await createStub({ port: PORT });
  routeBefore = stub.getState(ROUTE).state;
  const ha = await import("../../ha-socket.js");
  ({ changeView } = await import("../../routes/views.js"));
  io = { currentView: "home", emit: vi.fn(), to: vi.fn(() => ({ emit: vi.fn() })) };
  await new Promise((primed) => ha.startHaSocket(io, { onPrimed: primed, lights: () => [] }));
});

afterAll(async () => {
  await stub.close();
});

beforeEach(() => {
  io.emit.mockClear();
});

describe("motion with no route helper", () => {
  it("puts the frames on home when nothing has been sent anywhere yet", async () => {
    io.currentView = "blank";
    await motion();
    expect(io.emit).toHaveBeenCalledWith("change_view", "home");
  });

  it("brings them back to the view they were last sent to", async () => {
    changeView(io, "photos");
    io.emit.mockClear();
    io.currentView = "blank";
    await motion();
    expect(io.emit).toHaveBeenCalledWith("change_view", "photos");
    expect(io.emit).not.toHaveBeenCalledWith("change_view", "home");
  });

  it("never remembers a blank view", async () => {
    changeView(io, "photos");
    changeView(io, "blank");
    io.emit.mockClear();
    await motion();
    expect(io.emit).toHaveBeenCalledWith("change_view", "photos");
  });

  it("leaves the helper alone: Home Assistant's state is never written", () => {
    expect(stub.getState(ROUTE).state).toBe(routeBefore);
  });
});
