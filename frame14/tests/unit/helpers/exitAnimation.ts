import { fireEvent, waitFor } from "@testing-library/react";

/**
 * Waits for `done` to hold while ending an exit animation the way a browser
 * would once it has played. Since jsdom 31 (its own CSS engine)
 * `getComputedStyle` reads `animation-name` from the rules Emotion inserts, so
 * zag sees the closing animation Chakra gives a collapsible's content or a
 * dialog and waits for its `animationend` — but jsdom runs no animations, and
 * that event never comes by itself. zag looks for the animation a frame or
 * more after the close (when it finds one depends on when the closed styles
 * land), so the event is sent on every try until `done` passes; one sent
 * before zag is listening is heard by nobody, as in a browser.
 */
export async function endExitAnimation(el: Element, done: () => void) {
  await waitFor(() => {
    fireEvent.animationEnd(el);
    done();
  });
}

/** The content a collapsible's trigger controls (its `aria-controls`). */
export function collapsibleContent(trigger: Element): Element {
  const id = trigger.getAttribute("aria-controls");
  const el = id ? document.getElementById(id) : null;
  if (!el) throw new Error("the trigger controls no content on the page");
  return el;
}
