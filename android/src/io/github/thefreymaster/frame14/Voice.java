package io.github.thefreymaster.frame14;

import java.util.ArrayList;
import java.util.List;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Listening for the wake word, and the turn that follows it. Frame14 has Home Assistant do the
 * listening: the app asks it to ({@code assist:listen}), streams it the microphone, and hears from
 * it that the word was said. What is heard from then on is a turn, which the page shows and whose
 * reply it plays; once it has left the page's screen the app listens again.
 *
 * <p>It only listens while the page wants it, the link is up and the tablet may hear: Android has
 * allowed the microphone, and either the screen is dark or Frame14 is what it shows. Anything it
 * waits for may never come, so each wait has its end.
 *
 * <p>Nothing here is Android's, so all of it is tested. Every call is on one thread, and the room
 * calls nothing back from inside one.
 */
final class Voice {
  /** The tablet and the link, as far as this needs them. */
  interface Room {
    /** Asks for {@code assist:listen}; the answer comes to {@link #answered} under `ask`. */
    void listen(int ask, boolean reset);

    /** Tells the add-on something with nothing to it. */
    void say(String event);

    /** Opens the microphone, which answers to {@link #microphone}, or closes it. */
    void microphone(boolean open);

    /** Whether what the microphone hears goes to the add-on. */
    void sound(boolean out);

    /** A message for the page, as src/globals.d.ts has them. */
    void page(JSONObject message);

    /** The wake word was said. */
    void heard();

    /** The turn that began with it is over. */
    void over();

    /** Milliseconds, only ever going up. */
    long uptime();
  }

  /** A screen that has just come on shows Frame14 a moment later: not yet a reason to stop. */
  static final long AWAY_MS = 3_000;
  static final long ANSWER_MS = 20_000;
  private static final long OPEN_MS = 20_000;
  static final long FIRST_WAIT_MS = 2_000;
  static final long MAX_WAIT_MS = 60_000;
  /** Listening this long, it works: the next trouble is waited out from the start again. */
  static final long SETTLED_MS = 10_000;
  static final long RECORD_MS = 20_000;
  static final long RUN_MS = 150_000;
  /** How long a run may go on after the page has left it. */
  static final long LEFT_MS = 10_000;
  /** How long a turn waits, once its run is over, for a page that isn't there, and for one that is. */
  static final long NO_PAGE_MS = 10_000;
  static final long REPLY_MS = 90_000;
  /** Talk again within this and it is the same conversation. */
  static final long TALK_MS = 5 * 60_000;

  private enum Mic { SHUT, OPENING, OPEN }

  private enum Run { NONE, ASKED, LISTENING, TURN }

  private final Room room;

  private boolean wanted;
  private boolean up;
  private boolean allowed;
  private boolean there;
  private long leftAt = -AWAY_MS;

  private Mic mic = Mic.SHUT;
  private long openedAt;
  private Run run = Run.NONE;
  private int asks;
  private long askedAt;
  private long listeningAt;
  /** Why it isn't listening, or null, and when to try again. */
  private String trouble;
  private String troubleSays;
  private long retryAt;
  private long wait = FIRST_WAIT_MS;
  private boolean out;
  private Long talkedAt;

  // ---- The turn
  private final List<JSONObject> turn = new ArrayList<>();
  private long heardAt;
  private long endedAt;
  private long pageDoneAt;
  /** The turn's words are still wanted. */
  private boolean talking;
  private boolean ended;
  /** The page has said it is over on its screen. */
  private boolean done;

  private boolean page;
  private String told;

  Voice(Room room) {
    this.room = room;
  }

  /** Whether it needs a tick a second. */
  boolean busy() {
    return wanted || run == Run.TURN;
  }

  /** As it was last wanted, before any page is back. */
  void want(boolean on) {
    wanted = on;
    settle();
  }

  void link(boolean up) {
    this.up = up;
    if (!up) {
      // The add-on forgot the run with the connection: nothing to stop.
      if (run == Run.ASKED || run == Run.LISTENING) drop();
      if (run == Run.TURN && !ended) {
        failTurn("disconnected", "The connection to Frame14 was lost.");
      }
    }
    settle();
  }

