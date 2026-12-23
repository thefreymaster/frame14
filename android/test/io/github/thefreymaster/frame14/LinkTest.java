package io.github.thefreymaster.frame14;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;
import static org.junit.Assume.assumeNotNull;

import java.io.Closeable;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.SSLException;
import javax.net.ssl.SSLServerSocketFactory;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.After;
import org.junit.Test;

/**
 * The link against the real server where FRAME14_URL names one (build.sh starts it), and against a
 * made-up one for what the real one never does.
 */
public class LinkTest {
  private static final String FRAME14 = System.getenv("FRAME14_URL");
  private static final String HELLO = "0{\"sid\":\"x\",\"pingInterval\":%d,\"pingTimeout\":%d}";

  private final List<Closeable> open = new ArrayList<>();

  @After
  public void closeAll() throws IOException {
    for (Closeable each : open) each.close();
  }

  /** Everything a link says, in order: its states, and what it heard. */
  private final class Ear implements Link.Listener {
    final BlockingQueue<Object> said = new LinkedBlockingQueue<>();
    final Link link;

    Ear(String address, String cookie) {
      link = new Link(address, "Frame14App/test", at -> cookie, this);
      open.add(link::stop);
      link.start();
    }

    @Override
    public void onLink(Link.State state) {
      said.add(state);
    }

    @Override
    public void onHeard(String event, Object value) {
      said.add(event + " " + value);
    }

    /** Waits for `expected`, letting anything else go by; returns how long it took. */
    long hear(Object expected) throws InterruptedException {
      long start = System.nanoTime();
      List<Object> others = new ArrayList<>();
      while (true) {
        Object next = said.poll(5, TimeUnit.SECONDS);
        if (next == null) fail("never heard " + expected + ", only " + others);
        if (next.equals(expected)) return (System.nanoTime() - start) / 1_000_000;
        others.add(next);
      }
    }

    String hearOf(String event) throws InterruptedException {
      while (true) {
        Object next = said.poll(5, TimeUnit.SECONDS);
        if (next == null) fail("never heard of " + event);
        if (next.toString().startsWith(event + " ")) return next.toString().substring(event.length() + 1);
      }
    }
  }

  // ---- The real server

  @Test
  public void itHearsHowThingsAreAndEveryCommand() throws Exception {
    assumeNotNull(FRAME14);
    Http.get(FRAME14 + "/api/screen/on", "test", null);
    Ear ear = new Ear(FRAME14, null);
    ear.hear(Link.State.CONNECTING);
    ear.hear(Link.State.UP);
    JSONObject state = new JSONObject(ear.hearOf("screen_state"));
    assertEquals("on", state.getString("state"));
    assertTrue(state.getJSONObject("schedule").has("off"));

    assertEquals(200, Http.get(FRAME14 + "/api/screen/off", "test", null).status);
    ear.hear("screen off");
    assertEquals(200, Http.get(FRAME14 + "/api/screen/brightness/77", "test", null).status);
    ear.hear("brightness 77");
    Http.get(FRAME14 + "/api/screen/on", "test", null);
    ear.hear("screen on");
  }

  @Test
  public void itTellsFrame14TheRoomsLight() throws Exception {
    assumeNotNull(FRAME14);
    Ear ear = new Ear(FRAME14, null);
    ear.hear(Link.State.UP);
    ear.hearOf("screen_state");
    int lux = 100 + (int) (System.nanoTime() % 800);
    ear.link.say("lux_report", lux);
    assertEquals(lux, new JSONObject(ear.hearOf("screen_state")).getInt("lux"));
  }

  @Test
  public void aDroppedLinkComesBackByItself() throws Exception {
    assumeNotNull(FRAME14);
    Relay relay = new Relay(FRAME14);
    Ear ear = new Ear(relay.address(), null);
    ear.hear(Link.State.UP);
    relay.cut();
    ear.hear(Link.State.DOWN);
    ear.hear(Link.State.UP);
    Http.get(FRAME14 + "/api/screen/on", "test", null);
    ear.hear("screen on");
  }

