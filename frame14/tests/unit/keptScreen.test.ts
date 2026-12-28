import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KeptTap } from "../../src/lib/keptScreen";

// The screen kept for the next launch (0.186.0): what is written down of the
// page, when, and how the app takes a kept screen's place. The module has
// state from its load (the takeover, the recorder on Emotion's sheets), so
// each case loads it afresh.
type KeptScreen = typeof import("../../src/lib/keptScreen");
let lib: KeptScreen;

type Kept = { taps: KeptTap[]; nav: { value: string; at: number } | null };
const setKept = (kept: Kept | null) => void ((window as unknown as { __kept?: Kept | null }).__kept = kept);
/** This build of the page, as index.html would have said it. */
const setBuild = (build: string | undefined) => void ((window as unknown as { __build?: string }).__build = build);

/** A page as the app leaves it: #root with a Home card, and an Emotion sheet. */
function page(body = '<div class="home-card"><button data-light-entry="" data-entity="light.a" aria-pressed="true">A</button></div>') {
  document.body.innerHTML = `<div id="root">${body}</div><div id="kept-screen" aria-hidden="true"></div>`;
  const style = document.createElement("style");
  style.setAttribute("data-emotion", "css");
  document.head.appendChild(style);
  return style.sheet as CSSStyleSheet;
}

const savedScreen = () => JSON.parse(localStorage.getItem("kept-screen") ?? "null");

beforeEach(async () => {
  vi.resetModules();
  window.history.replaceState(null, "", "/home");
  document.head.querySelectorAll("style").forEach((el) => el.remove());
  delete document.documentElement.dataset.splash;
  setKept(null);
  setBuild("build-a");
  lib = await import("../../src/lib/keptScreen");
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
  window.history.replaceState(null, "", "/");
});

describe("the styles that are kept", () => {
  it("are Emotion's rules as it wrote them, not as the sheet says them back", () => {
    const sheet = page();
    // A shorthand set from a variable beside one of its longhands: read back
    // from the CSSOM this rule had lost three sides of its padding.
    const rule = ".css-a{padding:var(--gutter);padding-bottom:1rem;}";
    sheet.insertRule(rule, 0);
    sheet.insertRule(".css-b{color:red;}", 1);
    expect(lib.madeCss()).toBe(`${rule}\n.css-b{color:red;}`);
  });

  it("keep the sheets in the document's order, and each rule where it was put", () => {
    const first = page();
    const second = document.createElement("style");
    second.setAttribute("data-emotion", "css-global");
    document.head.appendChild(second);
    (second.sheet as CSSStyleSheet).insertRule(":root{--x:1;}", 0);
    first.insertRule(".b{color:blue;}", 0);
    first.insertRule(".a{color:red;}", 0);
    expect(lib.madeCss()).toBe(".a{color:red;}\n.b{color:blue;}\n:root{--x:1;}");
  });

  it("leave out a stylesheet that isn't Emotion's", () => {
    const sheet = page();
    sheet.insertRule(".a{color:red;}", 0);
    const other = document.createElement("style");
    other.textContent = ".splash{color:blue}";
    document.head.appendChild(other);
    expect(lib.madeCss()).toBe(".a{color:red;}");
  });

  it("are a dev build's as the tag's own text", () => {
    page();
    const dev = document.createElement("style");
    dev.setAttribute("data-emotion", "css");
    dev.textContent = ".dev{color:green;}";
    document.head.appendChild(dev);
    expect(lib.madeCss()).toBe(".dev{color:green;}");
  });

  it("are none when a sheet holds a rule that wasn't seen going in: a wrong screen is worse than none", () => {
    const sheet = page();
    sheet.insertRule(".a{color:red;}", 0);
    sheet.insertRule(".b{color:blue;}", 1);
    // Behind the record's back.
    sheet.deleteRule(0);
    expect(lib.madeCss()).toBeNull();
    expect(lib.saveKeptScreen()).toBe(false);
    expect(savedScreen()).toBeNull();
  });
});