  /** `allowed`: Android lets the app use the microphone. `there`: dark, or Frame14 showing. */
  void hear(boolean allowed, boolean there) {
    if (this.there && !there) leftAt = room.uptime();
    this.allowed = allowed;
    this.there = there;
    settle();
  }

  void tick() {
    settle();
  }

  // ---- The page

  /** The page says whether it wants listening; its first word since it loaded says it is there. */
  void page(boolean on) {
    wanted = on;
    boolean arrives = !page;
    settle();
    if (!arrives) return;
    page = true;
    told = null;
    tellStatus();
    if (run == Run.TURN && !done) for (JSONObject message : turn) room.page(message);
  }

  /** Another load has begun, or the page is gone. */
  void gone() {
    page = false;
  }

  /** The turn has left the page's screen. */
  void voiceOver() {
    if (run != Run.TURN || done) return;
    done = true;
    pageDoneAt = room.uptime();
    settle();
  }

  /** Somebody tapped the turn away: the add-on sends no more of it. */
  void cancel() {
    if (run != Run.TURN || ended) return;
    room.say("assist:cancel");
    end();
    done = true;
    settle();
  }

  // ---- The add-on

  void answered(int ask, boolean ok, String code, String message) {
    if (ask != asks || run != Run.ASKED) {
      // Accepted after all, and after it stopped being wanted: stopped again.
      if (ok && run == Run.NONE && !mayListen()) room.say("assist:listen_stop");
      return;
    }
    if (ok) {
      run = Run.LISTENING;
      listeningAt = room.uptime();
      trouble = null;
    } else stopped(code, message);
    settle();
  }

  /** {@code assist:wake}: the word was heard, or the listening ended. */
  void wake(JSONObject said) {
    String type = said.optString("type");
    if (type.equals("heard")) heard();
    else if (type.equals("ended") && (run == Run.ASKED || run == Run.LISTENING)) {
      stopped(said.optString("code", "unknown"), said.optString("message", null));
      settle();
    }
  }

  private void heard() {
    if (run == Run.TURN) return;
    if (run == Run.NONE && !mayListen()) {
      // Too late, and it holds the one turn there is until it is let go.
      room.say("assist:cancel");
      return;
    }
    run = Run.TURN;
    asks++;
    trouble = null;
    heardAt = room.uptime();
    talking = true;
    ended = false;
    done = false;
    turn.clear();
    keep(message("heard"));
    room.heard();
    settle();
  }

  /** {@code assist:event}, of the turn. */
  void event(JSONObject event) {
    if (run != Run.TURN || ended) return;
    String type = event.optString("type");
    if (type.equals("intent-progress")) return;
    keep(put(message("event"), "event", event));
    if (type.equals("stt-vad-end")) endSound();
    else if (type.equals("intent-end")) talkedAt = room.uptime();
    else if (type.equals("run-end")) end();
    settle();
  }

  /** {@code assist:error}, of the turn. */
  void error(JSONObject error) {
    if (run != Run.TURN || ended) return;
    keep(put(message("error"), "error", error));
    end();
    settle();
  }

  // ---- The microphone

  /** It opened (`failure` null), or it couldn't, or it stopped giving anything. */
  void microphone(String failure) {
    if (mic == Mic.SHUT) return;
    if (failure == null) mic = Mic.OPEN;
    else lose(failure);
    settle();
  }

  private void lose(String failure) {
    mic = Mic.SHUT;
    room.microphone(false);
    if (run == Run.TURN) endSound();
    else if (run != Run.NONE) room.say("assist:listen_stop");
    troubled(failure, null);
  }

  // ---- What follows

  /** A change to "may not" only counts once it has lasted. */
  private boolean may() {
    return allowed && (there || room.uptime() - leftAt < AWAY_MS);
  }

  private boolean mayListen() {
    return wanted && up && may();
  }

