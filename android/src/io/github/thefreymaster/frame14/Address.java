package io.github.thefreymaster.frame14;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;

/** Frame14's address: what was typed made into one the app can open, and whose page a page is. */
final class Address {
  private Address() {}

  /**
   * What was typed, as scheme://host[:port], or null when it is no address. A path is dropped: the
   * app opens Frame14 where it starts. Without a scheme, a name or number on the home network is
   * http, which is all the add-on's own port speaks, and any other name https.
   */
  static String tidy(String typed) {
    if (typed == null) return null;
    String text = typed.trim();
    if (text.contains("://")) return origin(text);
    String guess = origin("http://" + text);
    if (guess == null) return null;
    return isLocal(URI.create(guess).getHost()) ? guess : origin("https://" + text);
  }

  /** The scheme://host[:port] a web address belongs to, or null when it isn't one. */
  static String origin(String url) {
    if (url == null) return null;
    URI uri;
    try {
      uri = new URI(url.trim());
    } catch (URISyntaxException e) {
      return null;
    }
    String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
    String host = uri.getHost();
    int port = uri.getPort();
    if (host == null || uri.getRawUserInfo() != null || port == 0 || port > 65535) return null;
    int usual;
    if (scheme.equals("http")) usual = 80;
    else if (scheme.equals("https")) usual = 443;
    else return null;
    String tail = port == -1 || port == usual ? "" : ":" + port;
    return scheme + "://" + host.toLowerCase(Locale.ROOT) + tail;
  }

  /** Whether `url` is a page of the Frame14 at `home`. */
  static boolean isAt(String url, String home) {
    String origin = origin(url);
    return origin != null && origin.equals(home);
  }

  private static boolean isLocal(String host) {
    String name = host.toLowerCase(Locale.ROOT);
    return name.indexOf('.') == -1
        || name.matches("[0-9.]+")
        || name.startsWith("[")
        || name.endsWith(".local")
        || name.endsWith(".lan")
        || name.endsWith(".home")
        || name.endsWith(".internal")
        || name.endsWith(".home.arpa");
  }
}
