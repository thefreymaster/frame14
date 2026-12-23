package io.github.thefreymaster.frame14;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.net.ConnectException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Locale;
import java.util.Map;
import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/**
 * A WebSocket client (RFC 6455) with just what {@link Link} needs: text messages each way, bytes
 * sent along with one, the other side's pings answered, and a close. Android has none of its own,
 * and the app brings no libraries.
 */
final class Ws implements Closeable {
  private static final String GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
  private static final int MAX_MESSAGE = 4 * 1024 * 1024;
  private static final int MAX_HEAD = 64 * 1024;
  private static final int TEXT = 0x1, BINARY = 0x2, CLOSE = 0x8, PING = 0x9, PONG = 0xA;

  /** The server answered the handshake as an ordinary request: a sign-in page, an error. */
  static final class Refused extends IOException {
    final int status;

    Refused(int status) {
      super("answered " + status);
      this.status = status;
    }
  }

  private final Socket socket;
  private final InputStream in;
  private final SecureRandom random = new SecureRandom();

  private Ws(Socket socket) throws IOException {
    this.socket = socket;
    this.in = new BufferedInputStream(socket.getInputStream());
  }

  /** Opens `path` at `address` (http or https); `silenceMs` is how long a read waits. */
  static Ws open(
      String address, String path, Map<String, String> headers, int connectMs, int silenceMs)
      throws IOException {
    URI uri = URI.create(address);
    boolean tls = "https".equals(uri.getScheme());
    String host = uri.getHost();
    int port = uri.getPort() != -1 ? uri.getPort() : tls ? 443 : 80;
    Socket socket = connect(host, port, connectMs);
    try {
      socket.setSoTimeout(silenceMs);
      socket.setTcpNoDelay(true);
      if (tls) socket = secure(socket, host, port);
      Ws ws = new Ws(socket);
      ws.shake(uri.getRawAuthority(), path, headers);
      return ws;
    } catch (IOException | RuntimeException e) {
      socket.close();
      throw e;
    }
  }

  /** Every address of the host in turn: a name can have an IPv6 one the network can't reach. */
  private static Socket connect(String host, int port, int connectMs) throws IOException {
    IOException last = new ConnectException("no address for " + host);
    for (InetAddress at : InetAddress.getAllByName(host)) {
      Socket socket = new Socket();
      try {
        socket.connect(new InetSocketAddress(at, port), connectMs);
        return socket;
      } catch (IOException e) {
        socket.close();
        last = e;
      }
    }
    throw last;
  }

  /** TLS over the socket. A bare SSLSocket doesn't check whose certificate it was given. */
  private static Socket secure(Socket plain, String host, int port) throws IOException {
    SSLSocketFactory factory = (SSLSocketFactory) SSLSocketFactory.getDefault();
    SSLSocket socket = (SSLSocket) factory.createSocket(plain, host, port, true);
    SSLParameters checks = socket.getSSLParameters();
    checks.setEndpointIdentificationAlgorithm("HTTPS");
    socket.setSSLParameters(checks);
    socket.startHandshake();
    return socket;
  }

  private void shake(String authority, String path, Map<String, String> headers)
      throws IOException {
    byte[] nonce = new byte[16];
    random.nextBytes(nonce);
    String key = Base64.getEncoder().encodeToString(nonce);
    StringBuilder ask = new StringBuilder("GET " + path + " HTTP/1.1\r\n");
    ask.append("Host: ").append(authority).append("\r\n");
    ask.append("Upgrade: websocket\r\nConnection: Upgrade\r\n");
    ask.append("Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ").append(key).append("\r\n");
    for (Map.Entry<String, String> header : headers.entrySet()) {
      String value = header.getValue().replaceAll("[\r\n]", "");
      ask.append(header.getKey()).append(": ").append(value).append("\r\n");
    }
    synchronized (this) {
      socket.getOutputStream().write(ask.append("\r\n").toString().getBytes(StandardCharsets.UTF_8));
      socket.getOutputStream().flush();
    }

    String[] head = readHead().split("\r\n");
    String[] status = head[0].split(" ");
    if (status.length < 2 || !status[1].matches("\\d{3}")) throw new IOException("not HTTP");
    if (!status[1].equals("101")) throw new Refused(Integer.parseInt(status[1]));
    for (String line : head) {
      int colon = line.indexOf(':');
      if (colon == -1) continue;
      if (!line.substring(0, colon).toLowerCase(Locale.ROOT).equals("sec-websocket-accept")) continue;
      if (line.substring(colon + 1).trim().equals(acceptFor(key))) return;
    }
    throw new IOException("not a WebSocket's answer");
  }

