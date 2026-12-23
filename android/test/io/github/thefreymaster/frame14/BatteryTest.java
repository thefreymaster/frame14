package io.github.thefreymaster.frame14;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class BatteryTest {
  @Test
  public void itIsToldAsItChangesEveryFiveMinutesAndOverANewLink() {
    Battery battery = new Battery();
    assertTrue(battery.due("78", 1_000));
    assertFalse(battery.due("78", 31_000));
    assertTrue(battery.due("77", 61_000));
    assertFalse(battery.due("77", 61_000 + Battery.EVERY_MS - 1));
    assertTrue(battery.due("77", 61_000 + Battery.EVERY_MS));
    battery.forget();
    assertTrue(battery.due("77", 61_000 + Battery.EVERY_MS + 1));
  }
}
