package io.github.thefreymaster.frame14;

import org.json.JSONObject;

/**
 * What the tablet's screen should be doing. Frame14 decides (its schedule, its Settings page, Home
 * Assistant), and its word is carried out here; what happens at the tablet itself (movement, the
 * power button) is carried out at once and told to Frame14, so every device's Settings show the
 * screen as it is.
 *
 * <p>Movement only counts after a quiet spell: neither someone turning the screen off and walking
 * away, nor the camera finding its exposure in the dark, turns it back on. And only in the hours
 * Frame14 keeps the screen on, when it has a schedule.
 *
 * <p>The wake word lights a dark screen too. Said outside those hours, the screen is only borrowed:
 * it goes dark again a minute after the talk is over, or five minutes after the last touch, unless
 * Frame14 has asked for it on since.
 *
 * <p>Most tablets light their screen as the charger comes or goes. Nobody asked for that, and an
 * outlet on a timer does it in the night: the screen goes dark again.
 *
 * <p>Nothing here is Android's, so all of it is tested. Every call is on one thread.
 */
final class ScreenKeeper {
  /** The tablet, as far as this needs one. */
  interface Tablet {
    void wake();

    /** Frame14 to the front, without waiting for the screen to be seen lit. */
    void front();

    /** False when the app isn't allowed to. */
    boolean sleep();

    /** 0 to 255, Frame14's scale. */
    void brightness(int level);

    /** Whether the camera should be watching the room. */
    void watch(boolean on);

    /** Tells Frame14 the screen is on or off, and what turned it. */
    void tell(boolean on, String why);

    /** Milliseconds, only ever going up. */
    long uptime();

    /** The time of day, as Frame14's schedule writes it: 06:30. */
    String clock();
  }

  /** Nothing moving for this long, and the next movement is somebody arriving. */
  static final long QUIET_MS = 10_000;
  /** A screen that comes on this soon after movement was seen came on because of it. */
  private static final long WAKING_MS = 5_000;
  /** And one that comes on this soon after the charger came or went, because of that. */
  private static final long CHARGER_MS = 3_000;
  /** How long a screen borrowed by voice stays on after the talk is over, and after a touch. */
  static final long BORROWED_MS = 60_000;
  static final long TOUCHED_MS = 5 * 60_000;
  /** Frame14's own level for its dark hours (screen.js's DARK_BRIGHTNESS). */
  private static final int DARKEST = 0;

  private final Tablet tablet;
  private boolean lit;
  private boolean wakeOnMotion;
  private JSONObject schedule;
  /** The screen as Frame14 has it; null while that isn't known. */
  private Boolean said;
  private boolean justLinked;
  private boolean watching;
  private boolean armed;
  private long stillSince;
  private long wokenAt = -WAKING_MS;
  private String wokenBy;
  /** The wake word lit the screen outside its hours. */
  private boolean borrowed;
  private boolean talking;
  /** When a borrowed screen goes dark, with nobody talking. */
  private long darkAt;
  private long chargerAt = -CHARGER_MS;

  /** `schedule` is Frame14's as last heard, or null: the link can take a while, or be down. */
  ScreenKeeper(Tablet tablet, boolean lit, boolean wakeOnMotion, JSONObject schedule) {
    this.tablet = tablet;
    this.lit = lit;
    this.wakeOnMotion = wakeOnMotion;
    this.schedule = schedule;
  }

  /** The link is up. What Frame14 says of the screen next is how it was left, not a command. */
  void linked() {
    justLinked = true;
  }

  /** Frame14 turns the screen on or off. */
  void command(boolean on) {
    // Right after a wake an "on" is only Frame14 passing the app's own on.
    if (!on || tablet.uptime() - wokenAt >= WAKING_MS) borrowed = false;
    said = on;
    if (on) tablet.wake();
    else turnOff();
  }

  /** Not allowed to, the screen is still on, and Frame14 should say so. */
  private void turnOff() {
    if (!tablet.sleep() && lit) tell("not allowed to turn it off");
  }

  /** Frame14 sets the brightness, 0 to 255. */
  void brightness(int level) {
    tablet.brightness(Math.max(0, Math.min(255, level)));
  }