  private String readHead() throws IOException {
    ByteArrayOutputStream head = new ByteArrayOutputStream();
    int run = 0; // how much of the closing \r\n\r\n has gone by
    while (run < 4) {
      int b = need();
      run = b == (run % 2 == 0 ? '\r' : '\n') ? run + 1 : b == '\r' ? 1 : 0;
      head.write(b);
      if (head.size() > MAX_HEAD) throw new IOException("endless headers");
    }
    return new String(head.toByteArray(), StandardCharsets.ISO_8859_1);
  }

  static String acceptFor(String key) throws IOException {
    try {
      byte[] sum =
          MessageDigest.getInstance("SHA-1").digest((key + GUID).getBytes(StandardCharsets.US_ASCII));
      return Base64.getEncoder().encodeToString(sum);
    } catch (GeneralSecurityException e) {
      throw new IOException(e);
    }
  }

  /** From now on a read gives up after this long with nothing heard. */
  void expectWithin(int silenceMs) throws IOException {
    socket.setSoTimeout(silenceMs);
  }

  /** The next message; waits for it. Throws once the connection is over. */
  String read() throws IOException {
    ByteArrayOutputStream message = new ByteArrayOutputStream();
    while (true) {
      int first = need();
      int second = need();
      long length = second & 0x7f;
      if (length == 126) length = ((long) need() << 8) | need();
      else if (length == 127) {
        length = 0;
        for (int i = 0; i < 8; i++) length = (length << 8) | need();
      }
      if (length < 0 || length > MAX_MESSAGE - message.size()) throw new IOException("too long");
      byte[] mask = (second & 0x80) != 0 ? need(4) : null;
      byte[] body = need((int) length);
      if (mask != null) for (int i = 0; i < body.length; i++) body[i] ^= mask[i % 4];

      int kind = first & 0x0f;
      if (kind == CLOSE) {
        send(CLOSE, new byte[0]);
        throw new EOFException("closed by Frame14");
      }
      if (kind == PING) send(PONG, body);
      else if (kind != PONG) {
        message.write(body, 0, body.length);
        if ((first & 0x80) != 0) return new String(message.toByteArray(), StandardCharsets.UTF_8);
      }
    }
  }

  void send(String text) throws IOException {
    send(TEXT, text.getBytes(StandardCharsets.UTF_8));
  }

  /**
   * A message and the bytes that belong to it, with nothing between the two: Socket.IO takes the
   * next frame for the bytes, and drops the connection over anything else, a pong included.
   */
  synchronized void send(String text, byte[] bytes) throws IOException {
    send(text);
    send(BINARY, bytes);
  }

  /** One frame, whole and masked, as a client's must be. */
  private synchronized void send(int kind, byte[] body) throws IOException {
    ByteArrayOutputStream frame = new ByteArrayOutputStream(body.length + 14);
    frame.write(0x80 | kind);
    if (body.length < 126) frame.write(0x80 | body.length);
    else if (body.length < 65536) {
      frame.write(0x80 | 126);
      frame.write(body.length >> 8);
      frame.write(body.length);
    } else {
      frame.write(0x80 | 127);
      for (int shift = 56; shift >= 0; shift -= 8) frame.write((int) ((long) body.length >> shift));
    }
    byte[] mask = new byte[4];
    random.nextBytes(mask);
    frame.write(mask, 0, 4);
    for (int i = 0; i < body.length; i++) frame.write(body[i] ^ mask[i % 4]);
    socket.getOutputStream().write(frame.toByteArray());
    socket.getOutputStream().flush();
  }

  private int need() throws IOException {
    int b = in.read();
    if (b == -1) throw new EOFException("the connection ended");
    return b;
  }

  private byte[] need(int count) throws IOException {
    byte[] bytes = new byte[count];
    int got = 0;
    while (got < count) {
      int n = in.read(bytes, got, count - got);
      if (n == -1) throw new EOFException("the connection ended");
      got += n;
    }
    return bytes;
  }

  /** Ends it at once, from any thread: a read under way throws. */
  @Override
  public void close() {
    try {
      socket.close();
    } catch (IOException e) {
      // Over either way.
    }
  }
}
