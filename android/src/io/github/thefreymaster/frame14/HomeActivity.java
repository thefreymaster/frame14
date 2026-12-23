package io.github.thefreymaster.frame14;

import android.app.Activity;
import android.app.ActivityOptions;
import android.content.Intent;

/**
 * The tablet's home app, once it is made that: a dark screen that opens Frame14. Apart from it
 * because Android won't let a home app share the screen, and Frame14 may have a game beside it.
 */
public final class HomeActivity extends Activity {
  @Override
  protected void onResume() {
    super.onResume();
    startActivity(
        new Intent(this, MainActivity.class),
        ActivityOptions.makeCustomAnimation(this, 0, 0).toBundle());
  }
}
