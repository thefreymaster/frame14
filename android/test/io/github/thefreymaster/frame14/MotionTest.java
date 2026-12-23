package io.github.thefreymaster.frame14;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.nio.ByteBuffer;
import java.util.Random;
import org.junit.Test;

/** Made-up pictures: a room with some shape to it, noise like a camera's, and things moving. */
public class MotionTest {
  private static final int W = 320, H = 240, ROW = 352;
  private static final float LOW = Motion.BARS[0], MEDIUM = Motion.BARS[1], HIGH = Motion.BARS[2];

  private final Motion motion = new Motion();
  private final Random random = new Random(14);

  /** Somebody: a patch of the picture `size` wide, at `x`, of their own brightness. */
  private static final class Body {
    final int x, y, width, height, shade;

    Body(int x, int y, int width, int height, int shade) {
      this.x = x;
      this.y = y;
      this.width = width;
      this.height = height;
      this.shade = shade;
    }
  }

  /** `light` is the room's; past `edge` across, a shadow takes it down to `shadow` of that. */
  private ByteBuffer shaded(double light, int edge, double shadow) {
    ByteBuffer luma = picture(light, 3, null);
    for (int y = 0; y < H; y++) {
      for (int x = edge; x < W; x++) {
        int at = y * ROW + x;
        luma.put(at, (byte) Math.round((luma.get(at) & 0xff) * shadow));
      }
    }
    return luma;
  }

  private ByteBuffer picture(double light, double noise, Body body) {
    ByteBuffer luma = ByteBuffer.allocateDirect(ROW * H);
    for (int y = 0; y < H; y++) {
      for (int x = 0; x < W; x++) {
        double room = 70 + 40 * Math.sin(x / 37.0) * Math.cos(y / 29.0) + (x > 220 ? 45 : 0);
        boolean in =
            body != null
                && x >= body.x && x < body.x + body.width
                && y >= body.y && y < body.y + body.height;
        double v = (in ? body.shade : room) * light + noise * random.nextGaussian();
        luma.put(y * ROW + x, (byte) Math.max(0, Math.min(255, Math.round(v))));
      }
      // Past the picture's edge a row is padding, and can hold anything.
      for (int x = W; x < ROW; x++) luma.put(y * ROW + x, (byte) random.nextInt(256));
    }
    return luma;
  }

  private boolean look(double light, double noise, Body body, float bar) {
    return motion.look(picture(light, noise, body), W, H, ROW, 1, bar);
  }

  private void settle(double light, double noise) {
    for (int i = 0; i < 12; i++) look(light, noise, null, HIGH);
  }

  /** How many of `pictures` say movement as somebody `width` wide walks across. */
  private int walkPast(int width, int height, int shade, double light, double noise, float bar) {
    int seen = 0;
    for (int i = 0; i < 16; i++) {
      if (look(light, noise, new Body(i * 18, 60, width, height, shade), bar)) seen++;
    }
    return seen;
  }

  @Test
  public void anEmptyRoomIsStill() {
    for (int i = 0; i < 300; i++) assertFalse("picture " + i, look(1, 3, null, HIGH));
  }

  @Test
  public void aDimNoisyRoomIsStill() {
    for (int i = 0; i < 300; i++) assertFalse("picture " + i, look(0.25, 14, null, HIGH));
  }

  @Test
  public void somebodyWalkingPastIsSeen() {
    settle(1, 3);
    assertTrue(walkPast(40, 150, 25, 1, 3, MEDIUM) >= 12);
  }

  @Test
  public void somebodyInADimRoomIsSeen() {
    settle(0.3, 8);
    assertTrue(walkPast(50, 160, 20, 0.3, 8, MEDIUM) >= 8);
  }

