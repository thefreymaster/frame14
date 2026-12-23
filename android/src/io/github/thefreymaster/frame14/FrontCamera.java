package io.github.thefreymaster.frame14;

import android.content.Context;
import android.graphics.ImageFormat;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.params.OutputConfiguration;
import android.hardware.camera2.params.SessionConfiguration;
import android.media.Image;
import android.media.ImageReader;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.util.Range;
import android.util.Size;
import java.util.Collections;

/**
 * The front camera, looking for movement: its smallest picture, a few times a second, through
 * {@link Motion} and gone. Everything about the camera happens on a thread of its own; what it saw
 * is told on the main one.
 */
final class FrontCamera {
  /** Called on the main thread. */
  interface Watcher {
    void onSaw(boolean moving);
  }

  private static final String TAG = "Frame14";
  private static final long LOOK_EVERY_MS = 200;
  private static final long RETRY_MS = 10_000;
  /** Movement needs no detail: the smallest picture from this width up. */
  private static final int LEAST_WIDTH = 160;
  private static final int LEAST_RATE = 5;

  private final CameraManager cameras;
  private final Watcher watcher;
  private final Handler main = new Handler(Looper.getMainLooper());
  private final Handler work;
  private final Motion motion = new Motion();

  // The camera thread's own.
  private boolean wanted;
  private boolean opening;
  private CameraDevice device;
  private ImageReader reader;
  private long lookedAt;

  private volatile float bar;
  private volatile float share;
  private volatile String status = "off";

  FrontCamera(Context context, Watcher watcher, float bar) {
    this.cameras = context.getSystemService(CameraManager.class);
    this.watcher = watcher;
    this.bar = bar;
    HandlerThread thread = new HandlerThread("frame14-camera");
    thread.start();
    work = new Handler(thread.getLooper());
  }

  void watch(boolean on) {
    work.post(
        () -> {
          wanted = on;
          if (on) open();
          else close("off");
        });
  }

  /** Closes the camera and ends its thread. */
  void quit() {
    watch(false);
    work.post(() -> work.getLooper().quitSafely());
  }

  void setBar(float bar) {
    this.bar = bar;
  }

  /** How much of the last picture had moved, 0 to 1. */
  float share() {
    return share;
  }

  /** "off", "starting", "watching", "dark", or what is wrong. */
  String status() {
    return status;
  }

  private void open() {
    if (!wanted || opening || device != null) return;
    try {
      String id = front();
      if (id == null) {
        status = "This tablet has no front camera";
        return;
      }
      CameraCharacteristics about = cameras.getCameraCharacteristics(id);
      Size size = smallest(about);
      reader =
          ImageReader.newInstance(size.getWidth(), size.getHeight(), ImageFormat.YUV_420_888, 2);
      reader.setOnImageAvailableListener(this::look, work);
      status = "starting";
      opening = true;
      cameras.openCamera(id, work::post, new Opened(slowest(about)));
    } catch (CameraAccessException | RuntimeException e) {
      failed("Android refused it the camera", e);
    }
  }

  private void close(String why) {
    status = why;
    share = 0;
    opening = false;
    if (device != null) device.close();
    if (reader != null) reader.close();
    device = null;
    reader = null;
    motion.reset();
  }

  private void failed(String why, Exception e) {
    Log.w(TAG, "camera: " + why, e);
    close(why);
    work.postDelayed(this::open, RETRY_MS);
  }

  private String front() throws CameraAccessException {
    for (String id : cameras.getCameraIdList()) {
      Integer facing = cameras.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING);
      if (facing != null && facing == CameraCharacteristics.LENS_FACING_FRONT) return id;
    }
    return null;
  }

  private static Size smallest(CameraCharacteristics about) {
    Size best = null;
    Size[] sizes =
        about
            .get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
            .getOutputSizes(ImageFormat.YUV_420_888);
    for (Size size : sizes) {
      if (size.getWidth() < LEAST_WIDTH) continue;
      if (best == null || area(size) < area(best)) best = size;
    }
    return best == null ? sizes[0] : best;
  }

  private static int area(Size size) {
    return size.getWidth() * size.getHeight();
  }

  /** The slowest rate there is: less power, and longer exposures in a dim room. */
  private static Range<Integer> slowest(CameraCharacteristics about) {
    Range<Integer> best = null;
    Range<Integer>[] rates =
        about.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES);
    if (rates == null) return null;
    for (Range<Integer> rate : rates) {
      if (rate.getUpper() < LEAST_RATE) continue;
      boolean slower = best == null || rate.getUpper() < best.getUpper();
      boolean lower =
          best != null
              && rate.getUpper().equals(best.getUpper())
              && rate.getLower() < best.getLower();
      if (slower || lower) best = rate;
    }
    return best;
  }

  private void look(ImageReader from) {
    if (from != reader) return;
    try (Image image = from.acquireLatestImage()) {
      long now = SystemClock.elapsedRealtime();
      if (image == null || now - lookedAt < LOOK_EVERY_MS) return;
      lookedAt = now;
      Image.Plane luma = image.getPlanes()[0];
      boolean moving =
          motion.look(
              luma.getBuffer(),
              image.getWidth(),
              image.getHeight(),
              luma.getRowStride(),
              luma.getPixelStride(),
              bar);
      share = motion.share();
      status = motion.isDark() ? "dark" : "watching";
      main.post(() -> watcher.onSaw(moving));
    }
  }

  private final class Opened extends CameraDevice.StateCallback {
    private final Range<Integer> rate;

    Opened(Range<Integer> rate) {
      this.rate = rate;
    }

    @Override
    public void onOpened(CameraDevice camera) {
      // Closed, or closed and opened again, while this was on its way.
      if (!opening || device != null) {
        camera.close();
        return;
      }
      opening = false;
      device = camera;
      try {
        camera.createCaptureSession(
            new SessionConfiguration(
                SessionConfiguration.SESSION_REGULAR,
                Collections.singletonList(new OutputConfiguration(reader.getSurface())),
                work::post,
                new Started(camera)));
      } catch (CameraAccessException | RuntimeException e) {
        failed("The camera didn't start", e);
      }
    }

    @Override
    public void onDisconnected(CameraDevice camera) {
      lost(camera, "Another app has the camera");
    }

    @Override
    public void onError(CameraDevice camera, int error) {
      lost(camera, "The camera failed (" + error + ")");
    }

    private void lost(CameraDevice camera, String why) {
      camera.close();
      if (camera != device && !opening) return;
      failed(why, null);
    }

    private final class Started extends CameraCaptureSession.StateCallback {
      private final CameraDevice camera;

      Started(CameraDevice camera) {
        this.camera = camera;
      }

      @Override
      public void onConfigured(CameraCaptureSession session) {
        if (camera != device) return;
        try {
          CaptureRequest.Builder request =
              camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
          request.addTarget(reader.getSurface());
          if (rate != null) request.set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, rate);
          session.setRepeatingRequest(request.build(), null, work);
        } catch (CameraAccessException | RuntimeException e) {
          failed("The camera didn't start", e);
        }
      }

      @Override
      public void onConfigureFailed(CameraCaptureSession session) {
        if (camera == device) failed("The camera didn't start", null);
      }
    }
  }
}
