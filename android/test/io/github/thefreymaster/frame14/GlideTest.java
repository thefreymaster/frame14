package io.github.thefreymaster.frame14;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class GlideTest {
  @Test
  public void itGoesFromBlackToTheTargetInASecondEvenToTheEye() {
    Glide glide = new Glide(5_000, 0.8f);
    assertEquals(0, glide.value(5_000), 0);
    assertEquals(0, glide.share(5_000), 0);
    float last = 0;
    for (long at = 5_000; at < 6_000; at += 33) {
      assertTrue(glide.value(at) >= last);
      last = glide.value(at);
      assertFalse(glide.done(at));
    }
    // Half the time is three quarters of the way the eye sees, which is far less than of the light.
    assertEquals(0.8 * Math.pow(0.75, 2.2), glide.value(5_500), 0.001);
    assertEquals(0.75, glide.share(5_500), 0.001);
    assertEquals(0.8f, glide.value(6_000), 0.0001);
    assertEquals(1, glide.share(6_000), 0);
    assertTrue(glide.done(6_000));
    assertEquals(0.8f, glide.value(9_000), 0.0001);
  }

  @Test
  public void aNewTargetOnTheWayIsNoJump() {
    Glide glide = new Glide(0, 0.8f);
    float before = glide.value(400);
    glide.aim(0.2f, 400);
    assertEquals(before, glide.value(400), 0.0001);
    assertTrue(Math.abs(glide.value(410) - before) < 0.05);
    assertEquals(0.2f, glide.value(1_000), 0.0001);
    // The cover keeps its own way.
    assertEquals(1, glide.share(1_000), 0);
  }

  @Test
  public void oneGivenAtTheVeryEndIsStillComeTo() {
    Glide glide = new Glide(0, 0.8f);
    glide.aim(0.2f, 990);
    assertEquals(0.8f, glide.value(990), 0.001);
    assertFalse(glide.done(1_000));
    assertTrue(glide.value(1_000) > 0.5f);
    assertTrue(glide.done(1_190));
    assertEquals(0.2f, glide.value(1_190), 0.0001);
    // The same target said again changes nothing.
    Glide same = new Glide(0, 0.8f);
    same.aim(0.8f, 990);
    assertTrue(same.done(1_000));
  }
}
