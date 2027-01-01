import { createEvent, fireEvent } from "@testing-library/react";
import { vi } from "vitest";

// A PinchZoom in jsdom: fingers as events with times of their own (jsdom's are
// the clock's), and the scale read off the content's inline transform.

export const part = (container: HTMLElement, selector: string) => {
  const el = container.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`no ${selector}`);
  return el;
};

export const scaleOf = (container: HTMLElement) => {
  const transform = part(container, ".react-transform-component").style.transform;
  return Number(/scale\(([\d.]+)\)/.exec(transform)?.[1] ?? 1);
};

/** The reduced motion query matches, and no other. */
export function reducedMotion() {
  window.matchMedia = vi.fn().mockImplementation((media: string) => ({
    matches: media.includes("reduced-motion"),
    media,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
}

interface Point {
  x: number;
  y: number;
}

const finger = ({ x, y }: Point) => ({ clientX: x, clientY: y });

function touch(container: HTMLElement, type: "touchStart" | "touchEnd", at: number, init: TouchEventInit) {
  const target = part(container, ".react-transform-wrapper");
  const event = createEvent[type](target, init);
  Object.defineProperty(event, "timeStamp", { value: at });
  fireEvent(target, event);
  return event;
}

export const fingersDown = (container: HTMLElement, at: number, points: Point[]) =>
  touch(container, "touchStart", at, { touches: points.map(finger) as unknown as Touch[] });

export const fingersUp = (container: HTMLElement, at: number, point: Point) =>
  touch(container, "touchEnd", at, { touches: [], changedTouches: [finger(point)] as unknown as Touch[] });

/** One finger down at `at` and up `held` ms later, at `to` if it moved. Returns the touchend. */
export function tap(
  container: HTMLElement,
  { at, x = 50, y = 50, held = 30, to }: { at: number; x?: number; y?: number; held?: number; to?: Point },
) {
  fingersDown(container, at, [{ x, y }]);
  return fingersUp(container, at + held, to ?? { x, y });
}