  // ---- A made-up one

  @Test
  public void itSaysItIsTheFrameAndCarriesTheSignIn() throws Exception {
    Pretend server = new Pretend(false);
    new Ear(server.address(), "CF_Authorization=abc; other=1");
    Pretend.Call call = server.next();
    assertTrue(call.head, call.head.startsWith("GET /socket.io/?EIO=4&transport=websocket HTTP/1.1"));
    assertTrue(call.head, call.head.contains("\r\nCookie: CF_Authorization=abc; other=1\r\n"));
    assertTrue(call.head, call.head.contains("\r\nUser-Agent: Frame14App/test\r\n"));
    assertTrue(call.head, call.head.contains("\r\nHost: 127.0.0.1:"));
    call.accept();
    call.text(String.format(HELLO, 5000, 5000));
    assertEquals("40{\"device\":\"Frame\"}", call.heard());
  }

  @Test
  public void aMessageInPiecesWithAPingBetweenIsOneMessage() throws Exception {
    Pretend server = new Pretend(false);
    Ear ear = new Ear(server.address(), null);
    Pretend.Call call = server.upTo40();
    call.frame(0x01, "42[\"screen\",".getBytes(StandardCharsets.UTF_8));
    call.frame(0x89, new byte[] {7, 8});
    call.frame(0x80, "\"off\"]".getBytes(StandardCharsets.UTF_8));
    ear.hear("screen off");
    assertEquals("a pong with the ping's own words", "\u0007\u0008", call.heard());
    call.text("2");
    assertEquals("3", call.heard());
  }

  @Test
  public void longMessagesBothWays() throws Exception {
    Pretend server = new Pretend(false);
    Ear ear = new Ear(server.address(), null);
    Pretend.Call call = server.upTo40();
    for (int length : new int[] {110, 300, 70_000}) {
      String words = String.join("", Collections.nCopies(length, "é"));
      call.text("42[\"long\",\"" + words + "\"]");
      assertEquals(words, ear.hearOf("long"));
      ear.link.say("back", words);
      assertEquals("42[\"back\",\"" + words + "\"]", call.heard());
    }
  }

  @Test
  public void whatIsAskedIsAnsweredAndAnAnswerIsLostWithTheConnection() throws Exception {
    Pretend server = new Pretend(false);
    Ear ear = new Ear(server.address(), null);
    Pretend.Call call = server.upTo40();
    ear.hear(Link.State.UP);
    BlockingQueue<Object> answers = new LinkedBlockingQueue<>();
    ear.link.ask("assist:listen", new JSONObject().put("reset", true), answers::add);
    assertEquals("420[\"assist:listen\",{\"reset\":true}]", call.heard());
    ear.link.ask("second", 2, answers::add);
    assertEquals("421[\"second\",2]", call.heard());
    // Answers nobody is owed, and one that is no number, go by.
    call.text("437[{\"ok\":false}]");
    call.text("43x[]");
    call.text("431[{\"ok\":true}]");
    assertEquals("{\"ok\":true}", answers.poll(5, TimeUnit.SECONDS).toString());

    call.text("41");
    ear.hear(Link.State.DOWN);
    ear.link.hurry();
    Pretend.Call again = server.upTo40();
    ear.hear(Link.State.UP);
    again.text("430[{\"ok\":true}]");
    again.text("42[\"after\",1]");
    ear.hearOf("after");
    assertNull(answers.poll());
  }

