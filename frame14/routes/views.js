import { Router } from "express";
import { setLastRoute, TRANSIENT_VIEWS } from "../ha-socket.js";

const router = Router();

/**
 * Sends every frame to `view` and remembers it as the route the motion
 * watcher wakes them onto, unless it is a transient view: GET
 * /api/change/:view, and (0.185.0) a `frame14_view` event from Home
 * Assistant — Jetson's script — through index.js.
 */
export function changeView(io, view) {
  io.currentView = view;
  console.log({ event: "change_view", view });
  io.emit("change_view", view);
  if (!TRANSIENT_VIEWS.has(view)) void setLastRoute(view);
}

router.get("/change/:view", (req, res) => {
  changeView(req.app.locals.io, req.params.view);
  res.sendStatus(200);
});

export default router;
