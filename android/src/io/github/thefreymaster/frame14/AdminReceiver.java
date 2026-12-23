package io.github.thefreymaster.frame14;

import android.app.admin.DeviceAdminReceiver;
import android.content.ComponentName;
import android.content.Context;

/**
 * The app as a device admin, which is what Android asks of an app that turns the screen off. It
 * uses that one power, and as the device's owner (optional, over adb) it can also hold the tablet
 * to itself.
 */
public final class AdminReceiver extends DeviceAdminReceiver {
  static ComponentName of(Context context) {
    return new ComponentName(context, AdminReceiver.class);
  }
}
