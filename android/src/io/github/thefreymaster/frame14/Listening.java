package io.github.thefreymaster.frame14;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The Android side of {@link Voice}, run by the service: the microphone, the link and the page. All
 * on the main thread, but for the sound, which goes from the microphone's thread to the link.
 */
final class Listening implements Voice.Room, Microphone.Ear {
  private static final String TAG = "Frame14";
  private static final long TICK_MS = 1_000;

  private final KioskService service;
  private final Prefs prefs;
  private final PowerManager power;
  private final Handler main = new Handler(Looper.getMainLooper());
  /** What goes to the add-on, in order; apart from the service's, which can wait long on a request. */
  private final ExecutorService talk = Executors.newSingleThreadExecutor();
  private final Voice voice = new Voice(this);
  private volatile Microphone microphone;
  private volatile boolean out;
  private boolean ticking;
  private boolean over;

  Listening(KioskService service, Prefs prefs) {
    this.service = service;
    this.prefs = prefs;
    power = service.getSystemService(PowerManager.class);
    voice.want(prefs.listen());
    look();
  }

  /** Reads what Android allows and what the screen shows, as either may have changed. */
  void look() {
    if (over) return;
    boolean allowed =
        service.checkSelfPermission(Manifest.permission.RECORD_AUDIO)
            == PackageManager.PERMISSION_GRANTED;
    voice.hear(allowed, !power.isInteractive() || MainActivity.showsPage());
    keepTime();
  }

  void link(boolean up) {
    if (over) return;
    voice.link(up);
    keepTime();
  }

  /** What the add-on says of the voice. */
  void heard(String event, Object value) {
    if (over || !(value instanceof JSONObject)) return;
    JSONObject said = (JSONObject) value;
    if (event.equals("assist:wake")) voice.wake(said);
    else if (event.equals("assist:event")) voice.event(said);
    else if (event.equals("assist:error")) voice.error(said);
    keepTime();
  }

  // ---- The page's calls

  void page(boolean on) {
    if (over) return;
    prefs.setListen(on);
    // First, so that the page's first word of how it goes is how it is.
    look();
    voice.page(on);
    keepTime();
  }

  void pageGone() {
    if (!over) voice.gone();
  }

  void voiceOver() {
    if (over) return;
    voice.voiceOver();
    keepTime();
  }

  void cancelVoice() {
    if (over) return;
    voice.cancel();
    keepTime();
  }

  /** The service is ending. */
  void quit() {
    over = true;
    main.removeCallbacksAndMessages(null);
    microphone(false);
    talk.shutdownNow();
  }

  private void keepTime() {
    if (ticking || !voice.busy()) return;
    ticking = true;
    main.postDelayed(
        () -> {
          ticking = false;
          look();
          voice.tick();
        },
        TICK_MS);
  }

  // ---- What Voice asks for

  @Override
  public void listen(int ask, boolean reset) {
    Link link = service.link();
    if (link == null) return;
    talk.execute(
        () -> {
          try {
            link.ask(
                "assist:listen",
                new JSONObject().put("reset", reset),
                answer -> main.post(() -> answered(ask, answer)));
          } catch (JSONException e) {
            Log.w(TAG, "not asked to listen", e);
          }
        });
  }

  private void answered(int ask, Object value) {
    if (over) return;
    JSONObject answer = value instanceof JSONObject ? (JSONObject) value : new JSONObject();
    voice.answered(
        ask,
        answer.optBoolean("ok"),
        answer.optString("code", "unknown"),
        answer.optString("message", null));
    keepTime();
  }

  @Override
  public void say(String event) {
    Link link = service.link();
    if (link != null) talk.execute(() -> link.say(event, JSONObject.NULL));
  }

  @Override
  public void microphone(boolean open) {
    if (microphone != null) microphone.quit();
    microphone = null;
    if (!open) return;
    microphone = new Microphone(this);
    microphone.start();
  }

  @Override
  public void sound(boolean on) {
    out = on;
  }

  @Override
  public void page(JSONObject message) {
    if (MainActivity.current != null) MainActivity.current.tellPage(message.toString());
  }

  // Both wait their turn: the service may look at the screen, and so come back here.
  @Override
  public void heard() {
    main.post(service::wakeWord);
  }

  @Override
  public void over() {
    main.post(service::talked);
  }

  @Override
  public long uptime() {
    return SystemClock.elapsedRealtime();
  }

  // ---- The microphone, on its thread

  @Override
  public void opened(Microphone from) {
    tell(from, null);
  }

  @Override
  public void failed(Microphone from, String code) {
    tell(from, code);
  }

  private void tell(Microphone from, String failure) {
    main.post(
        () -> {
          // One closed since has nothing to say.
          if (over || from != microphone) return;
          voice.microphone(failure);
          keepTime();
        });
  }

  @Override
  public void heard(Microphone from, byte[] sound) {
    Link link = service.link();
    if (out && from == microphone && link != null) link.say("assist:audio", sound);
  }
}
