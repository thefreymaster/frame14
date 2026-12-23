package io.github.thefreymaster.frame14;

/** When the battery is worth telling Frame14 about: as it changes, and now and then anyway. */
final class Battery {
  /** Home Assistant takes a tablet quiet for much longer than this to be gone. */
  static final long EVERY_MS = 5 * 60_000;

  private String told;
  private long toldAt;

  /** Whether `report`, how it is now, is to be told; taken as told if so. */
  boolean due(String report, long now) {
    if (report.equals(told) && now - toldAt < EVERY_MS) return false;
    told = report;
    toldAt = now;
    return true;
  }

  /** A new link: Frame14 may know nothing. */
  void forget() {
    told = null;
  }
}