  @Test
  public void soundGoesAsOneMessageWithNothingBetweenItsTwoFrames() throws Exception {
    Pretend server = new Pretend(false);
    Ear ear = new Ear(server.address(), null);
    Pretend.Call call = server.upTo40();
    ear.hear(Link.State.UP);
    byte[] sound = new byte[2560];
    java.util.Arrays.fill(sound, (byte) 7);
    Thread talking =
        new Thread(
            () -> {
              for (int i = 0; i < 300; i++) ear.link.say("assist:audio", sound);
            });
    talking.start();
    Thread pinging =
        new Thread(
            () -> {
              try {
                for (int i = 0; i < 300; i++) call.text("2");
              } catch (IOException e) {
                fail(e.toString());
              }
            });
    pinging.start();
    int pieces = 0;
    int pongs = 0;
    while (pieces < 300 || pongs < 300) {
      String said = call.heard();
      if (said.equals("3")) {
        pongs++;
        continue;
      }
      assertEquals("451-[\"assist:audio\",{", said.substring(0, 21));
      assertTrue(said, said.contains("\"_placeholder\":true") && said.contains("\"num\":0"));
      String bytes = call.heard();
      assertEquals("the bytes come next", 2, call.kind);
      assertEquals(2560, bytes.length());
      pieces++;
    }
    talking.join();
    pinging.join();
  }

  @Test
  public void frame14ListensForTheWordAndTellsOfTheTurn() throws Exception {
    String stub = System.getenv("FRAME14_STUB_URL");
    assumeNotNull(FRAME14, stub);
    Ear ear = new Ear(FRAME14, null);
    ear.hear(Link.State.UP);
    BlockingQueue<Object> answers = new LinkedBlockingQueue<>();
    ear.link.ask("assist:listen", new JSONObject().put("reset", true), answers::add);
    Object answer = answers.poll(5, TimeUnit.SECONDS);
    assertTrue(String.valueOf(answer), new JSONObject(String.valueOf(answer)).getBoolean("ok"));

    // A second of sound, as the microphone gives it.
    for (int i = 0; i < 12; i++) ear.link.say("assist:audio", new byte[2560]);
    ear.link.say("assist:audio", new byte[1280]);
    awaitRun(stub, "audio_bytes", 32_000);

    assertEquals(200, post(stub + "/_stub/assist/wake", "{\"text\":\"lights on\"}"));
    assertEquals("heard", new JSONObject(ear.hearOf("assist:wake")).getString("type"));
    for (String type : new String[] {"stt-start", "stt-vad-end", "intent-end"}) {
      while (!new JSONObject(ear.hearOf("assist:event")).getString("type").equals(type)) {}
      if (type.equals("stt-vad-end")) {
        ear.link.say("assist:audio_end", JSONObject.NULL);
        awaitRun(stub, "audio_ended", true);
      }
    }
    while (!new JSONObject(ear.hearOf("assist:event")).getString("type").equals("run-end")) {}
  }

  /** Waits for the newest run of the stub's to say `key` is `value`. */
  private static void awaitRun(String stub, String key, Object value) throws Exception {
    Object is = null;
    for (int i = 0; i < 100; i++) {
      JSONArray runs = new JSONArray(Http.get(stub + "/_stub/assist", "test", null).body);
      is = runs.getJSONObject(runs.length() - 1).opt(key);
      if (value.equals(is)) return;
      Thread.sleep(50);
    }
    assertEquals(key, value, is);
  }

  private static int post(String url, String json) throws IOException {
    HttpURLConnection to = (HttpURLConnection) URI.create(url).toURL().openConnection();
    to.setDoOutput(true);
    to.setRequestProperty("Content-Type", "application/json");
    try (OutputStream out = to.getOutputStream()) {
      out.write(json.getBytes(StandardCharsets.UTF_8));
    }
    return to.getResponseCode();
  }

  @Test
  public void aLinkGoneSilentIsDropped() throws Exception {
    Pretend server = new Pretend(false);
    Ear ear = new Ear(server.address(), null);
    Pretend.Call call = server.next();
    call.accept();
    call.text(String.format(HELLO, 150, 150));
    call.text("40{\"sid\":\"y\"}");
    ear.hear(Link.State.UP);
    long took = ear.hear(Link.State.DOWN);
    assertTrue("after " + took, took >= 200 && took < 3000);
  }