  @Test
  public void aLowerSensitivityTakesSomebodyNearer() {
    settle(1, 3);
    assertTrue("far off, high", walkPast(12, 40, 20, 1, 3, HIGH) >= 8);
    settle(1, 3);
    assertEquals("far off, low", 0, walkPast(12, 40, 20, 1, 3, LOW));
    settle(1, 3);
    assertTrue("close by, low", walkPast(110, 180, 20, 1, 3, LOW) >= 8);
  }

  @Test
  public void theWholePictureGettingLighterIsNot() {
    settle(0.4, 3);
    for (int i = 0; i < 8; i++) assertFalse("picture " + i, look(0.4 + i * 0.14, 3, null, HIGH));
    for (int i = 0; i < 8; i++) assertFalse("picture " + i, look(1.4, 3, null, HIGH));
  }

  @Test
  public void aWindowBurningOutAsThePictureGetsLighterIsNot() {
    Body window = new Body(40, 40, 80, 80, 190);
    for (int i = 0; i < 12; i++) look(1, 3, window, HIGH);
    for (int i = 0; i < 20; i++) {
      assertFalse("picture " + i, look(1 + Math.min(i, 6) * 0.1, 3, window, HIGH));
    }
  }

  @Test
  public void aFaintShadowIsNot() {
    settle(1, 3);
    for (int i = 0; i < 30; i++) {
      ByteBuffer cloud = shaded(1, W - i * 8, 0.94);
      assertFalse("picture " + i, motion.look(cloud, W, H, ROW, 1, HIGH));
    }
  }

  @Test
  public void aLampSwitchedOnInOneCornerIs() {
    settle(1, 3);
    boolean seen = false;
    for (int i = 0; i < 3; i++) seen |= motion.look(shaded(1, 200, 1.5), W, H, ROW, 1, LOW);
    assertTrue(seen);
  }

  @Test
  public void somebodyIsSeenRightAfterALightIsSwitchedOn() {
    settle(0.3, 3);
    for (int i = 0; i < 6; i++) look(1.2, 3, null, MEDIUM);
    assertTrue(walkPast(40, 150, 25, 1.2, 3, MEDIUM) >= 10);
  }

  @Test
  public void somethingPutDownIsForgottenInASecondOrTwo() {
    settle(1, 3);
    Body bag = new Body(100, 100, 60, 90, 15);
    for (int i = 0; i < 25; i++) look(1, 3, bag, HIGH);
    for (int i = 0; i < 30; i++) assertFalse("picture " + i, look(1, 3, bag, HIGH));
  }

  @Test
  public void oneOddPictureIsNotEnough() {
    settle(1, 3);
    assertFalse(look(1, 3, new Body(60, 40, 120, 160, 10), HIGH));
  }

  @Test
  public void inTheDarkThereIsNothingToSee() {
    for (int i = 0; i < 20; i++) {
      assertFalse(look(0.02, 2, new Body(i * 10, 60, 60, 120, 255), HIGH));
      assertTrue(motion.isDark());
    }
    look(1, 3, null, HIGH);
    assertFalse(motion.isDark());
  }

  @Test
  public void aPictureWithItsPixelsApartReadsTheSame() {
    ByteBuffer apart = ByteBuffer.allocateDirect(W * 2 * H);
    for (int i = 0; i < 12; i++) {
      // What lies between them is something else's.
      for (int at = 0; at < apart.capacity(); at++) {
        apart.put(at, (byte) (at % 2 == 0 ? 90 : i % 2 == 0 && at % (W * 2) < W ? 255 : 0));
      }
      assertFalse(motion.look(apart, W, H, W * 2, 2, HIGH));
    }
    boolean seen = false;
    for (int i = 0; i < 3; i++) {
      for (int y = 60; y < 200; y++) {
        for (int x = 0; x < W; x++) {
          boolean in = x > 60 + i * 40 && x < 140 + i * 40;
          apart.put(y * W * 2 + x * 2, (byte) (in ? 20 : 90));
        }
      }
      seen |= motion.look(apart, W, H, W * 2, 2, MEDIUM);
    }
    assertTrue(seen);
  }
}
