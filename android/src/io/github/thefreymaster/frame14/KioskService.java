package io.github.thefreymaster.frame14;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.admin.DevicePolicyManager;
import android.app.role.RoleManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.hardware.display.DisplayManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import android.webkit.CookieManager;
import java.io.IOException;
import java.net.URLEncoder;
import java.time.LocalTime;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * What goes on whatever is on the screen, and with the screen off: the link to Frame14, the screen
 * and its brightness, the light sensor, the camera, the battery and, in {@link Listening}, the wake
 * word. Everything here is on the main thread but what is posted to {@link #talk}, which is what
 * goes out over the network.
 */
public final class KioskService extends Service
    implements Link.Listener, ScreenKeeper.Tablet, FrontCamera.Watcher, SensorEventListener {
  private static final String TAG = "Frame14";
  private static final String CHANNEL = "kiosk";
  private static final int NOTICE = 1;
  private static final long TICK_MS = 30_000;
  /** How often Frame14 is told the room's light, when it has changed. */
  private static final long LIGHT_EVERY_MS = 10_000;
  /** Ticks between two fresh starts of the light sensor: some stop reporting after a while. */
  private static final int LIGHT_AFRESH = 10;
  /** A screen still dark this long after it was asked on is asked another way. */
  private static final long WAKE_WAIT_MS = 1_500;

  /** The one that is running, for the app's own screens; null when none is. */
  static volatile KioskService running;

  /** How many of the app's screens are showing. */
  private static int showing;
  /** The settings are, with what the camera sees. */
  private static boolean previewing;

  private final Handler main = new Handler(Looper.getMainLooper());
  private final ExecutorService talk = Executors.newSingleThreadExecutor();
  private Prefs prefs;
  private PowerManager power;
  private DisplayManager displays;
  private DevicePolicyManager policy;
  private SensorManager sensors;
  private Sensor lightSensor;
  private PowerManager.WakeLock awake;
  private PowerManager.WakeLock light;
  private ScreenKeeper keeper;
  private FrontCamera camera;
  private boolean watching;
  /** The screen as last seen. */
  private boolean lit;
  private volatile Link link;
  private Listening listening;
  private final Battery battery = new Battery();
  private volatile Link.State linkState = Link.State.DOWN;
  private volatile int lux = -1;
  private volatile int level = -1;
  private int toldLux = -1;
  private boolean charging;
  private boolean lightIsNew;
  private int ticks;

  // ---- For the app's screens

  /** Started again each time one shows: only then does Android let it have the camera. */
  static void start(Context context) {
    try {
      context.startForegroundService(new Intent(context, KioskService.class));
    } catch (IllegalStateException e) {
      Log.w(TAG, "not started", e);
    }
  }

  static void shows(boolean one) {
    showing += one ? 1 : -1;
  }

  static boolean isHome(Context context) {
    return context.getSystemService(RoleManager.class).isRoleHeld(RoleManager.ROLE_HOME);
  }

  /** The app by name and version, as Frame14 reads it off a request. */
  static String name(Context context) {
    return "Frame14App/" + context.getString(R.string.version);
  }

  static String agent(Context context) {
    return name(context) + " (Android " + Build.VERSION.RELEASE + "; tablet)";
  }

  /** The camera on for as long as the settings show what it sees. */
  static void preview(boolean on) {
    previewing = on;
    if (running != null) running.look();
  }

  /** The link as it is now, or null; for any thread. */
  Link link() {
    return link;
  }

  Listening listening() {
    return listening;
  }

  /** Somebody touched Frame14. */
  void touched() {
    keeper.touched();
  }

  /** The wake word was heard. */
  void wakeWord() {
    // Android may not have said yet that the screen is dark.
    checkScreen();
    keeper.heard();
  }

  /** The talk it began is over. */
  void talked() {
    keeper.talked();
  }

  Link.State linkState() {
    return linkState;
  }

  /** The room's light in lux as last read, or -1. */
  int lux() {
    return lux;
  }

  /** The brightness Frame14 has set, 0 to 255, or -1 while it hasn't. */
  int level() {
    return level;
  }

  FrontCamera camera() {
    return camera;
  }

  /** The address or the sign-in changed: the link starts over. */
  void connect() {
    if (link != null) link.stop();
    link = null;
    linkState = Link.State.DOWN;
    // A stopped link says nothing more, that it is down included.
    if (listening != null) listening.link(false);
    String address = prefs.address();
    if (address == null) return;
    link = new Link(address, agent(this), KioskService::cookies, this);
    link.start();
  }

  static String cookies(String address) {
    return CookieManager.getInstance().getCookie(address);
  }

  void setWakeOnMotion(boolean on) {
    prefs.setWakeOnMotion(on);
    keeper.setWakeOnMotion(on);
  }

  void setSensitivity(int sensitivity) {
    prefs.setSensitivity(sensitivity);
    camera.setBar(Motion.BARS[prefs.sensitivity()]);
  }

  /** The screen off, and on again after `ms`. False when it may not. */
  boolean blink(long ms) {
    if (!sleep()) return false;
    main.postDelayed(this::wake, ms);
    return true;
  }

  // ---- The service

  @Override
  public void onCreate() {
    super.onCreate();
    running = this;
    prefs = new Prefs(this);
    power = getSystemService(PowerManager.class);
    policy = getSystemService(DevicePolicyManager.class);
    sensors = getSystemService(SensorManager.class);
    lightSensor = sensors.getDefaultSensor(Sensor.TYPE_LIGHT);
    camera = new FrontCamera(this, this, Motion.BARS[prefs.sensitivity()]);
    lit = power.isInteractive();
    keeper = new ScreenKeeper(this, lit, prefs.wakeOnMotion(), prefs.schedule());

    // The link and the camera need the tablet awake behind its dark screen.
    awake = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "frame14:kiosk");
    awake.acquire();
    int bright = PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP;
    light = power.newWakeLock(bright, "frame14:wake");
    light.setReferenceCounted(false);

    IntentFilter screen = new IntentFilter(Intent.ACTION_SCREEN_ON);
    screen.addAction(Intent.ACTION_SCREEN_OFF);
    registerReceiver(onScreen, screen, Context.RECEIVER_NOT_EXPORTED);
    displays = getSystemService(DisplayManager.class);
    displays.registerDisplayListener(onDisplay, main);
    charging = pluggedIn();
    IntentFilter charger = new IntentFilter(Intent.ACTION_POWER_CONNECTED);
    charger.addAction(Intent.ACTION_POWER_DISCONNECTED);
    registerReceiver(onCharger, charger, Context.RECEIVER_NOT_EXPORTED);
    getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(onNetwork, main);
    listening = new Listening(this, prefs);
    listenToLight();
    connect();
    main.postDelayed(tick, TICK_MS);
    main.postDelayed(tellLight, LIGHT_EVERY_MS);
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    int types = ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE;
    int more = 0;
    if (mayLook()) more |= ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA;
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
      more |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
    }
    if (more == 0 || !goForeground(types | more)) goForeground(types);
    look();
    listening.look();
    return START_STICKY;
  }

  /** False when Android won't have it: the camera only with one of the app's screens showing. */
  private boolean goForeground(int types) {
    try {
      startForeground(NOTICE, notice(), types);
      return true;
    } catch (RuntimeException e) {
      Log.w(TAG, "not in the foreground as " + types, e);
      return false;
    }
  }

  private Notification notice() {
    NotificationChannel channel =
        new NotificationChannel(
            CHANNEL, getString(R.string.notice_channel), NotificationManager.IMPORTANCE_LOW);
    getSystemService(NotificationManager.class).createNotificationChannel(channel);
    Intent open = new Intent(this, MainActivity.class);
    return new Notification.Builder(this, CHANNEL)
        .setSmallIcon(R.drawable.notice)
        .setContentTitle(getString(R.string.app_name))
        .setContentText(getString(R.string.notice))
        .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE))
        .setOngoing(true)
        .build();
  }

  @Override
  public void onDestroy() {
    running = null;
    main.removeCallbacksAndMessages(null);
    listening.quit();
    if (link != null) link.stop();
    camera.quit();
    sensors.unregisterListener(this);
    unregisterReceiver(onScreen);
    displays.unregisterDisplayListener(onDisplay);
    unregisterReceiver(onCharger);
    getSystemService(ConnectivityManager.class).unregisterNetworkCallback(onNetwork);
    talk.shutdownNow();
    light.release();
    awake.release();
    super.onDestroy();
  }

  @Override
  public IBinder onBind(Intent intent) {
    return null;
  }

  private final BroadcastReceiver onScreen =
      new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
          checkScreen();
        }
      };

  private final DisplayManager.DisplayListener onDisplay =
      new DisplayManager.DisplayListener() {
        @Override
        public void onDisplayChanged(int id) {
          checkScreen();
        }

        @Override
        public void onDisplayAdded(int id) {}

        @Override
        public void onDisplayRemoved(int id) {}
      };

  /**
   * Android's word of a dark screen isn't enough: it may hold ACTION_SCREEN_OFF back from an app
   * until the screen is lit again, and then drop it. So the screen itself is read, whoever asks.
   */
  private void checkScreen() {
    boolean on = power.isInteractive();
    if (on == lit) return;
    lit = on;
    if (on) charger(pluggedIn());
    keeper.turned(on);
    if (on) listenToLight();
    else sensors.unregisterListener(this);
    listening.look();
    MainActivity page = MainActivity.current;
    if (page == null) return;
    if (on) page.lift();
    else page.darken();
  }

  private final BroadcastReceiver onCharger =
      new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
          charger(Intent.ACTION_POWER_CONNECTED.equals(intent.getAction()));
          reportBattery();
        }
      };

  /** The screen it lights may be heard of before the charger is, so both ask. */
  private void charger(boolean in) {
    if (in != charging) keeper.charger();
    charging = in;
  }

  private boolean pluggedIn() {
    Intent battery = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
    return battery != null && battery.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0;
  }

  private final ConnectivityManager.NetworkCallback onNetwork =
      new ConnectivityManager.NetworkCallback() {
        @Override
        public void onAvailable(Network network) {
          if (link != null) link.hurry();
          if (MainActivity.current != null) MainActivity.current.tryAgain();
        }
      };

  private final Runnable tick =
      new Runnable() {
        @Override
        public void run() {
          main.postDelayed(this, TICK_MS);
          checkScreen();
          keeper.tick();
          if (++ticks % LIGHT_AFRESH == 0 && lit) listenToLight();
          if (!lit && MainActivity.current != null) MainActivity.current.freshen();
          if (lit && MainActivity.current != null) MainActivity.current.checkCover();
          reportBattery();
        }
      };

  // ---- The link

  @Override
  public void onLink(Link.State state) {
    linkState = state;
    // In order with everything else the link says, a drop that is over at once included.
    main.post(() -> listening.link(state == Link.State.UP));
    if (state != Link.State.UP) return;
    main.post(
        () -> {
          keeper.linked();
          toldLux = -1;
          battery.forget();
          reportBattery();
          if (MainActivity.current != null) MainActivity.current.tryAgain();
        });
  }

  @Override
  public void onHeard(String event, Object value) {
    main.post(() -> hear(event, value));
  }

  private void hear(String event, Object value) {
    switch (event) {
      case "screen":
        if ("on".equals(value)) keeper.command(true);
        else if ("off".equals(value)) keeper.command(false);
        break;
      case "brightness":
        if (value instanceof Number) keeper.brightness(((Number) value).intValue());
        break;
      case "screen_state":
        if (!(value instanceof JSONObject)) break;
        JSONObject state = (JSONObject) value;
        prefs.keepSchedule(state.optJSONObject("schedule"));
        keeper.settings(state);
        break;
      case "assist:wake":
      case "assist:event":
      case "assist:error":
        listening.heard(event, value);
        break;
      default:
    }
  }

  @Override
  public void tell(boolean on, String why) {
    String address = prefs.address();
    if (address == null) return;
    talk.execute(
        () -> {
          String path = "/api/screen/" + (on ? "on" : "off") + "?why=";
          int status = 0;
          try {
            String url = address + path + URLEncoder.encode(why, "UTF-8");
            status = Http.get(url, agent(this), cookies(address)).status;
          } catch (IOException e) {
            Log.w(TAG, "Frame14 wasn't told the screen is " + (on ? "on" : "off"), e);
          }
          if (status != 200) main.post(keeper::untold);
        });
  }

  // ---- The screen

  @Override
  public void wake() {
    boolean already = power.isInteractive();
    light.acquire(2 * WAKE_WAIT_MS);
    // From the dark it comes back to Frame14, whatever was left open; a lit screen is let be. One
    // just lit too: Frame14, told of it, says "on" to every screen, this one among them.
    if (already) return;
    main.removeCallbacks(comeForward);
    main.postDelayed(comeForward, WAKE_WAIT_MS);
  }

  private final Runnable comeForward =
      () -> {
        if (!power.isInteractive() || showing == 0) MainActivity.show(this);
      };

  @Override
  public void front() {
    MainActivity.show(this);
  }

  @Override
  public boolean sleep() {
    main.removeCallbacks(comeForward);
    light.release();
    if (!policy.isAdminActive(AdminReceiver.of(this))) return false;
    policy.lockNow();
    return true;
  }

  @Override
  public void brightness(int level) {
    this.level = level;
    if (MainActivity.current != null) MainActivity.current.brighten(level);
  }

  /** The screen's brightness as it is, 0 to 255: Frame14's, else the tablet's own. */
  int brightnessNow() {
    if (level >= 0) return level;
    int own = Settings.System.getInt(getContentResolver(), Settings.System.SCREEN_BRIGHTNESS, 255);
    return Math.max(0, Math.min(255, own));
  }

  @Override
  public long uptime() {
    return SystemClock.elapsedRealtime();
  }

  @Override
  public String clock() {
    return LocalTime.now().toString().substring(0, 5);
  }

  // ---- The battery

  /** As Android last had it; told when it has changed, and now and then anyway. */
  private void reportBattery() {
    Link to = link;
    if (to == null || linkState != Link.State.UP || talk.isShutdown()) return;
    Intent now = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
    if (now == null) return;
    int level = now.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
    int scale = now.getIntExtra(BatteryManager.EXTRA_SCALE, 0);
    if (level < 0 || scale <= 0) return;
    int status = now.getIntExtra(BatteryManager.EXTRA_STATUS, 0);
    try {
      JSONObject report =
          new JSONObject()
              .put("id", Settings.Secure.getString(getContentResolver(), Settings.Secure.ANDROID_ID))
              .put("level", Math.round(100f * level / scale))
              .put("charging", status == BatteryManager.BATTERY_STATUS_CHARGING)
              .put("plugged", now.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) != 0)
              .put("maker", Build.MANUFACTURER)
              .put("model", Build.MODEL)
              .put("version", getString(R.string.version));
      if (battery.due(report.toString(), uptime())) {
        talk.execute(() -> to.say("battery_report", report));
      }
    } catch (JSONException e) {
      Log.w(TAG, "the battery not told", e);
    }
  }

  // ---- The camera

  @Override
  public void watch(boolean on) {
    watching = on;
    look();
  }

  private void look() {
    camera.watch((watching || previewing) && mayLook());
  }

  private boolean mayLook() {
    return checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
  }

  @Override
  public void onSaw(boolean moving) {
    keeper.saw(moving, camera.share());
  }

  // ---- The room's light

  /** Afresh, so the first reading is the light as it is now. */
  private void listenToLight() {
    sensors.unregisterListener(this);
    if (lightSensor == null) return;
    lightIsNew = true;
    sensors.registerListener(this, lightSensor, SensorManager.SENSOR_DELAY_NORMAL, main);
  }

  @Override
  public void onSensorChanged(SensorEvent event) {
    lux = Math.max(0, Math.round(event.values[0]));
    if (!lightIsNew) return;
    lightIsNew = false;
    main.removeCallbacks(tellLight);
    tellLight.run();
  }

  @Override
  public void onAccuracyChanged(Sensor sensor, int accuracy) {}

  private final Runnable tellLight =
      new Runnable() {
        @Override
        public void run() {
          main.postDelayed(this, LIGHT_EVERY_MS);
          Link to = link;
          int now = lux;
          if (to == null || linkState != Link.State.UP || now < 0 || now == toldLux) return;
          toldLux = now;
          talk.execute(() -> to.say("lux_report", now));
        }
      };
}
