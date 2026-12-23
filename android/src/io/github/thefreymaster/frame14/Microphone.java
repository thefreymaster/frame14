package io.github.thefreymaster.frame14;

import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.AudioRecordingConfiguration;
import android.media.MediaRecorder;
import android.util.Log;

/**
 * The microphone, read on a thread of its own from {@link #start} until {@link #quit}: 16 kHz mono,
 * in pieces of 80 ms, no louder than heard: made louder, a faint voice is understood less well. No
 * sound is kept; once a minute the log says how loud it was.
 */
final class Microphone extends Thread {
  /** Called on the microphone's thread. */
  interface Ear {
    void opened(Microphone from);

    /** It can't be opened, or has stopped giving: `code` as the page is told it. */
    void failed(Microphone from, String code);

    void heard(Microphone from, byte[] sound);
  }

  private static final String TAG = "Frame14";
  private static final int RATE = 16_000;
  private static final int PIECE = 1_280;
  private static final int PIECES_A_MINUTE = 60 * RATE / PIECE;

  private final Ear ear;
  private volatile boolean quit;

  Microphone(Ear ear) {
    super("frame14-microphone");
    this.ear = ear;
    setDaemon(true);
  }

  /** It closes within a piece's time. */
  void quit() {
    quit = true;
  }

  @Override
  public void run() {
    AudioRecord record = null;
    try {
      record = open();
      record.startRecording();
      if (record.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) {
        throw new IllegalStateException("in use");
      }
      ear.opened(this);
      listen(record);
    } catch (SecurityException e) {
      Log.w(TAG, "the microphone isn't ours", e);
      if (!quit) ear.failed(this, "denied");
    } catch (RuntimeException e) {
      Log.w(TAG, "no microphone", e);
      if (!quit) ear.failed(this, "no-device");
    } finally {
      if (record != null) record.release();
    }
  }

  private static AudioRecord open() {
    AudioFormat format =
        new AudioFormat.Builder()
            .setSampleRate(RATE)
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
            .build();
    int least =
        AudioRecord.getMinBufferSize(
            RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
    return new AudioRecord.Builder()
        .setAudioSource(MediaRecorder.AudioSource.VOICE_RECOGNITION)
        .setAudioFormat(format)
        // A second of it, in bytes.
        .setBufferSizeInBytes(Math.max(least, 2 * RATE))
        // Another app recording all the time would get the sound in the dark, and this silence.
        .setPrivacySensitive(true)
        .build();
  }

  private void listen(AudioRecord record) {
    short[] piece = new short[PIECE];
    int have = 0;
    int pieces = 0;
    int loudest = 0;
    double squares = 0;
    while (!quit) {
      int got = record.read(piece, have, PIECE - have);
      if (got <= 0) throw new IllegalStateException("read " + got);
      have += got;
      if (have < PIECE) continue;
      have = 0;
      for (short sample : piece) {
        loudest = Math.max(loudest, Math.abs(sample));
        squares += (double) sample * sample;
      }
      if (!quit) ear.heard(this, Sound.bytes(piece));
      if (++pieces < PIECES_A_MINUTE) continue;
      AudioRecordingConfiguration as = record.getActiveRecordingConfiguration();
      Log.i(
          TAG,
          "microphone: loudest "
              + Sound.dbfs(loudest)
              + " dBFS, average "
              + Sound.dbfs(Math.sqrt(squares / ((double) pieces * PIECE)))
              + " dBFS"
              + (as != null && as.isClientSilenced() ? ", silenced by Android" : ""));
      pieces = 0;
      loudest = 0;
      squares = 0;
    }
  }
}
