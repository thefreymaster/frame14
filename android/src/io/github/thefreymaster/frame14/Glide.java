package io.github.thefreymaster.frame14;

/**
 * The way from black to Frame14's brightness as the screen comes on. Nothing here is Android's.
 * Brightness is 0 to 1; the way is even to the eye, which sees a small light's changes far more
 * than a bright one's, and slows as it arrives.
 */
final class Glide {
  static final long FADE_MS = 1_000;
  /** A new target given at the very end still takes this long to reach. */
  private static final long TURN_MS = 200;
  private static final double EYE = 2.2;

  private final long began;
  private long since;
  private long until;
  private float from;
  private float to;

  Glide(long at, float target) {
    began = since = at;
    until = at + FADE_MS;
    to = target;
  }

  /** How much of the fade is behind, 0 to 1, slowing towards its end: the black cover's way. */
  float share(long at) {
    return eased(at, began, began + FADE_MS);
  }

  /** The brightness at `at`. */
  float value(long at) {
    double a = Math.pow(from, 1 / EYE);
    double b = Math.pow(to, 1 / EYE);
    return (float) Math.pow(a + (b - a) * eased(at, since, until), EYE);
  }

  /** A new target on the way, from wherever it has got to. */
  void aim(float target, long at) {
    if (target == to) return;
    from = value(at);
    to = target;
    since = at;
    until = Math.max(until, at + TURN_MS);
  }

  boolean done(long at) {
    return at >= until;
  }

  private static float eased(long at, long start, long end) {
    float left = 1 - Math.max(0, Math.min(1, (at - start) / (float) (end - start)));
    return 1 - left * left;
  }
}