describe("the markup that is kept", () => {
  it("has each rolling number as its text, in a box of the size it had", () => {
    page('<div class="home-card"><p>It is <number-flow-react class="css-n" style="--x:1"></number-flow-react> out</p><number-flow-react></number-flow-react></div>');
    const [temp, other] = Array.from(document.querySelectorAll("number-flow-react")) as (HTMLElement & { _internals?: { ariaLabel: string } })[];
    temp._internals = { ariaLabel: "74" };
    temp.getBoundingClientRect = () => ({ width: 61.5, height: 48 }) as DOMRect;
    other._internals = { ariaLabel: "<5 & rising" };
    other.getBoundingClientRect = () => ({ width: 20, height: 10 }) as DOMRect;

    const html = lib.keptHtml(document.getElementById("root")!);
    expect(html).not.toContain("number-flow-react");
    const shown = document.createElement("div");
    shown.innerHTML = html;
    const [first, second] = Array.from(shown.querySelectorAll<HTMLElement>("[data-kept-number]"));
    expect(first.textContent).toBe("74");
    expect(first.className).toBe("css-n");
    expect(first.style.width).toBe("61.5px");
    expect(first.style.height).toBe("48px");
    expect(first.style.display).toBe("inline-block");
    // What the element wore of its own is still there.
    expect(first.getAttribute("style")).toContain("--x:1");
    expect(second.textContent).toBe("<5 & rising");
    expect(shown.textContent).toContain("It is 74 out");
  });
});

describe("keeping the screen", () => {
  it("writes Home down: its markup, its styles, the window it was drawn for", () => {
    const sheet = page();
    sheet.insertRule(".css-a{color:red;}", 0);
    document.documentElement.dataset.navPlace = "bar";
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T15:00:00Z"));
    expect(lib.saveKeptScreen()).toBe(true);
    expect(savedScreen()).toEqual({
      at: Date.parse("2026-12-14T15:00:00Z"),
      // Its own build's alone: index.html puts up no other's.
      build: "build-a",
      path: "/home",
      w: window.innerWidth,
      h: window.innerHeight,
      fits: false,
      data: { navPlace: "bar", safariBar: null, backdropBlur: null },
      css: ".css-a{color:red;}",
      html: document.getElementById("root")!.innerHTML,
    });
    delete document.documentElement.dataset.navPlace;
  });

  it("says when the board was fitted to the window: such a screen is that height's alone", () => {
    const sheet = page('<div class="home-board" data-fits="true"><div class="home-card"></div></div>');
    sheet.insertRule(".a{color:red;}", 0);
    lib.saveKeptScreen();
    expect(savedScreen().fits).toBe(true);
  });

  it.each([
    ["another page", () => window.history.replaceState(null, "", "/lights")],
    ["a page with nothing drawn", () => void (document.getElementById("root")!.innerHTML = "")],
    ["a board still on its placeholders' way in (no card)", () => void (document.getElementById("root")!.innerHTML = "<p>…</p>")],
    ["the launch's splash still up", () => void (document.documentElement.dataset.splash = "out")],
    ["a kept screen still over the page", () => void (document.getElementById("kept-screen")!.innerHTML = "<div></div>")],
    ["a tile waiting on its light", () => document.querySelector("[data-light-entry]")!.setAttribute("aria-busy", "true")],
    ["the board being arranged", () => void (document.getElementById("root")!.innerHTML = '<div class="home-board" data-editing="true"><div class="home-card"></div></div>')],
    ["a weather alert on Home: an old warning is worse than none", () => void (document.getElementById("root")!.innerHTML = '<div class="home-card"><div data-weather-alert="Flood Warning"></div></div>')],
    ["a drawer open over the page", () => document.body.insertAdjacentHTML("beforeend", '<div data-scope="dialog" data-state="open"></div>')],
  ])("doesn't keep %s", (_what, arrange) => {
    const sheet = page();
    sheet.insertRule(".a{color:red;}", 0);
    arrange();
    expect(lib.saveKeptScreen()).toBe(false);
    expect(savedScreen()).toBeNull();
  });

  it("keeps a drawer's page again once the drawer has closed", () => {
    const sheet = page();
    sheet.insertRule(".a{color:red;}", 0);
    document.body.insertAdjacentHTML("beforeend", '<div data-scope="dialog" data-state="closed"></div>');
    expect(lib.saveKeptScreen()).toBe(true);
  });

  it("keeps nothing, and drops what it had, when the screen is too much to read at every start", () => {
    const sheet = page(`<div class="home-card">${"x".repeat(1_600_000)}</div>`);
    sheet.insertRule(".a{color:red;}", 0);
    localStorage.setItem("kept-screen", "{}");
    expect(lib.saveKeptScreen()).toBe(false);
    expect(localStorage.getItem("kept-screen")).toBeNull();
  });

  it("is kept as the page is left", () => {
    const sheet = page();
    sheet.insertRule(".a{color:red;}", 0);
    lib.watchKeptScreen();
    window.dispatchEvent(new Event("pagehide"));
    expect(savedScreen()?.path).toBe("/home");
  });
});

