import { Router } from "express";
import { HA_URL, HA_TOKEN } from "../config.js";
import { ENTITIES } from "../entities.js";

const router = Router();

router.get("/", async (_req, res) => {
  if (!HA_TOKEN) {
    res.status(503).json({ error: "HA_TOKEN not configured" });
    return;
  }
  // No weather entity (the add-on's options start empty): nothing to ask
  // Home Assistant for. The pages don't ask without one (lib/features).
  if (!ENTITIES.weather?.current) {
    res.status(503).json({ error: "No weather entity configured" });
    return;
  }

  try {
    const weatherCurrent = ENTITIES.weather?.current ?? "";
    const weatherForecast = ENTITIES.weather?.forecast ?? weatherCurrent;
    const response = await fetch(
      `${HA_URL}/api/states/${weatherCurrent}`,
      {
        headers: {
          Authorization: `Bearer ${HA_TOKEN}`,
          "Content-Type": "application/json",
        },
      },
    );
    const forcastResponse = await fetch(
      `${HA_URL}/api/services/weather/get_forecasts?return_response`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${HA_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          entity_id: weatherForecast,
          type: "hourly",
        }),
      },
    );

    if (!response.ok) {
      res.status(502).json({ error: `HA responded with ${response.status}` });
      return;
    }

    const data = await response.json();
    const attrs = data.attributes ?? {};

    // A failing forecast entity costs only the forecast: the current
    // conditions (the Photos and Clock temperature) still go out.
    let forecastList = [];
    if (forcastResponse.ok) {
      const forecastData = await forcastResponse.json();
      forecastList =
        forecastData?.service_response?.[weatherForecast]?.forecast ?? [];
    } else {
      console.warn(
        `Weather: get_forecasts for ${weatherForecast} responded with ${forcastResponse.status}:`,
        (await forcastResponse.text()).slice(0, 200),
      );
    }
    const mapForecast = (f) => ({
      datetime: f.datetime,
      temperature: f.temperature,
      templow: f.templow,
      condition: f.condition,
      precipitation: f.precipitation,
      precipitationProbability: f.precipitation_probability,
      windSpeed: f.wind_speed,
      windBearing: f.wind_bearing,
    });

    res.json({
      state: data.state,
      temperature: attrs.temperature,
      temperatureUnit: attrs.temperature_unit,
      humidity: attrs.humidity,
      windSpeed: attrs.wind_speed,
      windBearing: attrs.wind_bearing,
      pressure: attrs.pressure,
      visibility: attrs.visibility,
      forecast: (attrs.forecast ?? []).slice(0, 8).map(mapForecast),
      forecastDaily: forecastList.slice(0, 8).map(mapForecast),
    });
  } catch (err) {
    console.error("Weather fetch error:", err);
    res.status(500).json({ error: "Failed to fetch weather from HA" });
  }
});

export default router;
