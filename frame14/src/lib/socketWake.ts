import { socket } from "./socket";

/**
 * The socket's connection, as the page comes and goes.
 *
 * **Joining** (0.185.1). lib/socket opens the transport as it loads;
 * `startSocket` — App's effect, once the page has mounted — joins. Nothing
 * here touches the connection before that.
 *
 * **Coming back** (0.139, the user: the app "sometimes fails to reconnect and
 * just says connecting when the app has been in the background"). A phone
 * freezes a background page — its timers, its network — and socket.io's
 * reconnection waits out a backoff that was frozen with them, or holds a
 * connection the OS cut while asleep as connected until the ping times out,
 * most of a minute later. So when the page is visible again (visibilitychange,
 * a page restored from the back-forward cache, the network coming back):
 *
 * - not connected: a fresh connection now — unless one is already on its way;
 * - away LONG_AWAY_MS or more: a fresh connection now, without asking the old
 *   one anything — the server has given up on a page that didn't answer its
 *   pings by then;
 * - otherwise an `echo` to the server, and a fresh connection if no answer
 *   comes in ECHO_TIMEOUT_MS.
 *
 * **A command waits for that answer** (0.185.1, `whenSocketChecked`). A socket
 * the OS cut still says it is connected; a light tapped while the echo was
 * out was written into it and never sent again — the tile span for three
 * seconds, then "No answer from the server", and the light hadn't changed.
 * Held until the echo answers (a round trip) or the fresh connection is
 * asked for (socket.io then keeps it until that one is up), it arrives.
 */

/** How long a connected socket has to answer the echo. Three seconds until
 *  0.185.1; a live one answers in a round trip. */
export const ECHO_TIMEOUT_MS = 800;

/**
 * Away this long, the old connection isn't asked: the server pings every 25
 * seconds and closes a socket that hasn't answered in 20 (socket.io's
 * defaults, index.js sets none), so from here on it may be gone at the far
 * end whatever this end believes.
 */
export const LONG_AWAY_MS = 20_000;

/**
 * A connection begun less than this ago is left to arrive. A launch's first
 * handshake is still on its way when the page's first `visibilitychange` or
 * `online` comes; dropping it for another only cost the time it had spent.
 */
export const FRESH_ATTEMPT_MS = 5_000;

/** What is needed of the socket — the real one, or a test's stand-in. */
export type Wakeable = {
  connected: boolean;
  /** This connection's id: a new one each time it joins. */
  id?: string;
  connect(): unknown;
  disconnect(): unknown;
  timeout(ms: number): {
    emit(event: "echo", ack: (err: Error | null) => void): unknown;
  };
  /** The manager, which says when socket.io itself tries again. */
  io?: { on(event: "reconnect_attempt", fn: () => void): unknown };
};

type Doc = Pick<Document, "addEventListener" | "visibilityState">;
type Win = Pick<Window, "addEventListener">;

export function createSocketLife(s: Wakeable, now: () => number = Date.now) {
  let started = false;
  // When the connection in the making was begun (by the clock on the wall: a
  // frozen page's own clock may not have moved).
  let attemptAt: number | null = null;
  let hiddenAt: number | null = null;
  // The echo that is out, if one is: settles when it is answered or given up.
  let check: Promise<void> | null = null;

  s.io?.on("reconnect_attempt", () => {
    attemptAt = now();
  });

  /** A fresh connection: the stale socket closed, a new one opened. */
  function reconnect() {
    attemptAt = now();
    s.disconnect();
    s.connect();
  }

  /** A fresh connection, unless one is already on its way. */
  function reconnectUnlessUnderWay() {
    if (attemptAt != null && now() - attemptAt < FRESH_ATTEMPT_MS) return;
    reconnect();
  }

  /** The app has mounted: the socket joins. Once. */
  function start() {
    if (started) return;
    started = true;
    attemptAt = now();
    s.connect();
  }

  /** The check a return to the page makes, `awayMs` out of sight. */
  function wake(awayMs = 0) {
    // Not joined yet: the launch's own connection is still to come.
    if (!started) return;
    if (!s.connected) {
      reconnectUnlessUnderWay();
      return;
    }
    if (awayMs >= LONG_AWAY_MS) {
      reconnect();
      return;
    }
    if (check) return;
    const asked = s.id;
    check = new Promise((resolve) => {
      s.timeout(ECHO_TIMEOUT_MS).emit("echo", (err: Error | null) => {
        // No answer: this connection is dead. Unless socket.io has replaced
        // it meanwhile — the echo went down with the old one, and the new
        // one is not to be dropped for it.
        if (err) {
          if (!s.connected) reconnectUnlessUnderWay();
          else if (s.id === asked) reconnect();
        }
        check = null;
        resolve();
      });
    });
  }

  /**
   * Runs `send` once the socket's life isn't in question: at once, but for
   * the moment an echo is out.
   */
  function whenChecked(send: () => void) {
    if (check) void check.then(send);
    else send();
  }

  /** Listens for the page's returns; the handlers are returned for a test to call. */
  function install(doc: Doc, win: Win) {
    const onVisibility = () => {
      if (doc.visibilityState !== "visible") {
        hiddenAt = now();
        return;
      }
      const away = hiddenAt == null ? 0 : now() - hiddenAt;
      hiddenAt = null;
      wake(away);
    };
    // Only a page restored from the back-forward cache, however long it was
    // there. A page's first `pageshow`, right after `load`, isn't a return:
    // until 0.185.1 it found the launch's socket still connecting and
    // started the handshake over, on every launch.
    const onPageShow = (e: Pick<PageTransitionEvent, "persisted">) => {
      if (e.persisted) wake(LONG_AWAY_MS);
    };
    const onOnline = () => {
      if (doc.visibilityState === "visible") wake();
    };
    doc.addEventListener("visibilitychange", onVisibility);
    win.addEventListener("pageshow", onPageShow);
    win.addEventListener("online", onOnline);
    return { onVisibility, onPageShow, onOnline };
  }

  return { start, wake, whenChecked, install };
}

const life = createSocketLife(socket);

/** The app has mounted: the socket joins (App's effect). */
export const startSocket = () => life.start();

/** Runs `send` — a command — once the socket's life isn't in question. */
export const whenSocketChecked = (send: () => void) => life.whenChecked(send);

if (typeof document !== "undefined" && !import.meta.env.VITEST)
  life.install(document, window);
