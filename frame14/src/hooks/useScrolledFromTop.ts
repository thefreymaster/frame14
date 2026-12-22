import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";

/**
 * Whether the scroll container in `ref` has scrolled away from its top, so
 * its content runs under whatever is fixed over it (the header's hairline
 * edge). Read from the element itself (useSyncExternalStore over its scroll
 * events), so it is right however the position got there. Negative offsets
 * (iOS's rubber band) count as the top. The window's scroll counts too (since
 * 0.117.1): in Safari on an iPhone the document scrolls, not the element.
 *
 * It is read again whenever `resetKey` changes, because a route change swaps
 * the content and a shorter page clamps the scroll back to the top with no
 * scroll event to say so. The store keeps the change handler React hands its
 * `subscribe`, and an effect on the key calls it after the commit: React
 * reads the snapshot and renders again if it differs. The key isn't a
 * dependency of `subscribe` (a new subscription was how this was done until
 * 0.189.3): the React Compiler memoises `subscribe` on what it reads, `ref`,
 * and would drop a dependency it doesn't use — an effect's list it keeps as
 * written.
 */
export function useScrolledFromTop(
  ref: RefObject<HTMLElement | null>,
  resetKey?: unknown,
): boolean {
  const listener = useRef<(() => void) | null>(null);
  const subscribe = (onChange: () => void) => {
    const el = ref.current;
    listener.current = onChange;
    window.addEventListener("scroll", onChange, { passive: true });
    el?.addEventListener("scroll", onChange, { passive: true });
    return () => {
      if (listener.current === onChange) listener.current = null;
      window.removeEventListener("scroll", onChange);
      el?.removeEventListener("scroll", onChange);
    };
  };
  const getSnapshot = () =>
    (ref.current?.scrollTop ?? 0) > 0 || window.scrollY > 0;
  const scrolled = useSyncExternalStore(subscribe, getSnapshot, () => false);
  useEffect(() => {
    listener.current?.();
  }, [resetKey]);
  return scrolled;
}
