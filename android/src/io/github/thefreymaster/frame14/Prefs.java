package io.github.thefreymaster.frame14;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONException;
import org.json.JSONObject;

/** What this tablet was set up with. The screen's own settings are Frame14's to keep. */
final class Prefs {
  private final SharedPreferences kept;

  Prefs(Context context) {
    kept = context.getSharedPreferences("frame14", Context.MODE_PRIVATE);
  }

  /** Frame14 on the home network, where the app's own link goes; null until it is set up. */
  String address() {
    return kept.getString("address", null);
  }

  /** An https address for the page, when it has one of its own; or null. */
  String secure() {
    return kept.getString("secure", null);
  }

  /** Where the page is opened. */
  String page() {
    return secure() != null ? secure() : address();
  }

  void setAddresses(String address, String secure) {
    kept.edit().putString("address", address).putString("secure", secure).apply();
  }

  boolean wakeOnMotion() {
    return kept.getBoolean("wakeOnMotion", true);
  }

  void setWakeOnMotion(boolean on) {
    kept.edit().putBoolean("wakeOnMotion", on).apply();
  }

  /** 0 to 2, an index into {@link Motion#BARS}. */
  int sensitivity() {
    return Math.max(0, Math.min(Motion.BARS.length - 1, kept.getInt("sensitivity", 1)));
  }

  void setSensitivity(int level) {
    kept.edit().putInt("sensitivity", level).apply();
  }

  /** Whether the page last wanted the wake word listened for. */
  boolean listen() {
    return kept.getBoolean("listen", false);
  }

  void setListen(boolean on) {
    kept.edit().putBoolean("listen", on).apply();
  }

  /** Whether the tablet is held to this app. */
  boolean locked() {
    return kept.getBoolean("locked", false);
  }

  void setLocked(boolean on) {
    kept.edit().putBoolean("locked", on).apply();
  }

  /** The page at this address was made a frame once: after that it is what its Settings say. */
  boolean framed(String page) {
    // Until 0.2.1 one address alone was kept: another in between, and it was made one again.
    return kept.getBoolean("framed " + page, false) || page.equals(kept.getString("framed", null));
  }

  void setFramed(String page) {
    kept.edit().putBoolean("framed " + page, true).apply();
  }

  /** Frame14's schedule as last heard, for a start with the link down; or null. */
  JSONObject schedule() {
    try {
      return new JSONObject(kept.getString("schedule", ""));
    } catch (JSONException e) {
      return null;
    }
  }

  void keepSchedule(JSONObject schedule) {
    if (schedule == null || schedule.toString().equals(kept.getString("schedule", ""))) return;
    kept.edit().putString("schedule", schedule.toString()).apply();
  }
}
