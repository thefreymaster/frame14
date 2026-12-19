import fs from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import { clientOf } from "./screen.js";

/**
 * The page itself — every address the app has, one page (0.187.3; index.js's
 * fallback until then), mounted after the static files and every route.
 *
 * - **Sent `no-store`, with no validators.** The service worker keeps the page
 *   it serves launches with (public/sw.js); a browser's own HTTP cache has no
 *   business keeping another copy. It did: a reload through /fresh — the app's
 *   way of asking the server for its page — was answered 304 from the
 *   browser's copy, and after an update on 2026-12-18 an iPhone and a Mac went
 *   on getting the old build there, which reloaded itself again for the new
 *   one, dozens of times a second (Cloudflare's log: thousands of /fresh loads,
 *   every one a 304). With nothing stored there is nothing to revalidate.
 * - **A file under /assets that isn't there is a 404**, not the page. A page
 *   kept from an older build asks for its own files; answered with this page,
 *   200 and text/html, the worker cached HTML under a script's name and the
 *   browser could never run it.
 * - **A load under /fresh is logged** (`[fresh] …`) with why the app reloaded
 *   itself and how many times running (lib/shell's `why` and `step`), so the
 *   add-on's log says what a device was doing — at most LOG_PER_MINUTE lines a
 *   minute, the rest counted.
 */

/** How many /fresh lines a minute the log takes before it only counts. */
export const LOG_PER_MINUTE = 20;

const NOT_STORED = {
  "Cache-Control": "no-store",
};

/** The log line for one load under /fresh. */
export function freshLine(req) {
  const why = typeof req.query?.why === "string" ? req.query.why.slice(0, 20) : "";
  const step = Number.parseInt(String(req.query?.step ?? ""), 10);
  const parts = [why ? `for ${why}` : "with no reason given"];
  if (Number.isFinite(step) && step > 0) parts.push(`step ${step}`);
  parts.push(`from ${clientOf(req.headers?.["user-agent"])}`);
  // The path alone: the query is the reason and the step, said above.
  return `[fresh] ${req.path.slice(0, 80)} ${parts.join(", ")}`;
}

/**
 * The page router. `log` and `now` are the tests'.
 * @param {{ buildDir: string, log?: (line: string) => void, now?: () => number }} options
 */
export default function pageRouter({ buildDir, log = console.log, now = Date.now }) {
  const router = Router();
  let minute = 0;
  let logged = 0;
  let skipped = 0;

  function note(req) {
    const at = Math.floor(now() / 60_000);
    if (at !== minute) {
      if (skipped > 0) log(`[fresh] … and ${skipped} more not logged in the minute before`);
      minute = at;
      logged = 0;
      skipped = 0;
    }
    if (logged >= LOG_PER_MINUTE) {
      skipped++;
      return;
    }
    logged++;
    log(freshLine(req));
  }

  router.get("/{*path}", async (req, res) => {
    if (req.path.startsWith("/assets/")) {
      res.status(404).set(NOT_STORED).type("text/plain").send("Not found");
      return;
    }
    if (/^\/fresh(\/|$)/.test(req.path)) note(req);
    // Read and sent as it is: res.sendFile and res.send both add an ETag
    // (Express wires the app's etag setting into send), and an ETag is what a
    // browser revalidates a stored copy with.
    const page = await fs.readFile(path.join(buildDir, "index.html"));
    res.status(200).set(NOT_STORED).type("html").end(page);
  });

  return router;
}
