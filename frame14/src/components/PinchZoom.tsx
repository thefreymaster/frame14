import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type SyntheticEvent,
  type TouchEvent,
} from "react";
import { Box } from "@chakra-ui/react";
import {
  TransformComponent,
  TransformWrapper,
  type ReactZoomPanPinchContentRef,
} from "react-zoom-pan-pinch";

/** The most a picture is enlarged. */
const MOST = 5;
/** What a double tap or a double click enlarges it to, and how long that takes. */
const TAP_ZOOM = 2.5;
const TAP_ZOOM_MS = 200;
/** A tap: no longer than this, and no further than this from where it began (px). */
const TAP_MS = 250;
const TAP_STILL_PX = 10;
/** A double tap: the second finger down this soon after the first tap, this near to it. */
const BETWEEN_TAPS_MS = 300;
const TAPS_NEAR_PX = 40;

// A finger that can't move the picture any further that way is the page's, to
// scroll by: so is every one-finger swipe on a picture shown whole. No glide
// after a drag: the library's goes on even when the finger had come to rest.
const PANNING = {
  releaseAtBounds: true,
  velocityDisabled: true,
  allowMiddleClickPan: false,
  allowRightClickPan: false,
};
// A trackpad's pinch comes as a wheel with Ctrl held; a plain wheel is the page's.
const WHEEL = { wheelDisabled: true };
// Ours, below: the library's stops part-way when the second tap is a quick one
// (the mouse event the browser makes of that tap cancels the zoom it began),
// and takes two quick flicks of the page for a double tap.
const DOUBLE_CLICK = { disabled: true };
// Never smaller than whole or larger than MOST, not even while the fingers are
// down: a touch the system takes away mid-pinch would leave it there.
const LIMITS = { size: 0 };
// Turned or resized, the picture is back in its place at once.
const ALIGNMENT = { animationTime: 0 };
const FILL: CSSProperties = { width: "100%", height: "100%" };

interface Tap {
  x: number;
  y: number;
  at: number;
}

/** What Safari sends for a trackpad's pinch on a Mac; no other browser has it. */
interface SafariGesture extends Event {
  scale: number;
  clientX: number;
  clientY: number;
}

const apart = (a: Tap, b: Tap) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * A camera's picture that two fingers enlarge, up to MOST times (0.196.0, the
 * user: "Allow for pinch to zoom for camera views as well as the 3d printer
 * camera view"). The app turns the browser's own page zoom off (index.html,
 * index.css), so this zooms the picture in its box: one finger then moves it,
 * a double tap or double click goes to TAP_ZOOM and back, and on a computer
 * a trackpad's pinch and a drag do the same. It fills the box it is in
 * (absolute), which clips it.
 *
 * `whole`: the picture keeps its own shape, centred in the box, so enlarged
 * it can't be dragged off into the black round it (a full screen, whose box
 * is not the picture's shape). Without it the content is the box, and the
 * picture inside fits it as it did.
 */
export function PinchZoom({ whole = false, children }: { whole?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const zoom = useRef<ReactZoomPanPinchContentRef>(null);
  const down = useRef<Tap | null>(null);
  const tapped = useRef<Tap | null>(null);
  const [ratio, setRatio] = useState(16 / 9);

  function toggle(x: number, y: number) {
    const picture = zoom.current;
    if (!picture) return;
    const ms = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : TAP_ZOOM_MS;
    // `instance.state`: the handle's own `state` is from when it was made.
    if (picture.instance.state.scale > 1.01) void picture.resetTransform(ms);
    else void picture.zoomToPoint(TAP_ZOOM, x, y, ms);
  }

  function onTouchStart(e: TouchEvent) {
    const finger = e.touches[0];
    down.current = e.touches.length === 1 ? { x: finger.clientX, y: finger.clientY, at: e.timeStamp } : null;
  }

  // Bubbling, not capture: the library's own listener must have ended its pan first.
  function onTouchEnd(e: TouchEvent) {
    const from = down.current;
    const before = tapped.current;
    const finger = e.changedTouches[0];
    const tap = { x: finger.clientX, y: finger.clientY, at: e.timeStamp };
    const isTap = from !== null && tap.at - from.at < TAP_MS && apart(from, tap) < TAP_STILL_PX;
    down.current = null;
    tapped.current = isTap ? tap : null;
    if (!isTap || !before || from.at - before.at > BETWEEN_TAPS_MS || apart(before, tap) > TAPS_NEAR_PX) return;
    tapped.current = null;
    // No mouse events made of this tap: a mousedown would cancel the zoom, a dblclick undo it.
    if (e.cancelable) e.preventDefault();
    toggle(tap.x, tap.y);
  }

  // The picture's own shape, once it has one (load and loadedmetadata don't bubble).
  function measure(e: SyntheticEvent) {
    const el = e.target;
    let w = 0;
    let h = 0;
    if (el instanceof HTMLVideoElement) {
      w = el.videoWidth;
      h = el.videoHeight;
    } else if (el instanceof HTMLImageElement) {
      w = el.naturalWidth;
      h = el.naturalHeight;
    }
    if (w > 0 && h > 0) setRatio(w / h);
  }

  // A Mac's Safari. An iPhone sends these too, beside the touches the library has already taken.
  useEffect(() => {
    const el = box.current;
    if (!el || navigator.maxTouchPoints > 0) return;
    let from = 1;
    const onStart = (e: Event) => {
      e.preventDefault();
      from = zoom.current?.instance.state.scale ?? 1;
    };
    const onChange = (e: Event) => {
      const pinch = e as SafariGesture;
      e.preventDefault();
      void zoom.current?.zoomToPoint(from * pinch.scale, pinch.clientX, pinch.clientY, 0);
    };
    el.addEventListener("gesturestart", onStart);
    el.addEventListener("gesturechange", onChange);
    return () => {
      el.removeEventListener("gesturestart", onStart);
      el.removeEventListener("gesturechange", onChange);
    };
  }, []);

  const content: CSSProperties = {
    position: "relative",
    ...(whole ? { width: `min(100cqw, ${100 * ratio}cqh)`, aspectRatio: String(ratio) } : FILL),
  };

  return (
    <Box
      ref={box}
      data-pinch-zoom=""
      position="absolute"
      inset="0"
      overflow="hidden"
      css={{ containerType: "size" }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onDoubleClick={(e: MouseEvent) => toggle(e.clientX, e.clientY)}
      onLoadCapture={whole ? measure : undefined}
      onLoadedMetadataCapture={whole ? measure : undefined}
    >
      <TransformWrapper
        ref={zoom}
        minScale={1}
        maxScale={MOST}
        centerOnInit
        centerZoomedOut
        panning={PANNING}
        wheel={WHEEL}
        doubleClick={DOUBLE_CLICK}
        zoomAnimation={LIMITS}
        autoAlignment={ALIGNMENT}
      >
        {/* Its stylesheet left out: sized here, and it would end a long press's Save Image everywhere. */}
        <TransformComponent disableStyleInjection wrapperStyle={FILL} contentStyle={content}>
          {children}
        </TransformComponent>
      </TransformWrapper>
    </Box>
  );
}
