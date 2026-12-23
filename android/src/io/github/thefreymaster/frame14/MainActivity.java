package io.github.thefreymaster.frame14;

import android.Manifest;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.admin.DevicePolicyManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.http.SslError;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import android.view.Choreographer;
import android.view.Display;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import java.util.Arrays;

/** Frame14, the whole screen of it. Five taps in its top left corner open the app's settings. */
public final class MainActivity extends Activity {
  private static final String WAKE = "wake";
  private static final int ASK_MICROPHONE = 1;
  /** The corner the taps go in, and how close together they come. */
  private static final int CORNER_DP = 96;
  private static final long KNOCK_MS = 700;
  private static final int KNOCKS = 5;
  private static final long FIRST_RETRY_MS = 5_000;
  private static final long LAST_RETRY_MS = 60_000;
  /** How long this screen may light the tablet's, once it is asked to. */
  private static final long LIGHTS_MS = 5_000;
  /** However the fade's frames go, the black is off this long after the screen was seen lit. */
  private static final long FADE_END_MS = 3_000;
  /** A lit screen still black this long after is looked at again. */
  private static final long STUCK_MS = 4_000;
  /** Each new brightness is a layout pass. */
  private static final long DIM_EVERY_MS = 33;
  /** A page open longer than this is loaded again once the screen is dark. */
  private static final long OLD_MS = 20 * 60 * 60_000L;

  /**
   * Makes a device that has never opened Frame14 a frame rather than a remote, once: the two
   * settings its own Settings page would (src/lib/deviceMode.ts). It says whether it is Frame14.
   */
  private static final String BE_A_FRAME =
      "(function () {"
          + " if (!window.__build) return false;"
          + " if (localStorage.getItem('device-mode') !== 'frame'"
          + "   || localStorage.getItem('advanced-settings') !== 'on') {"
          + "  localStorage.setItem('advanced-settings', 'on');"
          + "  localStorage.setItem('device-mode', 'frame');"
          + "  location.reload();"
          + " }"
          + " return true;"
          + "})()";

  /** The one there is, for the service; null when there is none. */
  static MainActivity current;

  private final Handler main = new Handler(Looper.getMainLooper());
  private final Bridge bridge = new Bridge();
  private Prefs prefs;
  private FrameLayout root;
  private WebView web;
  private View trouble;
  private String page;
  private boolean failed;
  private long loadedAt;
  private long retryMs = FIRST_RETRY_MS;
  private PermissionRequest asking;
  private boolean asked;
  private int knocks;
  private long knockedAt;
  private boolean started;
  /** Black over everything while the screen is dark, so that it fades in from there. */
  private View cover;
  /** Frame14's brightness, 0 to 255, or less for the tablet's own. */
  private int level = -1;
  /** When the screen was first seen lit under the cover, or 0. */
  private long liftedAt;
  private boolean displayOn;
  private Glide glide;
  private long dimmedAt;

  /** Brings Frame14 to the front, and the screen on with it. */
  static void show(Context context) {
    if (current != null) current.light();
    Intent open = new Intent(context, MainActivity.class).putExtra(WAKE, true);
    context.startActivity(open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
  }

  /** Whether one of Frame14's page screens is showing. */
  static boolean showsPage() {
    return current != null && current.started;
  }

  /**
   * Lets this screen light the tablet's as it is shown, and only for a moment: Android showing it
   * again by itself in the night (its WebView updated, say) lights nothing.
   */
  private void light() {
    setTurnScreenOn(true);
    main.postDelayed(() -> setTurnScreenOn(false), LIGHTS_MS);
  }

  @Override
  protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    current = this;
    prefs = new Prefs(this);
    if (saved == null && getIntent().getBooleanExtra(WAKE, false)) light();
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    getWindow().setDecorFitsSystemWindows(false);

    setContentView(R.layout.main);
    root = findViewById(R.id.root);
    trouble = findViewById(R.id.trouble);
    cover = findViewById(R.id.cover);
    findViewById(R.id.trouble_setup).setOnClickListener(v -> setUp());
    findViewById(R.id.trouble_retry).setOnClickListener(v -> load());
    root.setOnApplyWindowInsetsListener(
        (view, insets) -> {
          // Bars that are hidden take nothing; sharing the screen with another app they may stay.
          Insets in =
              insets.getInsets(
                  WindowInsets.Type.systemBars()
                      | WindowInsets.Type.displayCutout()
                      | WindowInsets.Type.ime());
          view.setPadding(in.left, in.top, in.right, in.bottom);
          return WindowInsets.CONSUMED;
        });
    makeWeb();
    if (prefs.page() != null) return;
    say(R.string.no_address, null);
    setUp();
  }

