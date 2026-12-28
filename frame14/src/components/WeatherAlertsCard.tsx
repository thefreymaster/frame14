import { useState } from "react";
import { Alert, Grid, Text } from "@chakra-ui/react";
import { useNow } from "../hooks/useNow";
import { useWeatherAlerts } from "../hooks/useWeatherAlerts";
import { SURFACE_SHADOW } from "../lib/floatingSurface";
import { pressable } from "../lib/press";
import { alertStatus, alertTiming } from "../lib/weatherAlerts";
import { WeatherAlertsDialog } from "./WeatherAlertsDialog";

/**
 * Home's severe weather alerts (0.192.0), at the top of the board while there
 * are any and nothing at all otherwise. Each alert is drawn as itself, with no
 * card round it: a box in a box said nothing more, and without a card the
 * board finds nothing to cut or fold, so an alert is always whole and the
 * other cards give way. Each is a button to all of them in full.
 */
export function WeatherAlertsCard() {
  const { alerts } = useWeatherAlerts();
  const now = useNow(60_000);
  const [open, setOpen] = useState(false);
  // Gone while open: closed, or the next alert would open it by itself.
  if (open && alerts.length === 0) setOpen(false);

  return (
    <>
      {alerts.length > 0 && (
        // One across the board, several side by side: three fit the wall
        // tablet's width, where a second row ran its board past the screen.
        <Grid templateColumns="repeat(auto-fit, minmax(min(100%, 17rem), 1fr))" gap="gutter">
          {alerts.map((alert) => (
            <Alert.Root
              key={alert.id}
              status={alertStatus(alert)}
              size={{ base: "md", lg: "lg" }}
              // A card's padding and corners. `lg` is named too, or the
              // recipe's own `lg` size would win there.
              px={{ base: "3", md: "6", lg: "6" }}
              py={{ base: "3", md: "6", lg: "6" }}
              borderRadius="surface"
              borderWidth="1px"
              borderColor="colorPalette.muted"
              shadow={SURFACE_SHADOW}
              minW="0"
              data-weather-alert={alert.event}
              role="button"
              tabIndex={0}
              aria-label={`${alert.event}, ${alertTiming(alert, now)}. Show in full`}
              cursor="pointer"
              css={pressable("card", { shade: false })}
              onClick={() => setOpen(true)}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setOpen(true);
                }
              }}
              _focusVisible={{
                outline: "2px solid",
                outlineColor: "colorPalette.focusRing",
                outlineOffset: "2px",
              }}
            >
              <Alert.Indicator />
              <Alert.Content>
                <Alert.Title fontWeight="semibold">{alert.event}</Alert.Title>
                <Alert.Description>{alertTiming(alert, now)}</Alert.Description>
                {alert.summary && (
                  <Text textStyle="sm" lineClamp="2">
                    {alert.summary}
                  </Text>
                )}
              </Alert.Content>
            </Alert.Root>
          ))}
        </Grid>
      )}
      <WeatherAlertsDialog
        alerts={alerts}
        now={now}
        open={open && alerts.length > 0}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
