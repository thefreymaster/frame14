import { act, createEvent, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PinchZoom } from "../../src/components/PinchZoom";
import { renderWithProviders } from "./helpers/render";
import { fingersDown, fingersUp, part, reducedMotion, scaleOf, tap } from "./helpers/zoom";

// jsdom has no layout: what is held here is the scale the picture is given.
// Reduced motion, so a zoom is there at once.
const matchMedia = window.matchMedia;

beforeEach(() => reducedMotion());
afterEach(() => {
  window.matchMedia = matchMedia;
  Reflect.deleteProperty(navigator, "maxTouchPoints");
});

const show = (whole = false) => {
  const { container } = renderWithProviders(
    <PinchZoom whole={whole}>
      <img alt="picture" />
      <video />
    </PinchZoom>,
  );
  return container;
};

describe("PinchZoom", () => {
  it("a double tap enlarges the picture to 2.5 and another puts it back", () => {
    const page = show();
    expect(scaleOf(page)).toBe(1);
    expect(tap(page, { at: 1000 }).defaultPrevented).toBe(false);
    expect(scaleOf(page)).toBe(1);
    // The second tap makes no mouse events, which would undo the zoom.
    expect(tap(page, { at: 1150 }).defaultPrevented).toBe(true);
    expect(scaleOf(page)).toBe(2.5);

    tap(page, { at: 3000 });
    tap(page, { at: 3150 });
    expect(scaleOf(page)).toBe(1);
  });

  it("two taps far apart on the picture are not a double tap", () => {
    const page = show();
    tap(page, { at: 1000, x: 50 });
    tap(page, { at: 1150, x: 150 });
    expect(scaleOf(page)).toBe(1);
  });

  it("two taps too far apart in time are not a double tap", () => {
    const page = show();
    tap(page, { at: 1000 });
    tap(page, { at: 1400 });
    expect(scaleOf(page)).toBe(1);
  });

  it("two presses held too long are not a double tap", () => {
    const page = show();
    tap(page, { at: 1000, held: 400 });
    tap(page, { at: 1500, held: 400 });
    expect(scaleOf(page)).toBe(1);
  });

  it("two quick swipes are not a double tap", () => {
    const page = show();
    tap(page, { at: 1000, to: { x: 50, y: 20 } });
    tap(page, { at: 1150, to: { x: 50, y: 20 } });
    expect(scaleOf(page)).toBe(1);
  });

  it("a tap and then two fingers are not a double tap", () => {
    const page = show();
    tap(page, { at: 1000 });
    fingersDown(page, 1100, [{ x: 50, y: 50 }]);
    fingersDown(page, 1110, [{ x: 50, y: 50 }, { x: 60, y: 60 }]);
    fingersUp(page, 1150, { x: 50, y: 50 });
    expect(scaleOf(page)).toBe(1);
  });

  it("a double click does what a double tap does", () => {
    const page = show();
    fireEvent.doubleClick(part(page, ".react-transform-wrapper"), { clientX: 50, clientY: 50 });
    expect(scaleOf(page)).toBe(2.5);
    fireEvent.doubleClick(part(page, ".react-transform-wrapper"), { clientX: 50, clientY: 50 });
    expect(scaleOf(page)).toBe(1);
  });

  it("with `whole`, the content takes the picture's own shape, a still's and a video's", () => {
    const page = show(true);
    const content = part(page, ".react-transform-component");
    const still = part(page, "img");
    Object.defineProperties(still, { naturalWidth: { value: 400 }, naturalHeight: { value: 300 } });
    fireEvent.load(still);
    expect(parseFloat(content.style.aspectRatio)).toBeCloseTo(4 / 3, 3);

    const video = part(page, "video");
    Object.defineProperties(video, { videoWidth: { value: 1920 }, videoHeight: { value: 800 } });
    fireEvent(video, createEvent("loadedmetadata", video));
    expect(parseFloat(content.style.aspectRatio)).toBeCloseTo(2.4, 3);
  });

  const safariPinch = (page: HTMLElement) =>
    act(() => {
      for (const [type, scale] of [
        ["gesturestart", 1],
        ["gesturechange", 2],
      ] as const) {
        const e = new Event(type, { bubbles: true, cancelable: true });
        part(page, ".react-transform-wrapper").dispatchEvent(Object.assign(e, { scale, clientX: 50, clientY: 50 }));
      }
    });

  it("a Mac's Safari pinch enlarges the picture", () => {
    const page = show();
    safariPinch(page);
    expect(scaleOf(page)).toBe(2);
  });

  it("the same events on a touch screen are left alone: the fingers are already read", () => {
    Object.defineProperty(navigator, "maxTouchPoints", { value: 5, configurable: true });
    const page = show();
    safariPinch(page);
    expect(scaleOf(page)).toBe(1);
  });
});