  @Override
  protected void onStart() {
    super.onStart();
    asked = false;
    started = true;
    KioskService.shows(true);
    screensChanged();
    lift();
  }

  @Override
  protected void onResume() {
    super.onResume();
    KioskService.start(this);
    KioskService service = KioskService.running;
    if (service != null) brighten(service.level());
    lift();
    main.removeCallbacks(stuck);
    main.postDelayed(stuck, STUCK_MS);
    if (prefs.page() != null && !prefs.page().equals(page)) load();
  }

  @Override
  protected void onStop() {
    main.removeCallbacks(stuck);
    KioskService.shows(false);
    started = false;
    screensChanged();
    // Black for the light that follows the dark; left for another app, it has no business here.
    if (getSystemService(PowerManager.class).isInteractive()) uncover();
    else darken();
    super.onStop();
  }

  private static void screensChanged() {
    KioskService service = KioskService.running;
    if (service != null) service.listening().look();
  }

  @Override
  protected void onDestroy() {
    stopFade();
    main.removeCallbacksAndMessages(null);
    web.destroy();
    if (current == this) {
      current = null;
      pageGone();
    }
    super.onDestroy();
  }

  @Override
  public void onWindowFocusChanged(boolean focused) {
    super.onWindowFocusChanged(focused);
    if (!focused) return;
    WindowInsetsController bars = getWindow().getInsetsController();
    bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    bars.hide(WindowInsets.Type.systemBars());
    if (!asked) hold();
    asked = true;
  }

  @Override
  public void onBackPressed() {
    if (web.canGoBack()) web.goBack();
  }

  /** `level` is 0 to 255, or less than 0 for the tablet's own. */
  void brighten(int level) {
    this.level = level;
    if (cover.getVisibility() != View.VISIBLE) dim(wanted());
    // Under the cover the screen stays at its dimmest until the fade takes it there.
    else if (glide != null) {
      if (level >= 0) glide.aim(level / 255f, SystemClock.uptimeMillis());
      else dim(wanted());
    }
  }

  private float wanted() {
    return level < 0 ? WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE : level / 255f;
  }

  private void dim(float to) {
    WindowManager.LayoutParams look = getWindow().getAttributes();
    if (look.screenBrightness == to) return;
    look.screenBrightness = to;
    getWindow().setAttributes(look);
    dimmedAt = SystemClock.uptimeMillis();
  }

  // ---- The fade from black
  //
  // Android switches the backlight straight to full as this tablet's screen comes on. So the screen
  // goes dark with black over the page at the dimmest there is, and comes from there. Black that
  // stayed on a lit screen would look like a dead tablet: every way out of it is taken.

  /** The screen is dark. */
  void darken() {
    stopFade();
    cover.setAlpha(1);
    cover.setVisibility(View.VISIBLE);
    dim(0);
  }

  /** The screen is lit and this is on it. Asked any number of times, the fade begins once. */
  void lift() {
    if (cover.getVisibility() != View.VISIBLE || liftedAt != 0 || !started) return;
    if (!getSystemService(PowerManager.class).isInteractive()) return;
    liftedAt = SystemClock.uptimeMillis();
    // Not the animator's: a tablet saving its battery skips those, and this has to end.
    main.postDelayed(uncover, FADE_END_MS);
    Choreographer.getInstance().postFrameCallback(frame);
  }

  private final Runnable uncover = this::uncover;

  /** A screen that is lit by now, whatever it did or didn't say on the way. */
  private final Runnable stuck =
      () -> {
        if (getSystemService(PowerManager.class).isInteractive()) uncover();
      };