describe("the app taking a kept screen's place", () => {
  /** A kept screen up over the page, as index.html leaves it. */
  function keptScreenUp(kept: Kept) {
    page();
    document.getElementById("kept-screen")!.innerHTML = '<div data-page-room=""><button data-light-entry="" data-entity="light.a">A</button></div>';
    const css = document.createElement("style");
    css.id = "kept-screen-css";
    document.head.appendChild(css);
    setKept(kept);
  }
  const tap = (over: Partial<KeptTap> = {}): KeptTap => ({
    entity: "light.a",
    service: "turn_on",
    at: Date.now(),
    result: Promise.resolve({ ok: true }),
    ...over,
  });

  it("removes the layer and the styles that came with it", () => {
    keptScreenUp({ taps: [], nav: null });
    expect(lib.keptScreenUp()).toBe(true);
    lib.takeOver();
    expect(document.getElementById("kept-screen")!.childElementCount).toBe(0);
    expect(document.getElementById("kept-screen-css")).toBeNull();
    expect(lib.keptScreenUp()).toBe(false);
  });

  it("leaves the page scrolled to where the kept screen had been", () => {
    keptScreenUp({ taps: [], nav: null });
    document.getElementById("root")!.innerHTML = '<div data-page-room=""></div>';
    document.querySelector<HTMLElement>("#kept-screen [data-page-room]")!.scrollTop = 240;
    lib.takeOver();
    expect(document.querySelector<HTMLElement>("#root [data-page-room]")!.scrollTop).toBe(240);
  });

  it("says from a tile's first render what a tapped light is on its way to", () => {
    keptScreenUp({ taps: [tap({ service: "turn_off" })], nav: null });
    expect(lib.keptTapTarget("light.a")).toBe("off");
    expect(lib.keptTapTarget("light.b")).toBeNull();
  });

  it("hands a light's tap to every tile of that light as it takes over", () => {
    const made = tap();
    keptScreenUp({ taps: [made], nav: null });
    const adopt = vi.fn();
    const twin = vi.fn();
    const other = vi.fn();
    lib.adoptKeptTap("light.a", adopt);
    lib.adoptKeptTap("light.a", twin);
    lib.adoptKeptTap("light.b", other);
    // Not while the kept screen is still up: a tap may yet come.
    expect(adopt).not.toHaveBeenCalled();
    lib.takeOver();
    expect(adopt).toHaveBeenCalledTimes(1);
    expect(adopt).toHaveBeenCalledWith(made);
    // The same light's other tile waits on it too — on its own it would
    // spin until its time ran out.
    expect(twin).toHaveBeenCalledWith(made);
    expect(other).not.toHaveBeenCalled();
  });

  it("hands over a tap that landed after the tile had mounted under the kept screen", () => {
    const kept: Kept = { taps: [], nav: null };
    keptScreenUp(kept);
    const adopt = vi.fn();
    lib.adoptKeptTap("light.a", adopt);
    kept.taps.push(tap());
    lib.takeOver();
    expect(adopt).toHaveBeenCalledTimes(1);
  });

  it("hands a tile mounted after the takeover its tap at once, and stops waiting when told", () => {
    const kept: Kept = { taps: [tap()], nav: null };
    keptScreenUp(kept);
    const left = vi.fn();
    lib.adoptKeptTap("light.a", left)();
    lib.takeOver();
    expect(left).not.toHaveBeenCalled();
    const late = vi.fn();
    lib.adoptKeptTap("light.a", late);
    expect(late).toHaveBeenCalledTimes(1);
  });

  it("lets a tap go that is older than a tile would still be waiting on", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T15:00:00Z"));
    keptScreenUp({ taps: [tap({ at: Date.now() - lib.TAP_CARRIED_MS - 1 })], nav: null });
    const adopt = vi.fn();
    lib.adoptKeptTap("light.a", adopt);
    lib.takeOver();
    expect(adopt).not.toHaveBeenCalled();
    expect(lib.keptTapTarget("light.a")).toBeNull();
  });

  it("is done with a tap once the light is where it was asked to be", () => {
    const made = tap({ service: "turn_off" });
    keptScreenUp({ taps: [made], nav: null });
    lib.takeOver();
    // Still on: a tile mounting now waits with the rest.
    lib.keptTapReached("light.a", "on");
    lib.keptTapReached("light.b", "off");
    expect(lib.keptTapTarget("light.a")).toBe("off");
    lib.keptTapReached("light.a", "off");
    expect(lib.keptTapTarget("light.a")).toBeNull();
    const late = vi.fn();
    lib.adoptKeptTap("light.a", late);
    expect(late).not.toHaveBeenCalled();
  });

  it("works out what came of a tap once, sending it again only if its request never got out", async () => {
    const sent = tap({ result: Promise.resolve({ ok: true }) });
    const resend = vi.fn(async () => ({ ok: true as const }));
    await expect(lib.keptTapOutcome(sent, resend)).resolves.toEqual({ ok: true });
    expect(resend).not.toHaveBeenCalled();

    const lost = tap({ result: Promise.resolve({ ok: false, retry: true, error: "" }) });
    const again = vi.fn(async () => ({ ok: true as const }));
    // Two tiles of the one light ask: one call goes out again.
    const [first, second] = await Promise.all([lib.keptTapOutcome(lost, again), lib.keptTapOutcome(lost, again)]);
    expect(again).toHaveBeenCalledTimes(1);
    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true });
    expect(lost.settled).toBeUndefined();
  });

  it("is done with a tap that was refused, and has it said once", async () => {
    const refused = tap({ result: Promise.resolve({ ok: false, error: "The bulb isn't answering" }) });
    keptScreenUp({ taps: [refused], nav: null });
    lib.takeOver();
    await expect(lib.keptTapOutcome(refused, vi.fn())).resolves.toEqual({ ok: false, error: "The bulb isn't answering" });
    expect(lib.keptTapTarget("light.a")).toBeNull();
    expect(lib.sayKeptTapOnce(refused)).toBe(true);
    expect(lib.sayKeptTapOnce(refused)).toBe(false);
  });

  it("clicks the nav entry that was tapped — the one in sight, of the bar's and the rail's", () => {
    keptScreenUp({ taps: [], nav: { value: "/lights", at: Date.now() } });
    document.getElementById("root")!.innerHTML =
      '<nav data-nav="bar"><button role="tab" data-value="/home"></button><button role="tab" data-value="/lights" id="bar"></button></nav>' +
      '<nav data-nav="rail"><button role="tab" data-value="/lights" id="rail"></button></nav>';
    const clicked: string[] = [];
    document.querySelectorAll<HTMLElement>("#root [role=tab]").forEach((el) => el.addEventListener("click", () => clicked.push(el.id || el.dataset.value!)));
    // jsdom lays nothing out: say which is on screen.
    Object.defineProperty(document.getElementById("rail")!, "offsetParent", { value: document.body });
    lib.takeOver();
    expect(clicked).toEqual(["rail"]);
  });

  it("follows no nav tap that is stale, and none when none was made", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T15:00:00Z"));
    keptScreenUp({ taps: [], nav: { value: "/lights", at: Date.now() - lib.NAV_FOLLOWED_MS - 1 } });
    document.getElementById("root")!.innerHTML = '<nav data-nav="bar"><button role="tab" data-value="/lights"></button></nav>';
    const click = vi.fn();
    document.querySelector("#root [role=tab]")!.addEventListener("click", click);
    lib.takeOver();
    expect(click).not.toHaveBeenCalled();
  });

  it("is a no-op on a launch that had no kept screen, but for telling the tiles", () => {
    page();
    setKept(null);
    const adopt = vi.fn();
    // No kept screen up: asked at once, and there is nothing.
    lib.adoptKeptTap("light.a", adopt);
    expect(() => lib.takeOver()).not.toThrow();
    expect(adopt).not.toHaveBeenCalled();
  });
});
