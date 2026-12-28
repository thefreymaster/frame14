import { Router } from "express";

/**
 * The home's severe weather alerts (0.192.0, weather-alerts.js):
 *
 *   GET /api/weather/alerts — { alerts }, as last heard from the National
 *                             Weather Service; answered from memory. After
 *                             that a page hears each change over the socket
 *                             (`weather_alerts`). 404 with `weather_alerts`
 *                             off.
 */
const router = Router();

router.get("/", (req, res) => {
  const { weatherAlerts } = req.app.locals;
  // A stale alert is worse than none: never kept by anything in between.
  res.set("Cache-Control", "no-store");
  if (!weatherAlerts) {
    res.status(404).json({ error: "Weather alerts aren't turned on: weather_alerts" });
    return;
  }
  res.json(weatherAlerts.snapshot());
});

export default router;