  @Test
  public void aSignInInTheWayIsSaidAndHurryingTriesAgainAtOnce() throws Exception {
    Pretend server = new Pretend(false);
    Ear ear = new Ear(server.address(), null);
    for (String answer : new String[] {"302 Found", "403 Forbidden"}) {
      server.next().refuse(answer);
      ear.hear(Link.State.SIGN_IN);
      ear.link.hurry();
      assertTrue(ear.hear(Link.State.CONNECTING) < 500);
    }
    server.next().refuse("502 Bad Gateway");
    ear.hear(Link.State.DOWN);
  }

  @Test
  public void anAnswerToSomeoneElsesHandshakeIsNoLink() throws Exception {
    Pretend server = new Pretend(false);
    Ear ear = new Ear(server.address(), null);
    server.next().raw("HTTP/1.1 101 Switching Protocols\r\nSec-WebSocket-Accept: bm90IHlvdXJz\r\n\r\n");
    ear.hear(Link.State.DOWN);
  }

  @Test
  public void aStoppedLinkSaysNothingMore() throws Exception {
    Pretend server = new Pretend(false);
    Ear ear = new Ear(server.address(), null);
    Pretend.Call call = server.upTo40();
    ear.hear(Link.State.UP);
    ear.link.stop();
    assertNull(call.heard());
    assertNull(ear.said.poll(300, TimeUnit.MILLISECONDS));
  }

  @Test
  public void aCertificateForAnotherNameIsRefused() throws Exception {
    Pretend server = new Pretend(true);
    int port = URI.create(server.address()).getPort();
    try {
      Ws.open("https://127.0.0.1:" + port, "/", Collections.emptyMap(), 2000, 2000).close();
      fail("a certificate for localhost was taken for 127.0.0.1's");
    } catch (SSLException expected) {
      // As it should be.
    }
    Ear ear = new Ear("https://localhost:" + port, null);
    server.upTo40();
    ear.hear(Link.State.UP);
  }

  /** A relay to the real server whose line can be cut. */
  private final class Relay implements Closeable {
    private final ServerSocket door = new ServerSocket(0);
    private final List<Socket> ends = Collections.synchronizedList(new ArrayList<>());

    Relay(String to) throws IOException {
      open.add(this);
      URI uri = URI.create(to);
      thread(
          () -> {
            while (true) {
              Socket in = door.accept();
              Socket out = new Socket(uri.getHost(), uri.getPort());
              ends.add(in);
              ends.add(out);
              thread(() -> pour(in, out));
              thread(() -> pour(out, in));
            }
          });
    }

    private void pour(Socket from, Socket to) throws IOException {
      byte[] some = new byte[4096];
      for (int n = from.getInputStream().read(some); n != -1; n = from.getInputStream().read(some)) {
        to.getOutputStream().write(some, 0, n);
      }
    }

    String address() {
      return "http://127.0.0.1:" + door.getLocalPort();
    }

    void cut() throws IOException {
      synchronized (ends) {
        for (Socket end : ends) end.close();
      }
    }

    @Override
    public void close() throws IOException {
      door.close();
      cut();
    }
  }

  /** A server that says exactly what a test has it say. */
  private final class Pretend implements Closeable {
    private final ServerSocket door;
    private final boolean tls;
    private final BlockingQueue<Call> calls = new LinkedBlockingQueue<>();

    Pretend(boolean tls) throws Exception {
      this.tls = tls;
      if (tls) Certificate.make();
      door = tls ? SSLServerSocketFactory.getDefault().createServerSocket(0) : new ServerSocket(0);
      open.add(this);
      thread(
          () -> {
            while (true) {
              Socket socket = door.accept();
              open.add(socket);
              thread(() -> calls.add(new Call(socket)));
            }
          });
    }

    String address() {
      return (tls ? "https://localhost:" : "http://127.0.0.1:") + door.getLocalPort();
    }

    Call next() throws InterruptedException {
      Call call = calls.poll(5, TimeUnit.SECONDS);
      if (call == null) fail("nobody called");
      return call;
    }

    /** A call taken as far as Socket.IO's own hello. */
    Call upTo40() throws Exception {
      Call call = next();
      call.accept();
      call.text(String.format(HELLO, 5000, 5000));
      assertEquals("40{\"device\":\"Frame\"}", call.heard());
      call.text("40{\"sid\":\"y\"}");
      return call;
    }

