import { useEffect, useRef, useState } from "react";
import { Box, type BoxProps } from "@chakra-ui/react";
import { RECESS_LIP, RECESS_SHADE } from "../lib/floatingSurface";
import { onGlass } from "../lib/themePalettes";
import { skin } from "../lib/skins";
import {
  arcPath,
  buildTicks,
  MARKER,
  tFromPoint,
  tToValue,
  THERMOSTAT_SCALE,
  valueToDegrees,
  type ArcScale,
} from "../lib/thermostatArc";

type ArcControl = {
  /** The slider's accessible name: "Target temperature", "Fan speed". */
  label: string;
  onChange: (value: number) => void;
  /** Fires once, on release — a drag sends one service call. */
  onCommit: (value: number) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
};

/** The footer's buttons (the −/+): circles where the cards are glass. */
const FOOTER_BUTTONS = onGlass({ "& button": { borderRadius: "full" } });

/** How wide the ring round the face is. */
const RING_WIDTH = "0.25rem";

/**
 * The thermostat face: a black disc with a ring in the mode's colour, a
 * 120° tick arc marking the value, and whatever readout is passed as
 * children. The ring breathes while the system is actively running.
 *
 * This is the one control left hand-drawn: no library slider is an arc. The
 * arc is the thermostat's 50–85° unless a `scale` says otherwise (FanControls
 * puts a fan's 0–100% on it). Pass `control` and the arc becomes draggable —
 * tap or drag anywhere along it, committing on pointerup. `footer` sits along
 * the bottom of the face, under the readout, where the arc leaves the disc
 * empty (the −/+ buttons).
 *
 * The marked tick is a line of its own over the plain ticks, turned to the
 * value about the dial's centre (lib/thermostatArc's MARKER), so a step — the
 * −/+ buttons, HA's echo — slides it along the arc instead of jumping it
 * (0.149.0, the user: "when you click the plus minus buttons the tick above
 * should animate when it moves"); under a finger it follows at once, and
 * under reduced motion it never slides.
 *
 * In the Embossed palette the face is pressed in as the cards are (0.169.3,
 * the user: "make the dial component be embossed too in embossed theme"),
 * with the ring as its rim: the recess's shade falls inside the ring — on a
 * layer of its own that starts at the ring's inner edge, so the ring keeps
 * its colour, a standby's translucent one too — and the light on its lip
 * lies outside it. Both are the theme's (`recess.shade` / `recess.lip`),
 * none in the other palettes, so nothing here knows which is worn.
 *
 * The face is the theme's `dial.face`: the page's colour, and in Apple Home
 * (0.189.1, the user: "Apple home theme should influence the thermostat")
 * iOS's translucent fill — a platter of glass on the sheet's glass — with
 * the −/+ in its footer round.
 */
