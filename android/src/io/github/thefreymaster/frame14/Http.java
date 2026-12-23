package io.github.thefreymaster.frame14;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** One GET, its answer whole. */
final class Http {
  private static final int WAIT_MS = 10_000;
  private static final int MAX_BODY = 256 * 1024;

  final int status;
  final String body;

  private Http(int status, String body) {
    this.status = status;
    this.body = body;
  }

  /** A redirect is an answer, not followed: from Frame14's address it is a sign-in in the way. */
  static Http get(String url, String agent, String cookie) throws IOException {
    HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
    try {
      connection.setConnectTimeout(WAIT_MS);
      connection.setReadTimeout(WAIT_MS);
      connection.setInstanceFollowRedirects(false);
      connection.setUseCaches(false);
      connection.setRequestProperty("User-Agent", agent);
      if (cookie != null) connection.setRequestProperty("Cookie", cookie);
      int status = connection.getResponseCode();
      InputStream in = status < 400 ? connection.getInputStream() : connection.getErrorStream();
      return new Http(status, in == null ? "" : read(in));
    } finally {
      connection.disconnect();
    }
  }

  private static String read(InputStream in) throws IOException {
    ByteArrayOutputStream all = new ByteArrayOutputStream();
    byte[] some = new byte[8192];
    for (int n = in.read(some); n != -1 && all.size() < MAX_BODY; n = in.read(some)) {
      all.write(some, 0, n);
    }
    return all.toString("UTF-8");
  }
}