  /** Frame14's screen settings, sent as the link comes up and after every change. */
  void settings(JSONObject state) {
    String its = state.optString("state");
    if (!its.equals("on") && !its.equals("off")) return;
    boolean on = its.equals("on");
    JSONObject hours = state.optJSONObject("schedule");
    if (hours != null) schedule = hours;
    if (justLinked) {
      justLinked = false;
      JSONObject dark = state.optJSONObject("dark");
      if (dark != null && dark.optBoolean("enabled") && within(dark, "from", "to")) {
        tablet.brightness(DARKEST);
      } else if (!state.isNull("brightness")) {
        brightness(state.optInt("brightness", 255));
      }
      catchUp(on);
    } else said = on;
    decideToWatch();
  }

  /**
   * The link was down and the two disagree. An "off" missed meanwhile is carried out. An "on" never
   * is: a restarted Frame14 takes every screen to be on until told otherwise, and an update in the
   * night would light the room. In every other case the tablet is right, and Frame14 is told.
   */
  private void catchUp(boolean on) {
    boolean missedOff = !on && Boolean.TRUE.equals(said);
    said = on;
    if (on == lit) return;
    if (missedOff) turnOff();
    else tell("reconnected");
  }

  /** The charger came or went. */
  void charger() {
    chargerAt = tablet.uptime();
  }

  /** The screen went on or off, whoever did it. */
  void turned(boolean on) {
    if (on == lit) return;
    lit = on;
    if (!on) borrowed = false;
    long at = tablet.uptime();
    if (said == null || said != on) {
      if (on && at - wokenAt < WAKING_MS) tell(wokenBy);
      else if (on && at - chargerAt < CHARGER_MS) turnOff();
      else tell("at the tablet");
    }
    decideToWatch();
  }

  private void tell(String cause) {
    said = lit;
    tablet.tell(lit, cause);
  }

  /** Frame14 didn't hear it: said again when the link is back. */
  void untold() {
    said = null;
  }

  void setWakeOnMotion(boolean on) {
    wakeOnMotion = on;
    decideToWatch();
  }

  /** A picture from the camera, moving or still, and how much of it had changed, 0 to 1. */
  void saw(boolean moving, float share) {
    long at = tablet.uptime();
    if (!watching) return;
    if (!moving) {
      if (at - stillSince >= QUIET_MS) armed = true;
      return;
    }
    stillSince = at;
    if (!armed) return;
    armed = false;
    wokenAt = at;
    // How much, so that the add-on's log can tell somebody arriving from a passing light.
    wokenBy = "motion in " + Math.max(1, Math.round(100 * share)) + " percent of the view";
    tablet.wake();
  }

  /** The wake word was said. */
  void heard() {
    talking = true;
    if (lit) return;
    borrowed = !open();
    darkAt = 0;
    wokenAt = tablet.uptime();
    wokenBy = "voice";
    tablet.wake();
    tablet.front();
  }

  /** The talk the wake word began is over. */
  void talked() {
    talking = false;
    darkAt = Math.max(darkAt, tablet.uptime() + BORROWED_MS);
  }

  /** Somebody touched the screen, if only to tap the talk away. */
  void touched() {
    darkAt = tablet.uptime() + TOUCHED_MS;
  }

  /** Now and then: the schedule's hours begin and end by themselves. */
  void tick() {
    giveBack();
    decideToWatch();
  }

  private void giveBack() {
    if (!borrowed || talking || tablet.uptime() < darkAt) return;
    borrowed = false;
    if (!lit || open()) return;
    // Said first, so that the screen going dark isn't taken for somebody's doing.
    said = false;
    if (tablet.sleep()) tablet.tell(false, "voice over");
    else said = true;
  }

  private void decideToWatch() {
    boolean want = wakeOnMotion && !lit && open();
    if (want == watching) return;
    watching = want;
    armed = false;
    stillSince = tablet.uptime();
    tablet.watch(want);
  }

  /** Whether these are hours the screen is on in. */
  private boolean open() {
    return schedule == null || !schedule.optBoolean("enabled") || within(schedule, "on", "off");
  }

  /** Whether it is between two times of a setting, across midnight when the second is earlier. */
  private boolean within(JSONObject hours, String start, String end) {
    String from = hours.optString(start);
    String to = hours.optString(end);
    String now = tablet.clock();
    if (from.compareTo(to) < 0) return now.compareTo(from) >= 0 && now.compareTo(to) < 0;
    return now.compareTo(from) >= 0 || now.compareTo(to) < 0;
  }
}
