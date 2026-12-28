import { useQuery } from "@tanstack/react-query";
import { queryClient } from "../lib/queryClient";
import { socket } from "../lib/socket";
import { current, type WeatherAlert, type WeatherAlertsAnswer } from "../lib/weatherAlerts";
import { useFeatureData } from "./useFeatures";
import { useNow } from "./useNow";

const EMPTY: WeatherAlert[] = [];

async function fetchAlerts(): Promise<WeatherAlertsAnswer> {
  const res = await fetch("/api/weather/alerts");
  if (!res.ok) throw new Error(`Weather alerts fetch failed: ${res.status}`);
  return res.json() as Promise<WeatherAlertsAnswer>;
}

// Each change the server hears of, and the lot again on every connect.
socket.on("weather_alerts", (answer: WeatherAlertsAnswer) => {
  queryClient.setQueryData<WeatherAlertsAnswer>(["weather-alerts"], answer);
});

/**
 * The severe weather alerts in force (0.192.0), live. Asked only once the
 * config says they are turned on; never kept between launches — an old alert
 * is worse than none.
 */
export function useWeatherAlerts(): { alerts: WeatherAlert[]; loading: boolean } {
  const { enabled } = useFeatureData("weatherAlerts");
  const { data, isError } = useQuery({
    queryKey: ["weather-alerts"],
    queryFn: fetchAlerts,
    enabled,
  });
  const now = useNow(60_000);
  return {
    alerts: enabled && data ? current(data.alerts, now) : EMPTY,
    loading: enabled && data == null && !isError,
  };
}
