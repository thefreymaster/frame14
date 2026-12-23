package io.github.thefreymaster.frame14;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class AddressTest {
  @Test
  public void aHomeAddressIsHttpAndAnyOtherHttps() {
    assertEquals("http://192.168.1.10:4000", Address.tidy(" 192.168.1.10:4000 "));
    assertEquals("http://homeassistant.local:4000", Address.tidy("homeassistant.local:4000"));
    assertEquals("http://homeassistant:4000", Address.tidy("homeassistant:4000"));
    assertEquals("https://frame.example.com", Address.tidy("frame.example.com"));
    assertEquals("https://frame.example.com:8443", Address.tidy("Frame.Example.com:8443"));
  }

  @Test
  public void whatWasTypedInFullIsKeptButForThePath() {
    assertEquals("http://frame.example.com", Address.tidy("http://frame.example.com"));
    assertEquals("https://frame.example.com", Address.tidy("HTTPS://frame.example.com/home?x=1#y"));
    assertEquals("https://192.168.1.10", Address.tidy("https://192.168.1.10:443/"));
  }

  @Test
  public void whatIsNoAddressIsNone() {
    for (String typed :
        new String[] {
          null, "", "   ", "http://", "ftp://frame.example.com", "javascript://x/%0aalert(1)",
          "two words", "https://me:pw@frame.example.com", "frame.example.com:99999",
          "frame.example.com:0", "file:///etc/hosts"
        }) {
      assertNull(typed, Address.tidy(typed));
    }
  }

  @Test
  public void aPageIsFrame14sByItsWholeOrigin() {
    String home = "https://frame.example.com";
    assertTrue(Address.isAt("https://frame.example.com/lights", home));
    assertTrue(Address.isAt("https://FRAME.example.com:443/", home));
    assertFalse(Address.isAt("http://frame.example.com/", home));
    assertFalse(Address.isAt("https://frame.example.com:8443/", home));
    assertFalse(Address.isAt("https://frame.example.com.evil.net/", home));
    assertFalse(Address.isAt("https://evil.net/https://frame.example.com", home));
    assertFalse(Address.isAt("about:blank", home));
    assertFalse(Address.isAt(null, home));
    assertFalse(Address.isAt("not a url", null));
  }
}