  /** Everything that follows from how things are now. */
  private void settle() {
    long now = room.uptime();
    if (run == Run.TURN) follow(now);
    boolean may = mayListen();
    if (run != Run.TURN && !may) {
      if (run != Run.NONE) {
        room.say("assist:listen_stop");
        drop();
      }
      trouble = null;
      retryAt = 0;
      wait = FIRST_WAIT_MS;
    }

    // A turn under way is heard out, though nothing would start one now.
    boolean open = may || (run == Run.TURN && talking && allowed);
    if (!open && mic != Mic.SHUT) {
      mic = Mic.SHUT;
      room.microphone(false);
    } else if (open && mic == Mic.SHUT && now >= retryAt) {
      mic = Mic.OPENING;
      openedAt = now;
      room.microphone(true);
    } else if (mic == Mic.OPENING && now - openedAt >= OPEN_MS) lose("no-device");

    if (run == Run.ASKED && now - askedAt >= ANSWER_MS) stopped("no-answer", null);
    if (run == Run.NONE && may && mic == Mic.OPEN && now >= retryAt) {
      run = Run.ASKED;
      askedAt = now;
      room.listen(++asks, talkedAt == null || now - talkedAt >= TALK_MS);
    }

    sound(run == Run.LISTENING || (run == Run.TURN && talking));
    tellStatus();
  }

  private void follow(long now) {
    if (talking && now - heardAt >= RECORD_MS) endSound();
    if (!ended && now - heardAt >= RUN_MS) {
      room.say("assist:cancel");
      failTurn("timeout", "The assistant took too long to answer.");
    }
    if (!ended && done && now - pageDoneAt >= LEFT_MS) {
      room.say("assist:cancel");
      end();
    }
    if (!ended) return;
    long since = now - endedAt;
    if (done || (!page && since >= NO_PAGE_MS) || since >= REPLY_MS) {
      run = Run.NONE;
      turn.clear();
      room.over();
    }
  }

  /** The listening is over, or never began. */
  private void stopped(String code, String message) {
    if (code.equals("wake-word-timeout") || code.equals("timeout") || code.equals("run-end")) {
      // It ran its course: again at once.
      drop();
      trouble = null;
      retryAt = 0;
      wait = FIRST_WAIT_MS;
    } else if (code.equals("busy")) {
      drop();
      trouble = null;
      retryAt = room.uptime() + FIRST_WAIT_MS;
    } else troubled(code, message);
  }

  private void troubled(String code, String message) {
    long now = room.uptime();
    if (run == Run.LISTENING && now - listeningAt >= SETTLED_MS) wait = FIRST_WAIT_MS;
    if (run != Run.TURN) drop();
    trouble = code;
    troubleSays = message;
    retryAt = now + wait;
    wait = Math.min(MAX_WAIT_MS, wait * 2);
  }

  /** No run any more; an answer still on its way is to an older ask. */
  private void drop() {
    run = Run.NONE;
    asks++;
  }

  private void failTurn(String code, String message) {
    keep(put(message("error"), "error", put(put(new JSONObject(), "code", code), "message", message)));
    end();
  }

  private void end() {
    ended = true;
    endedAt = room.uptime();
    talking = false;
    sound(false);
  }

  private void endSound() {
    if (!talking) return;
    talking = false;
    sound(false);
    room.say("assist:audio_end");
  }

  private void sound(boolean on) {
    if (on == out) return;
    out = on;
    room.sound(on);
  }

  private void keep(JSONObject message) {
    turn.add(message);
    if (page) room.page(message);
  }

  private void tellStatus() {
    if (!page) return;
    String status;
    String code = null;
    if (!wanted) status = "off";
    else if (!up) {
      status = "error";
      code = "disconnected";
    } else if (run == Run.TURN) status = "listening";
    else if (!allowed) {
      status = "error";
      code = "denied";
    } else if (!may()) status = "paused";
    else if (trouble != null) {
      status = "error";
      code = trouble;
    } else status = run == Run.LISTENING ? "listening" : "starting";

    String now = status + " " + code;
    if (now.equals(told)) return;
    told = now;
    JSONObject message = put(put(message("listening"), "status", status), "code", code);
    if (code != null && code.equals(trouble)) put(message, "message", troubleSays);
    room.page(message);
  }

  private static JSONObject message(String type) {
    return put(new JSONObject(), "type", type);
  }

  /** A null value leaves the key out. */
  private static JSONObject put(JSONObject into, String key, Object value) {
    try {
      return into.put(key, value);
    } catch (JSONException e) {
      // Only for a number that is none, and there is none here.
      throw new IllegalStateException(e);
    }
  }
}
