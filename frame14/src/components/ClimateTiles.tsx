import { useEffect, useRef, useState } from "react";
import { Badge, Box, Card, Grid, HStack, Stat } from "@chakra-ui/react";
import type { HomeClimate } from "../hooks/useHomeData";
import { ClimateDialog } from "./ClimateDialog";
import { ClimateModeIcon } from "./ClimateModeIcon";
import { FanIcon } from "./FanIcon";
import {
  climateGridCss,
  climateStatus,
  displayClimateName,
  fanModePercentage,
  fmtClimateTemp,
  hvacPalette,
  isClimateOn,
  SQUARE_TILE_READING,
  TILE_MIN_LG_REM,
  TILE_RING_TWEENS,
  tileRing,
} from "../lib/hvac";
import { TILE_HELD } from "../lib/floatingSurface";
import { pressable } from "../lib/press";
import { skin } from "../lib/skins";
import { callClimateService } from "../lib/callService";
import { toaster } from "./ui/toaster";

// How long a tap waits for a second one before the dialog opens, where a
// double tap turns a unit off: Android's own double-tap timeout.
const DOUBLE_TAP_MS = 300;

/**
 * How big a tile's type is: `lg` is /climate on the frame (0.120, a desktop's
 * then), `xl` /climate on a desktop (0.127): the lg tile with the reading a
 * size larger, 7xl.
 */
export type ClimateTileSize = "md" | "lg" | "xl";

/**
 * One thermostat as a Stat tile: the name and a mode icon, then the room
 * temperature and what it's doing. `square` (0.120, /climate on a phone: the
 * user liked 0.119's squares there) makes it a square with the name row
 * along the top, the temperature at the square's centre and the status
 * centred along the bottom (0.145.2, the user's ask; the reading and the
 * status shared the bottom row before, the middle open); `size`
 * lg (/climate on a desktop) is the same tile with larger type and more
 * padding, so a row of four fills its card. A unit that's on gets the dialog's ring: a
 * 0.25rem border in its mode's colour (orange heat, blue cool, teal fan, from
 * hvacPalette, so the tile and the dial it opens match), with the icon and
 * status line in that colour. The status says whether it's running now
 * ("Heating to 70°", with the icon pulsing) or idle ("Heat · set 70°"). An off
 * unit is the plain outline card with a grey "Off" Badge. The whole tile is
 * the button that opens the dialog. Its corners are `sm` (0.145.4), concentric
 * with the card around it as an inset outline is — the card's `surface` less
 * the gap between them, which is that much or more, floored at `sm` — like
 * every tile in a card; they were the card's own `surface` until then. A lit
 * tile's are the ring's width rounder, so the ring's inner edge is `sm`
 * (0.149.0, lib/hvac's tileRing). In Apple Home (0.188.5) there is no ring
 * — a unit that's on is a white tile — and the corner is the card's own
 * concentric one (Board's `--tile-corner`), a little rounder than `sm` on a
 * phone.
 */
export function ClimateTile({
  unit,
  onTap,
  size = "md",
  square = false,
}: {
  unit: HomeClimate;
  onTap: () => void;
  size?: ClimateTileSize;
  square?: boolean;
}) {
  const lg = size !== "md";
  const xl = size === "xl";
  const { shown, on, running, status, spoken } = climateStatus(unit);
  // Without the word AC (lib/hvac): the card says Climate.
  const name = displayClimateName(unit.name);
  const { accent, ring, palette } = hvacPalette(shown);
  const currentTemp = fmtClimateTemp(unit.currentTemp);
  const reading = currentTemp != null ? `${currentTemp}°` : "—";

  // A square tile's reading is the dial's, a size smaller, at the
  // square's centre (0.145.2; 0.145.3: SQUARE_TILE_READING); the wide tiles
  // keep the Stat's own.
  const value = square ? (
    <Stat.ValueText
      {...SQUARE_TILE_READING}
      color={on ? undefined : "fg.muted"}
      justifySelf="center"
      data-readout=""
      css={skin("readout")}
    >
      {reading}
    </Stat.ValueText>
  ) : (
    <Stat.ValueText
      lineHeight="1"
      textStyle={xl ? "7xl" : lg ? "6xl" : undefined}
      color={on ? undefined : "fg.muted"}
      data-readout=""
      css={skin("readout")}
    >
      {reading}
    </Stat.ValueText>
  );
  // "Heating to 70°" as "Heating" and " to 70°"; any other whole.
  const [action, toTarget] = running ? status.split(/(?= to )/) : [status];
  const statusText = on ? (
    <Stat.HelpText
      color={accent}
      textStyle={lg ? "md" : "xs"}
      fontWeight="semibold"
      textAlign={square ? "center" : undefined}
    >
      {/* What it is doing apart from where it is going, for a skin's chip. */}
      <Box
        as="span"
        data-chip={running ? shown : "hold"}
        css={skin("statusChip")}
      >
        {action}
      </Box>
      {toTarget}
    </Stat.HelpText>
  ) : (
    <Badge colorPalette="gray" size={lg ? "lg" : undefined}>
      {status}
    </Badge>
  );

  return (
    <Card.Root
      asChild
      // A row /home's Climate card can be cut under, to fit the screen.
      data-fit-row=""
      data-climate={on ? shown : "off"}
      // Working, holding or off, and how big its reading is (lib/skins).
      data-led={!on ? "off" : running ? "run" : "idle"}
      data-size={square ? "square" : size}
      size="sm"
      variant="outline"
      colorPalette={palette}
      // The ring, and the corner that keeps its inner edge `sm` (lib/hvac).
      {...tileRing(on, ring)}
      cursor="pointer"
      focusVisibleRing="outside"
      css={{
        ...pressable("tile", { also: TILE_RING_TWEENS, held: TILE_HELD }),
        ...skin("climateTile"),
      }}
      aspectRatio={square ? "1" : undefined}
    >
      <button
        type="button"
        aria-label={`${name}: ${reading}, ${spoken}`}
        onClick={onTap}
      >
        <Card.Body p={lg ? "5" : "3"}>
          {/* The body is a flex column filling the card. A square tile's
              Stat is a grid of three rows, 1fr / auto / 1fr: the top and
              bottom rows split the room left equally, so the middle one —
              the temperature — is the square's centre whatever the name's
              lines, with the name at the top of the first and the status
              centred at the bottom of the last (0.145.2). */}
          <Stat.Root
            size="lg"
            flex="1"
            display={square ? "grid" : undefined}
            gridTemplateRows={square ? "1fr auto 1fr" : undefined}
          >
            {/* A narrow wide tile (four across in landscape) wraps the name
                rather than cutting it off; a square one keeps it to a line. */}
            <HStack
              justify="space-between"
              align="start"
              gap="2"
              alignSelf={square ? "start" : undefined}
            >
              <Stat.Label
                minW="0"
                // One line on a square tile (0.145.3): with the 5xl reading
                // in the middle, a second line of name pushed the tile past
                // square. The full name is the button's label.
                lineClamp={square ? "1" : "2"}
                textStyle={lg ? "lg" : undefined}
                css={skin("climateName")}
              >
                {name}
              </Stat.Label>
              {shown === "fan_only" ? (
                // In Fan mode the fan glyph spins, at the fan mode's pace,
                // as the Fans card's do (0.157.0).
                <FanIcon
                  on
                  percentage={fanModePercentage(unit.fanMode)}
                  size={lg ? "1.75rem" : "1.25rem"}
                  color={accent}
                />
              ) : (
                // Heat rises off the flame and cold sinks from the flake
                // (0.173.0, ClimateModeIcon).
                <ClimateModeIcon
                  mode={shown}
                  on={on}
                  running={running}
                  color={on ? accent : "fg.subtle"}
                  boxSize={lg ? "7" : "5"}
                />
              )}
            </HStack>
            {square ? (
              <>
                {value}
                <HStack justify="center" alignSelf="end" minW="0">
                  {statusText}
                </HStack>
              </>
            ) : (
              <HStack
                justify="space-between"
                gap="2"
                wrap="wrap"
                css={skin("climateReading")}
              >
                {value}
                {statusText}
              </HStack>
            )}
          </Stat.Root>
        </Card.Body>
      </button>
    </Card.Root>
  );
}