    @Override
    public void close() throws IOException {
      door.close();
    }

    final class Call {
      final String head;
      private final InputStream in;
      private final OutputStream out;

      Call(Socket socket) throws IOException {
        socket.setSoTimeout(5000);
        in = socket.getInputStream();
        out = socket.getOutputStream();
        StringBuilder lines = new StringBuilder();
        while (lines.indexOf("\r\n\r\n") == -1) {
          int b = in.read();
          if (b == -1) throw new IOException("hung up");
          lines.append((char) b);
        }
        head = lines.toString();
      }

      void raw(String text) throws IOException {
        out.write(text.getBytes(StandardCharsets.UTF_8));
        out.flush();
      }

      void refuse(String status) throws IOException {
        raw("HTTP/1.1 " + status + "\r\nLocation: https://sign.in/\r\nContent-Length: 0\r\n\r\n");
      }

      void accept() throws IOException {
        String key = head.split("Sec-WebSocket-Key: ")[1].split("\r\n")[0];
        raw(
            "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nconnection: upgrade\r\n"
                + "sec-websocket-accept: " + Ws.acceptFor(key) + "\r\n\r\n");
      }

      void text(String text) throws IOException {
        frame(0x81, text.getBytes(StandardCharsets.UTF_8));
      }

      void frame(int first, byte[] body) throws IOException {
        out.write(first);
        if (body.length < 126) out.write(body.length);
        else if (body.length < 65536) out.write(new byte[] {126, (byte) (body.length >> 8), (byte) body.length});
        else {
          out.write(127);
          for (int shift = 56; shift >= 0; shift -= 8) out.write((int) ((long) body.length >> shift));
        }
        out.write(body);
        out.flush();
      }

      /** What the last thing heard was: 1 words, 2 bytes. */
      int kind;

      /** The next thing the app said, or null once it has hung up. A client's frames are masked. */
      String heard() throws IOException {
        int first = in.read();
        if (first == -1) return null;
        kind = first & 0x0f;
        int second = in.read();
        assertTrue("masked", (second & 0x80) != 0);
        long length = second & 0x7f;
        int more = length == 126 ? 2 : length == 127 ? 8 : 0;
        if (more > 0) length = 0;
        for (int i = 0; i < more; i++) length = length << 8 | in.read();
        byte[] mask = new byte[4];
        for (int i = 0; i < 4; i++) mask[i] = (byte) in.read();
        byte[] body = new byte[(int) length];
        for (int i = 0; i < body.length; i++) body[i] = (byte) (in.read() ^ mask[i % 4]);
        return new String(body, StandardCharsets.UTF_8);
      }
    }
  }

  /** A certificate for "localhost" alone, trusted by this JVM: made with its own keytool. */
  private static final class Certificate {
    static void make() throws Exception {
      File store = File.createTempFile("frame14", ".p12");
      assertTrue(store.delete());
      store.deleteOnExit();
      Process keytool =
          new ProcessBuilder(
                  System.getProperty("java.home") + "/bin/keytool", "-genkeypair", "-alias", "x",
                  "-keyalg", "EC", "-dname", "CN=localhost", "-ext", "SAN=dns:localhost",
                  "-storetype", "PKCS12", "-storepass", "secret", "-keystore", store.getPath())
              .redirectErrorStream(true)
              .start();
      assertEquals(0, keytool.waitFor());
      for (String kind : new String[] {"keyStore", "trustStore"}) {
        System.setProperty("javax.net.ssl." + kind, store.getPath());
        System.setProperty("javax.net.ssl." + kind + "Password", "secret");
      }
    }
  }

  private interface Work {
    void run() throws Exception;
  }

  private static void thread(Work work) {
    Thread thread =
        new Thread(
            () -> {
              try {
                work.run();
              } catch (Exception e) {
                // The other end went away: the test says whether that was right.
              }
            });
    thread.setDaemon(true);
    thread.start();
  }
}
