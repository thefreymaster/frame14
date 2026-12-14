import { Router } from "express";
import { callService, isHaConnected } from "../ha-socket.js";
import { calledBy } from "../people.js";

/**
 * A command by HTTP (0.186.0): the socket's `entity:call`, for a page with no
 * socket to send it on —
 *
 *   POST /api/call  { domain, service, entity_id, … }
 *     → 200 { ok: true }
 *     → 400 / 403 / 502 / 503 { ok: false, error }
 *
 * A launch shows the screen the app was left on before any of the app has
 * loaded (index.html's kept screen), and a light tapped on it has to be
 * switched then, not once the bundle has been evaluated and a socket has
 * joined: its command leaves as a request of its own, which needs neither.
 *
 * It is the same call through the same door. What is passed on to Home
 * Assistant is `callService`'s to decide (ha-socket.js: the domains, services
 * and entities the pages show, and nothing else), as it is for the socket's;
 * the answer is the socket's ack — Home Assistant's own, once it has run the
 * call. Behind origin-guard.js like all of /api: another site's page can't
 * send it.
 */
const router = Router();

router.post("/", async (req, res) => {
  // An answer to one call: nothing in between may keep it.
  res.set("Cache-Control", "no-store");
  const payload = req.body;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    res.status(400).json({ ok: false, error: "Expected a call: { domain, service, entity_id }" });
    return;
  }
  // Named when Access knows who it is, as the socket's calls are.
  const { access } = req.app.locals;
  const user = access?.enabled ? await access.identify(req.headers) : null;
  const sent = callService(payload);
  if (!sent) {
    console.warn("[entity:call] rejected", payload, ...calledBy(user));
    const connected = isHaConnected();
    res.status(connected ? 403 : 503).json({
      ok: false,
      error: connected ? "The server doesn't pass that call on" : "Home Assistant isn't connected",
    });
    return;
  }
  console.log("[entity:call] sent", payload, ...calledBy(user));
  const result = await sent;
  if (!result.ok) {
    console.warn("[entity:call] failed", payload, result.error, ...calledBy(user));
    res.status(502).json(result);
    return;
  }
  res.json(result);
});

export default router;