  private final Choreographer.FrameCallback frame =
      new Choreographer.FrameCallback() {
        @Override
        public void doFrame(long nanos) {
          fade();
        }
      };

  private void fade() {
    long now = SystemClock.uptimeMillis();
    if (glide == null) {
      // The panel lights a while after the screen is said to be on: black until it has drawn.
      Display display = cover.getDisplay();
      if (displayOn) {
        glide = new Glide(now, level < 0 ? 0 : level / 255f);
        if (level < 0) dim(wanted());
      } else displayOn = display != null && display.getState() == Display.STATE_ON;
    } else {
      cover.setAlpha(1 - glide.share(now));
      if (level >= 0 && now - dimmedAt >= DIM_EVERY_MS) dim(glide.value(now));
      if (glide.done(now)) {
        uncover();
        return;
      }
    }
    Choreographer.getInstance().postFrameCallback(frame);
  }

  private void stopFade() {
    liftedAt = 0;
    displayOn = false;
    glide = null;
    main.removeCallbacks(uncover);
    Choreographer.getInstance().removeFrameCallback(frame);
  }

  private void uncover() {
    if (cover.getVisibility() != View.VISIBLE) return;
    stopFade();
    cover.setVisibility(View.GONE);
    dim(wanted());
  }

  /** The service's now and then: a lit screen is not to stay black, whatever was missed. */
  void checkCover() {
    if (cover.getVisibility() != View.VISIBLE || !started) return;
    if (liftedAt == 0) lift();
    else if (SystemClock.uptimeMillis() - liftedAt > STUCK_MS) uncover();
  }

  // ---- What the page is told

  /** `message` is JSON; the page hears it as a `frame14-app` event (src/globals.d.ts). */
  void tellPage(String message) {
    if (!bridge.open) return;
    web.evaluateJavascript(
        "window.dispatchEvent(new CustomEvent('frame14-app',{detail:" + message + "}))", null);
  }

  private static void pageGone() {
    KioskService service = KioskService.running;
    if (service != null) service.listening().pageGone();
  }

  /**
   * Holds the tablet to this app, or lets it go, as the settings say. Unless the app is the
   * tablet's owner Android asks first, and telling it no is good until the next time this shows.
   */
  private void hold() {
    ActivityManager activities = getSystemService(ActivityManager.class);
    boolean held = activities.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE;
    if (held == prefs.locked()) return;
    DevicePolicyManager policy = getSystemService(DevicePolicyManager.class);
    try {
      if (policy.isDeviceOwnerApp(getPackageName())) {
        policy.setLockTaskPackages(AdminReceiver.of(this), new String[] {getPackageName()});
      }
      if (held) stopLockTask();
      else startLockTask();
    } catch (RuntimeException e) {
      Log.w("Frame14", held ? "still locked" : "not locked", e);
    }
  }

  private void setUp() {
    startActivity(new Intent(this, SetupActivity.class));
  }

  /** Five taps in the corner. The page gets them too, and has nothing there that minds. */
  @Override
  public boolean dispatchTouchEvent(MotionEvent event) {
    if (event.getActionMasked() == MotionEvent.ACTION_DOWN) {
      uncover();
      KioskService service = KioskService.running;
      if (service != null) service.touched();
      float corner = CORNER_DP * getResources().getDisplayMetrics().density;
      boolean in = event.getX() < corner && event.getY() < corner;
      knocks = !in ? 0 : event.getEventTime() - knockedAt < KNOCK_MS ? knocks + 1 : 1;
      knockedAt = event.getEventTime();
      if (knocks == KNOCKS) {
        knocks = 0;
        setUp();
      }
    }
    return super.dispatchTouchEvent(event);
  }

  // ---- The page

  private void makeWeb() {
    web = new WebView(this);
    web.setBackgroundColor(getColor(R.color.behind));
    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setMediaPlaybackRequiresUserGesture(false);
    settings.setTextZoom(100);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(false);
    settings.setUserAgentString(settings.getUserAgentString() + " " + KioskService.name(this));
    // Over adb alone: chrome://inspect on a computer the tablet trusts.
    WebView.setWebContentsDebuggingEnabled(true);
    web.addJavascriptInterface(bridge, "fully");
    web.setWebViewClient(new Page());
    web.setWebChromeClient(new Chrome());
    root.addView(web, 0, new FrameLayout.LayoutParams(-1, -1));
  }