/**
 * The thermostats as tiles, as many across as the width allows, each opening
 * ClimateDialog: the Home card's body, and /climate's since 0.110 (it laid
 * out a ClimatePanel each before), which passes the tile's `size` and
 * `square` (0.120: squares on a phone, lg type on a desktop; the Home card
 * and the frame take the plain tile). Measured against the card it is in, not
 * the viewport: a viewport breakpoint gets the frame wrong — Frame14 is
 * 1600px wide, so it clears Chakra's xl, but the Home card is only the 1.15fr
 * cell of the bento. The container query asks how wide the card actually is,
 * which is right on the frame, on a phone and in a wide desktop window alike.
 * See climateGridCss for the columns.
 *
 * With `doubleTapOff` (0.193.0, "allow double tap of a thermostat card on the
 * home screen to turn it off"; the Home card's alone, /climate's tiles open at
 * once) a tap waits DOUBLE_TAP_MS before its dialog opens, and a second tap on
 * the same tile meanwhile turns a unit that's on off instead — nothing for one
 * that's off. A tap on another tile takes the waiting one's place.
 */
export function ClimateTiles({
  climate,
  size,
  square,
  doubleTapOff = false,
}: {
  climate: HomeClimate[];
  size?: ClimateTileSize;
  square?: boolean;
  doubleTapOff?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const selectedUnit =
    climate.find((unit) => unit.entity_id === selectedEntityId) ?? null;

  // The tap waiting to see whether a second one follows.
  const waiting = useRef<{
    entityId: string;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);
  useEffect(() => () => clearTimeout(waiting.current?.timer), []);

  function openDialog(entityId: string) {
    setSelectedEntityId(entityId);
    setOpen(true);
  }

  async function turnOff(unit: HomeClimate) {
    const result = await callClimateService(unit.entity_id, "set_hvac_mode", {
      hvac_mode: "off",
    });
    if (!result.ok) {
      toaster.create({
        type: "error",
        title: `Couldn't turn off ${displayClimateName(unit.name)}`,
        description: result.error,
      });
    }
  }

  function tap(unit: HomeClimate) {
    if (!doubleTapOff) {
      openDialog(unit.entity_id);
      return;
    }
    const first = waiting.current;
    clearTimeout(first?.timer);
    waiting.current = null;
    if (first?.entityId === unit.entity_id) {
      if (isClimateOn(unit)) void turnOff(unit);
      return;
    }
    waiting.current = {
      entityId: unit.entity_id,
      timer: setTimeout(() => {
        waiting.current = null;
        openDialog(unit.entity_id);
      }, DOUBLE_TAP_MS),
    };
  }

  return (
    <>
      <Box css={{ containerType: "inline-size" }} width="100%" minW="0">
        <Grid
          css={climateGridCss(
            climate.length,
            size && size !== "md" ? TILE_MIN_LG_REM : undefined,
          )}
          width="100%"
        >
          {climate.map((unit) => (
            <ClimateTile
              key={unit.entity_id || unit.name}
              unit={unit}
              size={size}
              square={square}
              onTap={() => tap(unit)}
            />
          ))}
        </Grid>
      </Box>
      <ClimateDialog
        unit={selectedUnit}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
