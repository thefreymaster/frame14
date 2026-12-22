import { act, fireEvent, render, screen } from "@testing-library/react";
import { useLayoutEffect, useRef } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { useScrolledFromTop } from "../../src/hooks/useScrolledFromTop";

// Whether Layout's scroll box (or the window) has left its top — the
// header's hairline. jsdom lays nothing out: `scrollTop` and `scrollY` are
// plain settable properties here, and setting one fires no event, which is
// how a shorter page's clamped scroll looks to the hook.

/**
 * A new page's content moving the scroll of the box it is in as it is
 * committed — after the render that read the snapshot, as a shorter page
 * clamps it.
 */
function Content({ scrollTo }: { scrollTo?: number }) {
  const self = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const box = self.current?.parentElement;
    if (scrollTo !== undefined && box) box.scrollTop = scrollTo;
  }, [scrollTo]);
  return <span ref={self} />;
}

function Probe({
  resetKey,
  scrollTo,
}: {
  resetKey?: unknown;
  scrollTo?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const scrolled = useScrolledFromTop(ref, resetKey);
  return (
    <div ref={ref} data-testid="box" data-scrolled={String(scrolled)}>
      <Content scrollTo={scrollTo} />
    </div>
  );
}

const box = () => screen.getByTestId("box");
const reading = () => box().getAttribute("data-scrolled");

function scrollBoxTo(top: number, { event = true } = {}) {
  act(() => {
    box().scrollTop = top;
    if (event) fireEvent.scroll(box());
  });
}

afterEach(() => {
  window.scrollY = 0;
});

describe("useScrolledFromTop", () => {
  it("is false at the top", () => {
    render(<Probe resetKey="home" />);
    expect(reading()).toBe("false");
  });

  it("follows the box's scroll events", () => {
    render(<Probe resetKey="home" />);
    scrollBoxTo(40);
    expect(reading()).toBe("true");
    scrollBoxTo(0);
    expect(reading()).toBe("false");
  });

  it("counts the window's scroll", () => {
    render(<Probe resetKey="home" />);
    act(() => {
      window.scrollY = 25;
      fireEvent.scroll(window);
    });
    expect(reading()).toBe("true");
  });

  it("takes a negative offset (iOS's rubber band) for the top", () => {
    render(<Probe resetKey="home" />);
    scrollBoxTo(-30);
    expect(reading()).toBe("false");
  });

  it("reads the scroll again after a commit with a new key, with no scroll event", () => {
    const { rerender } = render(<Probe resetKey="home" />);
    scrollBoxTo(40);
    expect(reading()).toBe("true");

    // A new page, shorter: its commit clamps the scroll to the top without
    // a word, after the render has read the old offset.
    rerender(<Probe resetKey="lights" scrollTo={0} />);
    expect(box().scrollTop).toBe(0);
    expect(reading()).toBe("false");

    // And the other way.
    rerender(<Probe resetKey="climate" scrollTo={60} />);
    expect(reading()).toBe("true");
  });

  it("doesn't read it again after a commit with the same key", () => {
    const { rerender } = render(<Probe resetKey="home" />);
    scrollBoxTo(40);
    expect(reading()).toBe("true");

    rerender(<Probe resetKey="home" scrollTo={0} />);
    expect(box().scrollTop).toBe(0);
    expect(reading()).toBe("true");
  });
});
