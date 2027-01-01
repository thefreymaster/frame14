import { useEffect, useState } from "react";
import { Box, Text, HStack, Spacer, Alert, Skeleton } from "@chakra-ui/react";
import NumberFlow from "@number-flow/react";
import type { HomeInternet, HomeWeather } from "../hooks/useHomeData";
import { Board } from "./Board";
import { HERO_SUFFIX_SIZE, HERO_TEXT } from "../lib/hero";
import { conditionLabel } from "../lib/weatherIcons";
import { MoonAndSong } from "./MoonAndSong";
import type { NowPlaying } from "../lib/nowPlaying";
import { drawsPart, skin } from "../lib/skins";
import { useThemeMode } from "../hooks/useThemeMode";
import { WeatherDialog } from "./WeatherDialog";

const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * The date, the clock and the weather now — the condition, humidity and
 * today's high and low (0.127) on the top line, the temperature beside the
 * clock, and under both the moon tonight (MoonLine, 0.176.0: "Add the moon
 * phase to the weather card on the home page"), with the song playing at its
 * end (MoonAndSong, 0.196.1). The clock is the device's
 * own, so it shows at once; while the
 * weather is loading its two figures are placeholders. Once it has landed, a
 * tap opens WeatherDialog (0.136; it went to /weather from 0.97).
 */
export function HomeHeader({
  internet: { connected = true },
  weather,
  loading = false,
  song,
}: {
  internet: HomeInternet;
  weather?: HomeWeather | null;
  loading?: boolean;
  song?: NowPlaying | null;
}) {
  const [now, setNow] = useState(new Date());
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const rawHours = now.getHours();
  const hours = rawHours % 12 || 12;
  const minutes = now.getMinutes();
  const ampm = rawHours < 12 ? "am" : "pm";
  const day = DAYS[now.getDay()];
  const month = MONTHS[now.getMonth()];
  const date = now.getDate();

  const label = weather ? conditionLabel(weather.state) : "";
  // Today's high and low: the daily forecast's first day is today.
  const today = weather?.forecastDaily[0];
  const high =
    today?.temperature != null ? Math.round(today.temperature) : null;
  const low = today?.templow != null ? Math.round(today.templow) : null;
  const conditions =
    weather?.humidity != null ? `${label} ${weather.humidity}%` : label;
  const range = high != null && low != null ? ` · H ${high}° · L ${low}°` : "";
  // A title block has a box for the conditions and a band for the high and
  // low: apart there, one line of text everywhere else.
  const { palette } = useThemeMode();
  const inBoxes = drawsPart(palette, "titleClock");

  return (
    <>
      <Board
        storageKey="time-weather"
        onClick={weather ? () => setOpen(true) : undefined}
        label="Show the weather"
      >
        {/* Nothing of its own (`contents`): a skin draws the card's parts
            as one title block (`titleBlock`), by their `data-tb`. */}
        <Box
          display="contents"
          data-title-block=""
          css={loading ? undefined : [skin("titleBlock"), skin("titleClock")]}
        >
        <HStack
          data-tb="top"
          width="100%"
          align="baseline"
          textStyle={{ base: "md", sm: "lg", md: "2xl" }}
          minW="0"
        >
          <Text data-tb="date" truncate minW="0">
            {day}, {month} {date}
          </Text>
          <Spacer />
          {loading && (
            <Skeleton data-tb="range" height="1em" width="6em" flexShrink={0} />
          )}
          {weather && (
            <Text data-tb="weather" color="fg.muted" flexShrink={0}>
              {inBoxes ? (
                <>
                  <span data-tb="conditions">{conditions}</span>
                  {range && <span data-tb="range">{range}</span>}
                </>
              ) : (
                `${conditions}${range}`
              )}
            </Text>
          )}
        </HStack>

        {connected === false && (
          <Alert.Root data-tb="offline" status="error" mt="4" borderRadius="sm">
            <Alert.Indicator />
            <Alert.Title>Offline</Alert.Title>
            <Alert.Description>Internet outage detected.</Alert.Description>
          </Alert.Root>
        )}

        <HStack
          data-tb="figures"
          width="100%"
          align="baseline"
          mt="2"
          minW="0"
          // The hero figures size themselves from this row; see lib/hero.ts.
          css={{ containerType: "inline-size" }}
        >
          <Text data-tb="clock" {...HERO_TEXT}>
            <NumberFlow
              digits={{ 2: { max: 2 } }}
              value={hours}
              prefix={hours < 10 ? "0" : ""}
              trend={1}
            />
            :
            <NumberFlow
              digits={{ 2: { max: 2 } }}
              value={minutes}
              prefix={minutes < 10 ? "0" : ""}
              trend={1}
            />
            <Text
              as="span"
              fontSize={HERO_SUFFIX_SIZE}
              fontWeight="medium"
              color="fg.muted"
              ms="2"
            >
              {ampm}
            </Text>
          </Text>
          <Spacer />
          {loading && (
            <Text data-tb="temp" {...HERO_TEXT}>
              <Skeleton
                as="span"
                display="inline-block"
                height="0.75em"
                width="1.6em"
              />
            </Text>
          )}
          {weather && weather.temperature != null && (
            <Text data-tb="temp" {...HERO_TEXT}>
              <NumberFlow value={Math.round(weather.temperature)} />°
            </Text>
          )}
        </HStack>

        {/* The moon tonight (0.176.0), with the weather it belongs to, and
            the song playing at its end (0.196.1). */}
        {(weather || song) && (
          <MoonAndSong
            moon={!!weather}
            song={song}
            mt="2"
            textStyle={{ base: "sm", sm: "md", md: "xl" }}
            songTextStyle={{ base: "sm", md: "lg" }}
          />
        )}
        </Box>
      </Board>
      <WeatherDialog
        weather={weather}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
