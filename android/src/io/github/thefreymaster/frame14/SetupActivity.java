package io.github.thefreymaster.frame14;

import android.Manifest;
import android.app.Activity;
import android.app.ActivityManager;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;
import java.io.IOException;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The app's settings: where Frame14 is, and what Android has to allow. The page is
 * assets/setup.html, which asks all of it of {@link Kiosk}.
 */
public final class SetupActivity extends Activity {
  private static final long BLINK_MS = 5_000;

  private Prefs prefs;
  private DevicePolicyManager policy;
  private WebView web;

  @Override
  protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    prefs = new Prefs(this);
    policy = getSystemService(DevicePolicyManager.class);
    web = new WebView(this);
    web.setBackgroundColor(getColor(R.color.behind));
    web.getSettings().setJavaScriptEnabled(true);
    web.addJavascriptInterface(new Kiosk(), "kiosk");
    web.loadUrl("file:///android_asset/setup.html");
    setContentView(web);
  }

  @Override
  protected void onStart() {
    super.onStart();
    KioskService.shows(true);
    KioskService.preview(true);
  }

  @Override
  protected void onResume() {
    super.onResume();
    KioskService.start(this);
  }

  @Override
  protected void onStop() {
    KioskService.preview(false);
    KioskService.shows(false);
    super.onStop();
  }

  @Override
  protected void onDestroy() {
    web.destroy();
    super.onDestroy();
  }

  @Override
  public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
    // The service takes the camera up in onStartCommand, once it may.
    KioskService.start(this);
  }

  private boolean may(String permission) {
    return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
  }

  private void ask(String what) {
    switch (what) {
      case "home":
        open(new Intent(Settings.ACTION_HOME_SETTINGS));
        break;
      case "admin":
        open(
            new Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
                .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, AdminReceiver.of(this))
                .putExtra(
                    DevicePolicyManager.EXTRA_ADD_EXPLANATION, getString(R.string.admin_why)));
        break;
      case "front":
        open(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, itself()));
        break;
      case "battery":
        open(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, itself()));
        break;
      case "camera":
        requestPermissions(new String[] {Manifest.permission.CAMERA}, 0);
        break;
      case "microphone":
        requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, 0);
        break;
      case "app":
        open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, itself()));
        break;
      case "settings":
        open(new Intent(Settings.ACTION_SETTINGS));
        break;
      case "launcher":
        openLauncher();
        break;
      default:
    }
  }

  private Uri itself() {
    return Uri.fromParts("package", getPackageName(), null);
  }

  private void open(Intent intent) {
    // Locked to this app, the tablet opens nothing else; Frame14 locks it again when it is back.
    ActivityManager activities = getSystemService(ActivityManager.class);
    try {
      if (activities.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE) stopLockTask();
      startActivity(intent);
    } catch (RuntimeException e) {
      Log.w("Frame14", "not opened: " + intent, e);
      Toast.makeText(this, R.string.no_such_screen, Toast.LENGTH_LONG).show();
    }
  }

  /** The home app the tablet came with, for its other apps. The Home button still comes back. */
  private void openLauncher() {
    Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
    ResolveInfo best = null;
    for (ResolveInfo found : getPackageManager().queryIntentActivities(home, 0)) {
      boolean own = found.activityInfo.packageName.equals(getPackageName());
      // Android's own settings hold one too, a stand-in for before the tablet is unlocked.
      if (own || found.priority < 0) continue;
      if (best == null || found.priority > best.priority) best = found;
    }
    if (best == null) {
      Toast.makeText(this, R.string.no_launcher, Toast.LENGTH_LONG).show();
      return;
    }
    home.setComponent(new ComponentName(best.activityInfo.packageName, best.activityInfo.name));
    open(home.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
  }

  /** What setup.html finds as `kiosk`. Called on a thread of the WebView's own. */
  private final class Kiosk {
    /** Everything the page shows, asked for a few times a second. */
    @JavascriptInterface
    public String state() throws JSONException {
      KioskService service = KioskService.running;
      PowerManager power = getSystemService(PowerManager.class);
      JSONObject state =
          new JSONObject()
              .put("version", getString(R.string.version))
              .put("address", prefs.address())
              .put("secure", prefs.secure())
              .put("home", KioskService.isHome(SetupActivity.this))
              .put("admin", policy.isAdminActive(AdminReceiver.of(SetupActivity.this)))
              .put("front", Settings.canDrawOverlays(SetupActivity.this))
              .put("owner", policy.isDeviceOwnerApp(getPackageName()))
              .put("battery", power.isIgnoringBatteryOptimizations(getPackageName()))
              .put("camera", may(Manifest.permission.CAMERA))
              .put("microphone", may(Manifest.permission.RECORD_AUDIO))
              .put("wakeOnMotion", prefs.wakeOnMotion())
              .put("sensitivity", prefs.sensitivity())
              .put("bar", Motion.BARS[prefs.sensitivity()])
              .put("locked", prefs.locked());
      if (service == null) return state.toString();
      return state
          .put("link", service.linkState().name().toLowerCase(Locale.ROOT))
          .put("lux", service.lux())
          .put("brightness", service.level())
          .put("seeing", service.camera().status())
          .put("moved", service.camera().share())
          .toString();
    }

    /** The addresses as they were understood and kept, or which of them is none. */
    @JavascriptInterface
    public String save(String typed, String typedSecure) throws JSONException {
      String address = Address.tidy(typed);
      if (address == null) return new JSONObject().put("wrong", "address").toString();
      String secure = null;
      if (!typedSecure.trim().isEmpty()) {
        secure = Address.tidy(typedSecure);
        if (secure == null || !secure.startsWith("https:")) {
          return new JSONObject().put("wrong", "secure").toString();
        }
        if (secure.equals(address)) secure = null;
      }
      prefs.setAddresses(address, secure);
      runOnUiThread(
          () -> {
            if (KioskService.running != null) KioskService.running.connect();
          });
      return new JSONObject().put("address", address).put("secure", secure).toString();
    }

    /** Asks an address whether Frame14 is there; the page hears of it in `checked`. */
    @JavascriptInterface
    public void check(String which, String address) {
      new Thread(
              () -> {
                String answer = ask(which, address);
                runOnUiThread(
                    () -> {
                      if (!isDestroyed()) web.evaluateJavascript("checked(" + answer + ")", null);
                    });
              })
          .start();
    }

    private String ask(String which, String address) {
      try {
        JSONObject answer = new JSONObject().put("which", which).put("address", address);
        try {
          String agent = KioskService.agent(SetupActivity.this);
          Http http = Http.get(address + "/api", agent, KioskService.cookies(address));
          return answer.put("status", http.status).put("body", http.body).toString();
        } catch (IOException e) {
          return answer.put("error", String.valueOf(e.getMessage())).toString();
        }
      } catch (JSONException e) {
        throw new IllegalStateException(e);
      }
    }

    @JavascriptInterface
    public void ask(String what) {
      runOnUiThread(() -> SetupActivity.this.ask(what));
    }

    @JavascriptInterface
    public void setWakeOnMotion(boolean on) {
      onService(service -> service.setWakeOnMotion(on));
    }

    @JavascriptInterface
    public void setSensitivity(int sensitivity) {
      onService(service -> service.setSensitivity(sensitivity));
    }

    /** Taken up as Frame14 shows again. */
    @JavascriptInterface
    public void setLocked(boolean on) {
      prefs.setLocked(on);
    }

    @JavascriptInterface
    public void blink() {
      onService(service -> service.blink(BLINK_MS));
    }

    /** No longer the tablet's owner: only then can the app be removed. */
    @JavascriptInterface
    public void giveUpOwner() {
      runOnUiThread(() -> policy.clearDeviceOwnerApp(getPackageName()));
    }

    @JavascriptInterface
    public void done() {
      runOnUiThread(SetupActivity.this::finish);
    }
  }

  private interface Order {
    void to(KioskService service);
  }

  private void onService(Order order) {
    runOnUiThread(
        () -> {
          if (KioskService.running != null) order.to(KioskService.running);
        });
  }
}
