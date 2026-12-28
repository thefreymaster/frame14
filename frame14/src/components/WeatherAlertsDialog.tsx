import { useState } from "react";
import type { WeatherAlert } from "../lib/weatherAlerts";
import { PanelDialog } from "./PanelDialog";
import { WeatherAlertDetail } from "./WeatherAlertDetail";

/**
 * The alerts in full, from a tap on their card. The last of them stay while
 * the panel closes, should they end while it is open.
 */
export function WeatherAlertsDialog({
  alerts,
  now,
  open,
  onClose,
}: {
  alerts: WeatherAlert[];
  now: number;
  open: boolean;
  onClose: () => void;
}) {
  const [last, setLast] = useState(alerts);
  if (
    alerts.length > 0 &&
    (alerts.length !== last.length || alerts.some((a, i) => a !== last[i]))
  )
    setLast(alerts);

  return (
    <PanelDialog open={open} onClose={onClose} title="Weather alerts">
      {last.map((alert) => (
        <WeatherAlertDetail key={alert.id} alert={alert} now={now} />
      ))}
    </PanelDialog>
  );
}
