package io.github.thefreymaster.frame14;

/** The microphone's samples, as far as they are worked on: nothing here is Android's. */
final class Sound {
  /** The samples as the add-on takes them: 16 bits, little-endian. */
  static byte[] bytes(short[] samples) {
    byte[] bytes = new byte[samples.length * 2];
    for (int i = 0; i < samples.length; i++) {
      bytes[2 * i] = (byte) samples[i];
      bytes[2 * i + 1] = (byte) (samples[i] >> 8);
    }
    return bytes;
  }

  /** A level in decibels below the loudest a sample can be; silence is -96. */
  static long dbfs(double level) {
    return Math.round(Math.max(-96, 20 * Math.log10(level / 32768)));
  }
}
