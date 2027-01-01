import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "./helpers/render";
import { part, reducedMotion, scaleOf } from "./helpers/zoom";

// The video stood in for (it would ask the server for a stream), its way of
// giving up kept for the test to call.
const video = vi.hoisted(() => ({ fail: () => {} }));

vi.mock("../../src/components/CameraVideo", () => ({
  CameraVideo: ({ onFail }: { onFail: () => void }) => {
    video.fail = onFail;
    return <video data-testid="video" />;
  },
}));

import { CameraFeed } from "../../src/components/CameraFeed";

const matchMedia = window.matchMedia;
beforeEach(() => {
  reducedMotion();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  window.matchMedia = matchMedia;
});

describe("CameraFeed", () => {
  it("the zoom stays from live to stills, and from one still to the next", () => {
    const { container } = renderWithProviders(<CameraFeed entityId="camera.porch" />);
    const content = part(container, ".react-transform-component");
    expect(content).toContainElement(screen.getByTestId("video"));
    fireEvent.doubleClick(content);
    expect(scaleOf(container)).toBe(2.5);

    act(() => video.fail());
    const first = part(container, "img");
    expect(content).toContainElement(first);
    const src = first.getAttribute("src");
    fireEvent.load(first);
    act(() => vi.advanceTimersByTime(5_000));
    // The same element with the next picture's address, not a new one.
    const next = part(container, "img");
    expect(next).toBe(first);
    expect(next.getAttribute("src")).not.toBe(src);
    expect(part(container, ".react-transform-component")).toBe(content);
    expect(scaleOf(container)).toBe(2.5);
  });

  it("while it connects the spinner lies over the picture, after the zoom", () => {
    const { container } = renderWithProviders(<CameraFeed entityId="camera.porch" />);
    const zoom = part(container, "[data-pinch-zoom]");
    const spinner = screen.getByLabelText("Connecting to the camera");
    expect(zoom.compareDocumentPosition(spinner)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("an unavailable camera's words and Retry are outside the zoom", () => {
    const { container } = renderWithProviders(<CameraFeed entityId="camera.porch" />);
    act(() => video.fail());
    fireEvent.error(part(container, "img"));
    const zoom = part(container, "[data-pinch-zoom]");
    expect(zoom).not.toContainElement(screen.getByText("Camera unavailable"));
    expect(zoom).not.toContainElement(screen.getByRole("button", { name: "Retry" }));
  });
});
