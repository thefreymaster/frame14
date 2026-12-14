import { afterEach, describe, expect, it, vi } from "vitest";
import { startPathFor } from "../../src/lib/startPath";

// The address the app starts on (0.185.1): the home-screen icon opens "/",
// and the router's redirect to /home was a render of its own.
describe("the address the app starts on", () => {
  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("is /home for the start URL, and nothing else's business", () => {
    expect(startPathFor("/")).toBe("/home");
    expect(startPathFor("/home")).toBeNull();
    expect(startPathFor("/lights")).toBeNull();
    expect(startPathFor("/control/display")).toBeNull();
  });

  it("is put in the address as the module loads, with what followed the path, and no new history entry", async () => {
    window.history.replaceState({ kept: true }, "", "/?tab=x#there");
    const entries = window.history.length;
    vi.resetModules();
    await import("../../src/lib/startPath");
    expect(window.location.pathname).toBe("/home");
    expect(window.location.search).toBe("?tab=x");
    expect(window.location.hash).toBe("#there");
    expect(window.history.state).toEqual({ kept: true });
    expect(window.history.length).toBe(entries);
  });

  it("leaves any other address as it is", async () => {
    window.history.replaceState(null, "", "/lights");
    vi.resetModules();
    await import("../../src/lib/startPath");
    expect(window.location.pathname).toBe("/lights");
  });
});
