package io.github.thefreymaster.frame14;

import android.webkit.JavascriptInterface;
import java.util.function.Consumer;

/**
 * What Frame14's page finds as `window.fully`: the calls it makes of Fully Kiosk Browser
 * (src/globals.d.ts), so it knows it is on the wall and asks for nothing new. The app's own link
 * carries the commands and the readings; the page's are only taken while that is down.
 *
 * <p>Three calls are the app's own, Fully Kiosk has none of them: by them the page knows that the
 * app listens for the wake word, and they are taken whether the link is up or not.
 *
 * <p>Called on a thread of the WebView's own.
 */
final class Bridge {
  private static final int LIGHT_SENSOR = 5;

  /** Set as the page changes: a sign-in page finds the same object, and gets nothing from it. */
  volatile boolean open;

  /** The service, while the page may ask something of it. */
  private KioskService asked() {
    KioskService service = KioskService.running;
    return open && service != null && service.linkState() != Link.State.UP ? service : null;
  }

  /** For the app's own calls, which need no more than to come from Frame14's page. */
  private void listening(Consumer<Listening> what) {
    KioskService service = KioskService.running;
    if (open && service != null) {
      service.getMainExecutor().execute(() -> what.accept(service.listening()));
    }
  }

  @JavascriptInterface
  public void listenForWakeWord(boolean on) {
    listening(it -> it.page(on));
  }

  @JavascriptInterface
  public void voiceOver() {
    listening(Listening::voiceOver);
  }

  @JavascriptInterface
  public void cancelVoice() {
    listening(Listening::cancelVoice);
  }

  @JavascriptInterface
  public void turnScreenOn() {
    KioskService service = asked();
    if (service != null) service.getMainExecutor().execute(service::wake);
  }

  @JavascriptInterface
  public void turnScreenOff() {
    KioskService service = asked();
    if (service != null) service.getMainExecutor().execute(service::sleep);
  }

  @JavascriptInterface
  public void setScreenBrightness(int level) {
    KioskService service = asked();
    if (service == null) return;
    int within = Math.max(0, Math.min(255, level));
    service.getMainExecutor().execute(() -> service.brightness(within));
  }

  /** NaN for not known, which the page doesn't report. */
  @JavascriptInterface
  public float getScreenBrightness() {
    KioskService service = KioskService.running;
    return open && service != null ? service.brightnessNow() : Float.NaN;
  }

  /** The room's light, or -1 for nothing to report. */
  @JavascriptInterface
  public float getSensorValue(int type) {
    KioskService service = asked();
    return service != null && type == LIGHT_SENSOR ? service.lux() : -1;
  }
}
