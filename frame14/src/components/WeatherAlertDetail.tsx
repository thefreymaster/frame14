import { Card, Stack, Text } from "@chakra-ui/react";
import { alertStatus, alertTiming, type WeatherAlert } from "../lib/weatherAlerts";
import { WeatherAlertText } from "./WeatherAlertText";
import { Well } from "./Well";

/** One alert in full: what it is, when, what NWS says of it and what to do. */
export function WeatherAlertDetail({ alert, now }: { alert: WeatherAlert; now: number }) {
  return (
    <Well data-weather-alert-detail={alert.event}>
      <Card.Body>
        <Stack gap="3">
          <Stack gap="0">
            <Text
              textStyle="lg"
              fontWeight="semibold"
              color={alertStatus(alert) === "error" ? "red.fg" : "orange.fg"}
            >
              {alert.event}
            </Text>
            <Text textStyle="sm" color="fg.muted">
              {alertTiming(alert, now)}
            </Text>
          </Stack>
          <WeatherAlertText text={alert.description} />
          {alert.instruction && (
            <Stack gap="3">
              <Text textStyle="md" fontWeight="semibold">
                What to do
              </Text>
              <WeatherAlertText text={alert.instruction} />
            </Stack>
          )}
          {alert.sender && (
            <Text textStyle="xs" color="fg.muted">
              {alert.sender}
            </Text>
          )}
        </Stack>
      </Card.Body>
    </Well>
  );
}
