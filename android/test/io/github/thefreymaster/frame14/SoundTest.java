package io.github.thefreymaster.frame14;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class SoundTest {
  @Test
  public void theSamplesGoLittleEndian() {
    short[] samples = {0, 1, -1, 258, 20_000, -20_000};
    assertArrayEquals(
        new byte[] {0, 0, 1, 0, -1, -1, 2, 1, 0x20, 0x4e, (byte) 0xe0, (byte) 0xb1},
        Sound.bytes(samples));
  }

  @Test
  public void levelsAreDecibelsBelowTheLoudest() {
    assertEquals(0, Sound.dbfs(32_768));
    assertEquals(-20, Sound.dbfs(3_276.8));
    assertEquals(-96, Sound.dbfs(0));
  }
}