  private void load() {
    main.removeCallbacks(retry);
    page = prefs.page();
    failed = false;
    if (page != null) web.loadUrl(page + "/");
  }

  private final Runnable retry = this::load;

  /** Something changed for the better: the network is back, or Frame14 answers again. */
  void tryAgain() {
    if (failed) load();
  }

  /** Loads the page again when it has been open for most of a day. For when nobody is looking. */
  void freshen() {
    if (bridge.open && SystemClock.elapsedRealtime() - loadedAt > OLD_MS) web.reload();
  }

  private void fail(CharSequence why) {
    failed = true;
    say(R.string.no_answer, page + "\n" + why);
    main.removeCallbacks(retry);
    main.postDelayed(retry, retryMs);
    retryMs = Math.min(LAST_RETRY_MS, retryMs * 2);
  }

  private void say(int what, CharSequence more) {
    ((TextView) findViewById(R.id.trouble_what)).setText(what);
    TextView detail = findViewById(R.id.trouble_detail);
    detail.setText(more);
    detail.setVisibility(more == null ? View.GONE : View.VISIBLE);
    findViewById(R.id.trouble_retry).setVisibility(more == null ? View.GONE : View.VISIBLE);
    trouble.setVisibility(View.VISIBLE);
  }

  private final class Page extends WebViewClient {
    @Override
    public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
      bridge.open = Address.isAt(url, page);
      pageGone();
    }

    @Override
    public void onPageFinished(WebView view, String url) {
      if (failed) return;
      trouble.setVisibility(View.GONE);
      retryMs = FIRST_RETRY_MS;
      loadedAt = SystemClock.elapsedRealtime();
      if (!bridge.open || prefs.framed(page)) return;
      String framed = page;
      view.evaluateJavascript(
          BE_A_FRAME,
          is -> {
            if ("true".equals(is)) prefs.setFramed(framed);
          });
    }

    @Override
    public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
      if (request.isForMainFrame()) fail(error.getDescription());
    }

    @Override
    public void onReceivedHttpError(
        WebView view, WebResourceRequest request, WebResourceResponse response) {
      if (request.isForMainFrame() && response.getStatusCode() >= 500) {
        fail(getString(R.string.status, response.getStatusCode()));
      }
    }

    @Override
    public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
      handler.cancel();
      if (Address.isAt(error.getUrl(), page) && !bridge.open) fail(getString(R.string.bad_tls));
    }

    /** From Frame14 the way leads nowhere else, but where a sign-in sends it. */
    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
      String url = request.getUrl().toString();
      if (Address.origin(url) == null) return true;
      return bridge.open && !request.isRedirect() && !Address.isAt(url, page);
    }

    /** The page's process is gone (Android ran short of memory, say): a new page, in place. */
    @Override
    public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
      root.removeView(view);
      view.destroy();
      pageGone();
      makeWeb();
      load();
      return true;
    }
  }

  private final class Chrome extends WebChromeClient {
    /** The microphone, for Jetson, and nothing else; Frame14's own page, and nobody else's. */
    @Override
    public void onPermissionRequest(PermissionRequest request) {
      boolean microphone =
          Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE);
      if (!microphone || !Address.isAt(request.getOrigin().toString(), page)) {
        request.deny();
      } else if (mayListen()) {
        listen(request);
      } else {
        asking = request;
        requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, ASK_MICROPHONE);
      }
    }

    @Override
    public void onPermissionRequestCanceled(PermissionRequest request) {
      if (asking == request) asking = null;
    }
  }

  @Override
  public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
    PermissionRequest request = asking;
    asking = null;
    if (request == null) return;
    if (mayListen()) listen(request);
    else request.deny();
  }

  private boolean mayListen() {
    return checkSelfPermission(Manifest.permission.RECORD_AUDIO)
        == PackageManager.PERMISSION_GRANTED;
  }

  private static void listen(PermissionRequest request) {
    request.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE});
  }
}
