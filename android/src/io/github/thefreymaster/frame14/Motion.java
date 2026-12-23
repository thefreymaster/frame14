package io.github.thefreymaster.frame14;

import java.nio.ByteBuffer;
import java.util.Arrays;

/**
 * Whether something is moving in front of the camera, from how bright its picture is and nothing
 * else: the picture is averaged down to a coarse grid, and held against how the grid has looked
 * over the last second or so. Nothing is recognised, kept or sent.
 *
 * <p>What isn't movement: the whole picture growing lighter or darker (the camera finding its
 * exposure, a cloud), which is taken out first; a faint shadow; and the noise of a dim room, which
 * the bar rises over. A lamp switched on in one corner is: somebody did that.
 */
final class Motion {
  static final int COLUMNS = 32;
  static final int ROWS = 24;
  private static final int CELLS = COLUMNS * ROWS;

  /** How much of the picture must change, for each setting: low, medium, high sensitivity. */
  static final float[] BARS = {0.06f, 0.02f, 0.008f};

  /** Darker than this, of 255, and there is nothing to see. */
  private static final float DARK = 6;
  /** Brighter than this a cell is burnt out, and says nothing. */
  private static final float BURNT = 245;
  /** Of a cell's change to the picture's own brightness, the least that counts. */
  private static final float LEAST_SHARE = 0.10f;
  private static final float LEAST = 3;
  /** The bar over the noise, in multiples of a still cell's usual flicker. */
  private static final float OVER_NOISE = 6;
  /** How fast the grid's usual look follows the present one, a picture. */
  private static final float LEARN = 0.15f;
  /** So many pictures in a row have to say it: one alone can be a glitch. */
  private static final int IN_A_ROW = 2;

  private final float[] usual = new float[CELLS];
  private final float[] now = new float[CELLS];
  private final float[] change = new float[CELLS];
  private final float[] sorted = new float[CELLS];
  private boolean started;
  private float share;
  private boolean dark;
  private int inARow;

  /** Forgets the room: the next picture is the first. */
  void reset() {
    started = false;
    share = 0;
    dark = false;
    inARow = 0;
  }

  /** Takes a picture's brightness plane and says whether something is moving, by `bar`. */
  boolean look(ByteBuffer luma, int width, int height, int rowStride, int pixelStride, float bar) {
    float mean = shrink(luma, width, height, rowStride, pixelStride);
    dark = mean < DARK;
    if (dark || !started) {
      System.arraycopy(now, 0, usual, 0, CELLS);
      started = !dark;
      share = 0;
      inARow = 0;
      return false;
    }

    float gain = gain();
    for (int i = 0; i < CELLS; i++) {
      float expected = usual[i] * gain;
      boolean burnt = expected > BURNT || now[i] > BURNT;
      change[i] = burnt ? 0 : Math.abs(now[i] - expected);
      usual[i] = expected + LEARN * (now[i] - expected);
    }
    System.arraycopy(change, 0, sorted, 0, CELLS);
    Arrays.sort(sorted);
    float least = Math.max(Math.max(LEAST, LEAST_SHARE * mean), OVER_NOISE * sorted[CELLS / 2]);
    int moved = 0;
    for (float c : change) if (c > least) moved++;
    share = moved / (float) CELLS;
    inARow = share >= bar ? inARow + 1 : 0;
    return inARow >= IN_A_ROW;
  }

  /** How much of the last picture had changed, 0 to 1. */
  float share() {
    return share;
  }

  /** The last picture was too dark to see anything in. */
  boolean isDark() {
    return dark;
  }

  /** The picture averaged down to the grid; returns its mean. */
  private float shrink(ByteBuffer luma, int width, int height, int rowStride, int pixelStride) {
    float total = 0;
    for (int row = 0; row < ROWS; row++) {
      int top = row * height / ROWS;
      int bottom = (row + 1) * height / ROWS;
      for (int column = 0; column < COLUMNS; column++) {
        int left = column * width / COLUMNS;
        int right = (column + 1) * width / COLUMNS;
        int sum = 0;
        for (int y = top; y < bottom; y++) {
          int at = y * rowStride + left * pixelStride;
          for (int x = left; x < right; x++, at += pixelStride) sum += luma.get(at) & 0xff;
        }
        float mean = sum / (float) ((bottom - top) * (right - left));
        now[row * COLUMNS + column] = mean;
        total += mean;
      }
    }
    return total / CELLS;
  }

  /** How much lighter the whole picture is than usual: the middle one of the cells' own ratios. */
  private float gain() {
    int count = 0;
    for (int i = 0; i < CELLS; i++) {
      if (usual[i] < DARK || usual[i] > BURNT || now[i] > BURNT) continue;
      sorted[count++] = now[i] / usual[i];
    }
    if (count < CELLS / 4) return 1;
    Arrays.sort(sorted, 0, count);
    return sorted[count / 2];
  }
}
