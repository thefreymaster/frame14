import { useRef } from "react";
import { Box, HStack, Icon, Text } from "@chakra-ui/react";
import { MdAir } from "react-icons/md";
import { Slider } from "./ui/slider";
import { skin } from "../lib/skins";

/** Slug-ish HA fan mode name ("wind_free") → display label ("Wind free"). */
function fanModeLabel(mode: string) {
  const words = mode.replace(/[_-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * A Chakra Slider over a climate entity's fan_modes, one step per mode.
 * Dragging updates the label; the service call fires on release
 * (onValueChangeEnd), so a drag sends one command. The mode committed is the
 * last one the change handler saw (0.144.1): on a keyboard step the
 * slider's change-end carries the value from before the step — zag reads it
 * before the step has landed — so each arrow press committed the press
 * before's mode, one behind; a drag's release carries its own, the same
 * either way. The thumb stays inside the track (`thumbAlignment` contain,
 * 0.144.1), so the end marks — under the thumb's centre at its stops, see
 * ui/slider — sit inside the track's rounded ends too, rather than
 * straddling them.
 */
export function FanSpeedSlider({
  modes,
  value,
  colorPalette,
  disabled = false,
  onChange,
  onCommit,
  onDragStart,
  onDragEnd,
}: {
  modes: string[];
  value: string | null;
  /** Chakra palette for the slider (the thermostat mode's colour). */
  colorPalette: string;
  disabled?: boolean;
  onChange: (mode: string) => void;
  onCommit: (mode: string) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  // The mode the last change put up, for the change-end to commit.
  const lastChanged = useRef<string | null>(null);
  if (modes.length === 0) return null;
  const activeIndex = Math.max(0, modes.indexOf(value ?? ""));
  const single = modes.length === 1;

  return (
    <HStack width="100%" gap="4" css={skin("fanSpeed")}>
      <Icon color="fg.muted" boxSize="5">
        <MdAir />
      </Icon>
      <Slider
        flex="1"
        colorPalette={colorPalette}
        min={0}
        max={single ? 1 : modes.length - 1}
        step={1}
        thumbAlignment="contain"
        value={[activeIndex]}
        disabled={disabled || single}
        aria-label={["Fan speed"]}
        getAriaValueText={(d) => fanModeLabel(modes[d.value] ?? "")}
        onValueChange={(d) => {
          onDragStart();
          const next = modes[d.value[0]];
          lastChanged.current = next ?? null;
          if (next && next !== value) onChange(next);
        }}
        onValueChangeEnd={(d) => {
          onDragEnd();
          const next = lastChanged.current ?? modes[d.value[0]];
          lastChanged.current = null;
          if (next) onCommit(next);
        }}
        marks={single ? undefined : modes.map((_, i) => i)}
      />
      <Text textStyle="sm" minW="5rem" textAlign="end">
        {fanModeLabel(modes[activeIndex])}
      </Text>
      {/* The stops' names under the track, where a skin shows them: drawn
          from the attribute, so no word is in the page twice. */}
      {!single && (
        <Box display="none" aria-hidden data-fan-stops="" css={skin("fanStops")}>
          {modes.map((mode, i) => (
            <span
              key={mode}
              data-label={fanModeLabel(mode)}
              style={{ "--stop": i / (modes.length - 1) } as React.CSSProperties}
            />
          ))}
        </Box>
      )}
    </HStack>
  );
}
