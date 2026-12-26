// The image's health check. Docker runs it (the Dockerfile's HEALTHCHECK),
// and Home Assistant's Watchdog switch goes by the result: the Supervisor
// restarts an add-on whose container Docker calls unhealthy. It asks the
// dashboard's own port, the one the `port` option names, so it can't be
// answered by another program on the host's network. And GET /api answers
// without Home Assistant (routes/health.js), so an outage there never has the
// add-on restarted.
//
// node:http rather than fetch: fetch adds the browser's `sec-fetch-*`
// headers, which origin-guard.js goes by when it refuses a request.
import { get } from "node:http";
import { PORT } from "./config.js";

const WAIT_MS = 5000;

function fail(why) {
  console.error(`healthcheck: ${why}`);
  process.exit(1);
}

const request = get(`http://127.0.0.1:${PORT}/api`, { signal: AbortSignal.timeout(WAIT_MS) }, (res) => {
  res.resume();
  if (res.statusCode !== 200) return fail(`GET /api answered ${res.statusCode}`);
  // Only a whole answer counts: the body is read to its end.
  res.on("end", () => process.exit(0));
  res.on("error", (err) => fail(`the answer broke off: ${err.message}`));
});
request.on("error", (err) =>
  fail(err.name === "AbortError" || err.code === "ABORT_ERR"
    ? `no whole answer within ${WAIT_MS / 1000} seconds`
    : `GET /api failed: ${err.message}`),
);