export function ThermostatDial({
  ring,
  accent,
  live = false,
  value,
  scale = THERMOSTAT_SCALE,
  control,
  footer,
  children,
  ...rest
}: {
  /** CSS colour of the ring. */
  ring: string;
  /** CSS colour of the marked tick and the live pulse. */
  accent: string;
  live?: boolean;
  /** The value to mark on the arc — a target temperature, a fan's speed; no arc when null. */
  value: number | null;
  /** The arc's range and steps; the thermostat's by default. */
  scale?: ArcScale;
  control?: ArcControl;
  footer?: React.ReactNode;
  children: React.ReactNode;
} & Omit<BoxProps, "children">) {
  const svgRef = useRef<SVGSVGElement>(null);
  const draggingRef = useRef(false);
  // The marker follows a finger without its slide.
  const [dragging, setDragging] = useState(false);
  const currentValueRef = useRef(value);
  useEffect(() => {
    currentValueRef.current = value;
  }, [value]);

  function updateFromEvent(e: React.PointerEvent<SVGElement>) {
    const svg = svgRef.current;
    if (!svg || !control) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const px = ((e.clientX - rect.left) * 100) / rect.width;
    const py = ((e.clientY - rect.top) * 100) / rect.height;
    const next = tToValue(tFromPoint(px, py), scale);
    if (next !== currentValueRef.current) {
      currentValueRef.current = next;
      control.onChange(next);
    }
  }

  function handlePointerDown(e: React.PointerEvent<SVGElement>) {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    draggingRef.current = true;
    setDragging(true);
    control?.onDragStart();
    updateFromEvent(e);
  }

  function handlePointerMove(e: React.PointerEvent<SVGElement>) {
    if (draggingRef.current) updateFromEvent(e);
  }

  function handlePointerEnd(e: React.PointerEvent<SVGElement>) {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    control?.onDragEnd();
    if (currentValueRef.current != null)
      control?.onCommit(currentValueRef.current);
  }

  // The plain ticks; the marked one is MARKER, drawn over them.
  const ticks = value != null ? buildTicks(null, scale) : null;

  return (
    <Box
      position="relative"
      aspectRatio="1"
      // The lip's light, outside the ring: the face below clips what it holds.
      borderRadius="full"
      boxShadow={RECESS_LIP}
      data-dial
      {...rest}
      css={skin("dialPane")}
    >
      <Box
        position="relative"
        width="100%"
        height="100%"
        borderRadius="full"
        display="flex"
        alignItems="center"
        justifyContent="center"
        overflow="hidden"
        bg="dial.face"
        boxShadow={`inset 0 0 0 ${RING_WIDTH} ${ring}`}
        transition="box-shadow 400ms ease"
        data-dial-face
        css={skin("dialFace")}
        // The recess's shade, from the ring's inner edge in.
        _before={{
          content: '""',
          position: "absolute",
          inset: RING_WIDTH,
          borderRadius: "full",
          boxShadow: RECESS_SHADE,
          pointerEvents: "none",
        }}
      >
        {live && (
          <Box
            position="absolute"
            inset="0"
            borderRadius="full"
            pointerEvents="none"
            boxShadow={`inset 0 0 0 ${RING_WIDTH} ${accent}`}
            animation="pulse 2.6s ease-in-out infinite"
            data-dial-pulse=""
          />
        )}
        <Box
          position="relative"
          zIndex={1}
          display="flex"
          flexDirection="column"
          alignItems="center"
          justifyContent="center"
        >
          {children}
        </Box>
        {footer && (
          <Box
            position="absolute"
            insetX="0"
            bottom="8%"
            zIndex={1}
            display="flex"
            justifyContent="center"
            // Round where the cards are glass (Apple Home, 0.189.1), as the
            // dial they sit in is and iOS's glass buttons are.
            css={{ ...FOOTER_BUTTONS, ...skin("dialFooter") }}
            data-dial-footer=""
          >
            {footer}
          </Box>
        )}
      </Box>

      {ticks && value != null && (
        <Box
          position="absolute"
          inset="0"
          zIndex={2}
          pointerEvents="none"
          css={{
            ...skin("dialTicks"),
            "& [data-dial-marker], & [data-dial-triangle], & [data-dial-reticle]": {
              transition: dragging
                ? "stroke 400ms ease"
                : "transform 320ms cubic-bezier(0.2, 0, 0, 1), stroke 400ms ease",
            },
            "@media (prefers-reduced-motion: reduce)": {
              "& [data-dial-marker], & [data-dial-triangle], & [data-dial-reticle]": {
                transition: "none",
              },
            },
          }}
        >
          <svg
            ref={svgRef}
            // Its drag is its own, not the sheet's (Modal's swipe to close).
            data-swipe-ignore
            viewBox="0 0 100 100"
            width="100%"
            height="100%"
            style={{ touchAction: "none", overflow: "visible" }}
          >
            {ticks.map((tick) => (
              <line
                key={tick.value}
                // Up to the value, or past it (a skin draws them apart).
                data-dial-tick={tick.value <= value ? "lit" : "rest"}
                x1={tick.x1}
                y1={tick.y1}
                x2={tick.x2}
                y2={tick.y2}
                stroke={ring}
                strokeWidth={0.7}
                strokeLinecap="round"
                opacity={0.55}
                pointerEvents="none"
              />
            ))}
            <line
              data-dial-marker
              x1={MARKER.x1}
              y1={MARKER.y}
              x2={MARKER.x2}
              y2={MARKER.y}
              stroke={accent}
              strokeWidth={1.4}
              strokeLinecap="round"
              pointerEvents="none"
              style={{
                transform: `rotate(${valueToDegrees(value, scale)}deg)`,
                transformOrigin: `${MARKER.center}px ${MARKER.center}px`,
                filter: `drop-shadow(0 0 1.5px ${accent})`,
              }}
            />
            {/* The marker as a triangle pointing in, for a skin to show:
                not drawn elsewhere. */}
            <path
              data-dial-triangle
              d={`M ${MARKER.x2 + 1} ${MARKER.y - 2.5} L ${MARKER.x2 + 1} ${MARKER.y + 2.5} L ${MARKER.x1 + 1} ${MARKER.y} Z`}
              display="none"
              pointerEvents="none"
              style={{
                transform: `rotate(${valueToDegrees(value, scale)}deg)`,
                transformOrigin: `${MARKER.center}px ${MARKER.center}px`,
              }}
            />
            {/* And as a reticle on the ticks, for another skin. */}
            <g
              data-dial-reticle
              display="none"
              fill="none"
              pointerEvents="none"
              style={{
                transform: `rotate(${valueToDegrees(value, scale)}deg)`,
                transformOrigin: `${MARKER.center}px ${MARKER.center}px`,
              }}
            >
              <circle cx={MARKER.x1 + 4} cy={MARKER.y} r={3.6} />
              <path
                d={`M ${MARKER.x1 + 4} ${MARKER.y - 6} v 4 m 0 4 v 4 M ${MARKER.x1 - 2} ${MARKER.y} h 4 m 4 0 h 4`}
              />
            </g>
            {control && (
              <path
                d={arcPath(0, 1)}
                stroke="rgba(0,0,0,0.001)"
                strokeWidth="14"
                strokeLinecap="round"
                fill="none"
                role="slider"
                aria-label={control.label}
                aria-valuemin={scale.min}
                aria-valuemax={scale.max}
                aria-valuenow={value ?? undefined}
                style={{ pointerEvents: "stroke", cursor: "pointer" }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerEnd}
                onPointerCancel={handlePointerEnd}
              />
            )}
          </svg>
        </Box>
      )}
    </Box>
  );
}
