import { afterEach, describe, expect, it, vi } from "vitest";
import { arrivalOf, searchWithoutArrival, startPathFor } from "../../src/lib/startPath";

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

  // 0.186.0: the prefix a navigation wears to be answered by the server.
  it("is the page a /fresh address names", () => {
    expect(startPathFor("/fresh/lights")).toBe("/lights");
    expect(startPathFor("/fresh/control/display")).toBe("/control/display");
    expect(startPathFor("/fresh")).toBe("/home");
    expect(startPathFor("/fresh/")).toBe("/home");
    expect(startPathFor("/fresh/home")).toBe("/home");
    // A page whose name only begins that way is itself.
    expect(startPathFor("/freshwater")).toBeNull();
  });

  it("never makes a /fresh address one that names a host", () => {
    // "//elsewhere.example/x" as an address is another site's, which the
    // history refuses with an error — and the app with it.
    expect(startPathFor("/fresh//elsewhere.example/x")).toBe("/elsewhere.example/x");
    expect(startPathFor("/fresh///")).toBe("/home");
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

  // 0.187.3: the app's own reload says in the address how many it has made
  // in a row and why (lib/shell); the page reads it and takes it off.
  it("reads a /fresh address's step and reason, and no other address's", () => {
    expect(arrivalOf("/fresh/home", "?step=2&why=version")).toEqual({ step: 2, why: "version" });
    expect(arrivalOf("/fresh", "?step=1&why=script")).toEqual({ step: 1, why: "script" });
    expect(arrivalOf("/fresh/home", "")).toEqual({ step: 0, why: null });
    expect(arrivalOf("/fresh/home", "?step=nope")).toEqual({ step: 0, why: null });
    expect(arrivalOf("/fresh/home", "?step=-3")).toEqual({ step: 0, why: null });
    expect(arrivalOf("/home", "?step=2&why=version")).toEqual({ step: 0, why: null });
  });

  it("takes them off a /fresh address's query, and keeps the rest", () => {
    expect(searchWithoutArrival("/fresh/home", "?step=2&why=version")).toBe("");
    expect(searchWithoutArrival("/fresh/energy", "?tab=solar&step=1&why=tap")).toBe("?tab=solar");
    expect(searchWithoutArrival("/home", "?step=2")).toBe("?step=2");
  });

  it("puts the page in the address without them, and remembers what it was reached with", async () => {
    window.history.replaceState(null, "", "/fresh/lights?step=2&why=version#here");
    vi.resetModules();
    const { arrival } = await import("../../src/lib/startPath");
    expect(window.location.pathname).toBe("/lights");
    expect(window.location.search).toBe("");
    expect(window.location.hash).toBe("#here");
    expect(arrival).toEqual({ step: 2, why: "version" });
  });

  it("leaves any other address as it is", async () => {
    window.history.replaceState(null, "", "/lights");
    vi.resetModules();
    await import("../../src/lib/startPath");
    expect(window.location.pathname).toBe("/lights");
  });
});
