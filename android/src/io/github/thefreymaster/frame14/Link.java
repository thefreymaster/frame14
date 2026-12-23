package io.github.thefreymaster.frame14;

import java.io.EOFException;
import java.io.IOException;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The app's own line to Frame14: a Socket.IO connection beside the page's. With the screen off
 * Android puts the page to sleep, so an "on" sent to it may never be heard; this one the service
 * holds open, day and night. It reconnects by itself, a second after a drop and then ever less
 * often, up to {@link #MAX_WAIT_MS}.
 */
final class Link {
  /** SIGN_IN: something in front of Frame14 (Cloudflare Access) wants to know who this is. */
  enum State { CONNECTING, UP, SIGN_IN, DOWN }

  /** Called on the link's thread. */
  interface Listener {
    void onLink(State state);

    void onHeard(String event, Object value);
  }

  /** What Frame14 answered to something asked of it. Called on the link's thread. */
  interface Answer {
    void answered(Object value);
  }

  /** The page's cookies for an address, or null: a sign-in made there holds here too. */
  interface Cookies {
    String of(String address);
  }

  private static final String PATH = "/socket.io/?EIO=4&transport=websocket";
  private static final int CONNECT_MS = 10_000;
  private static final int ANSWER_MS = 15_000;
  private static final int FIRST_WAIT_MS = 1_000;
  static final int MAX_WAIT_MS = 30_000;

  private final String address;
  private final String agent;
  private final Cookies cookies;
  private final Listener listener;
  private final Object lock = new Object();
  private Ws ws;
  private boolean up;
  private boolean stopped;
  private boolean hurried;
  /** The answers Frame14 owes, by the number each was asked under. */
  private final Map<Integer, Answer> owed = new HashMap<>();
  private int asks;

  Link(String address, String agent, Cookies cookies, Listener listener) {
    this.address = address;
    this.agent = agent;
    this.cookies = cookies;
    this.listener = listener;
  }

  void start() {
    Thread thread = new Thread(this::run, "frame14-link");
    thread.setDaemon(true);
    thread.start();
  }

  /** Ends the link for good. Nothing more is heard from it. */
  void stop() {
    synchronized (lock) {
      stopped = true;
      if (ws != null) ws.close();
      lock.notifyAll();
    }
  }

  /** The network is back, or someone signed in: try now rather than at the next turn. */
  void hurry() {
    synchronized (lock) {
      hurried = true;
      lock.notifyAll();
    }
  }

  /**
   * Tells Frame14 something. Lost while the link is down: everything said here is how things are
   * now, and is said again when it matters. Not on the main thread, since it writes to the network.
   */
  void say(String event, Object value) {
    Ws open;
    synchronized (lock) {
      open = up ? ws : null;
    }
    if (open == null) return;
    try {
      open.send("42" + new JSONArray().put(event).put(value));
    } catch (IOException e) {
      open.close();
    }
  }

  /**
   * Asks Frame14 something. Lost while the link is down, and the answer with it if the link drops
   * first: whoever asks has to stop waiting by itself. Not on the main thread.
   */
  void ask(String event, Object value, Answer answer) {
    Ws open;
    int number;
    synchronized (lock) {
      if (!up) return;
      open = ws;
      number = asks++;
      owed.put(number, answer);
    }
    try {
      open.send("42" + number + new JSONArray().put(event).put(value));
    } catch (IOException e) {
      open.close();
    }
  }

  /** Sends Frame14 a piece of sound. Lost while the link is down. Not on the main thread. */
  void say(String event, byte[] sound) {
    Ws open;
    synchronized (lock) {
      open = up ? ws : null;
    }
    if (open == null) return;
    try {
      JSONObject place = new JSONObject().put("_placeholder", true).put("num", 0);
      // Socket.IO's binary event: one attachment, which follows as a frame of its own.
      open.send("451-" + new JSONArray().put(event).put(place), sound);
    } catch (IOException | JSONException e) {
      open.close();
    }
  }

  private void run() {
    int wait = FIRST_WAIT_MS;
    while (true) {
      State ended = State.DOWN;
      if (!tell(State.CONNECTING)) return;
      try {
        converse();
      } catch (Ws.Refused e) {
        boolean asked = e.status == 401 || e.status == 403 || (e.status >= 300 && e.status < 400);
        if (asked) ended = State.SIGN_IN;
      } catch (IOException | JSONException e) {
        // Down: said below, and tried again.
      }
      boolean wasUp;
      synchronized (lock) {
        wasUp = up;
        up = false;
        owed.clear();
        if (ws != null) ws.close();
        ws = null;
      }
      if (!tell(ended)) return;
      if (wasUp) wait = FIRST_WAIT_MS;
      if (!pause(wait)) return;
      wait = Math.min(MAX_WAIT_MS, wait * 2);
    }
  }

  /** Returns false once the link is stopped, and then says nothing. */
  private boolean tell(State state) {
    synchronized (lock) {
      if (stopped) return false;
    }
    listener.onLink(state);
    return true;
  }

  private boolean pause(int ms) {
    long until = System.nanoTime() + ms * 1_000_000L;
    synchronized (lock) {
      while (!stopped && !hurried) {
        long left = (until - System.nanoTime()) / 1_000_000L;
        if (left <= 0) break;
        try {
          lock.wait(left);
        } catch (InterruptedException e) {
          return false;
        }
      }
      hurried = false;
      return !stopped;
    }
  }

  /** Connects and listens; only ever ends by throwing. */
  private void converse() throws IOException, JSONException {
    Map<String, String> headers = new LinkedHashMap<>();
    headers.put("User-Agent", agent);
    String cookie = cookies.of(address);
    if (cookie != null) headers.put("Cookie", cookie);
    Ws open = Ws.open(address, PATH, headers, CONNECT_MS, ANSWER_MS);
    synchronized (lock) {
      ws = open;
      if (stopped) open.close();
    }
    while (true) {
      String packet = open.read();
      char kind = packet.isEmpty() ? '6' : packet.charAt(0);
      if (kind == '0') {
        // Engine.IO's hello: how often it pings, and how long it waits. Past both, nobody's there.
        JSONObject hello = new JSONObject(packet.substring(1));
        open.expectWithin(hello.getInt("pingInterval") + hello.getInt("pingTimeout"));
        // The page says the same of itself (src/lib/deviceName): one frame, not two devices.
        open.send("40{\"device\":\"Frame\"}");
      } else if (kind == '1') throw new EOFException("closed by Frame14");
      else if (kind == '2') open.send("3" + packet.substring(1));
      else if (kind == '4') hear(packet.substring(1));
    }
  }

  /** A Socket.IO packet: connected, an event, an answer, or the end of it. */
  private void hear(String packet) throws IOException, JSONException {
    char kind = packet.isEmpty() ? ' ' : packet.charAt(0);
    if (kind == '0') {
      synchronized (lock) {
        up = true;
      }
      tell(State.UP);
    } else if (kind == '1' || kind == '4') throw new EOFException("turned away by Frame14");
    else if (kind == '2') {
      int from = packet.indexOf('[');
      if (from == -1) return;
      JSONArray event = new JSONArray(packet.substring(from));
      synchronized (lock) {
        if (stopped) return;
      }
      listener.onHeard(event.getString(0), event.opt(1));
    } else if (kind == '3') answer(packet);
  }

  private void answer(String packet) throws JSONException {
    int from = packet.indexOf('[');
    if (from < 2 || !packet.substring(1, from).matches("\\d{1,9}")) return;
    Answer answer;
    synchronized (lock) {
      if (stopped) return;
      answer = owed.remove(Integer.parseInt(packet.substring(1, from)));
    }
    if (answer != null) answer.answered(new JSONArray(packet.substring(from)).opt(0));
  }
}
