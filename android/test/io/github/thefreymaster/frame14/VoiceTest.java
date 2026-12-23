package io.github.thefreymaster.frame14;

import static org.junit.Assert.assertEquals;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONObject;
import org.junit.Test;

public class VoiceTest {
  /** A room that does as it is told and writes it down. */
  private static final class Pretend implements Voice.Room {
    final List<String> did = new ArrayList<>();
    long now = 1_000_000;
    int ask;

    @Override
    public void listen(int ask, boolean reset) {
      this.ask = ask;
      did.add(reset ? "listen afresh" : "listen");
    }

    @Override
    public void say(String event) {
      did.add(event.substring("assist:".length()));
    }

    @Override
    public void microphone(boolean open) {
      did.add(open ? "mic" : "mic off");
    }

    @Override
    public void sound(boolean out) {
      did.add(out ? "sound" : "quiet");
    }

    @Override
    public void page(JSONObject message) {
      String type = message.getString("type");
      if (type.equals("listening")) {
        String code = message.has("code") ? " " + message.getString("code") : "";
        String words = message.has("message") ? " (" + message.getString("message") + ")" : "";
        did.add("page " + message.getString("status") + code + words);
      } else if (type.equals("event")) {
        did.add("page " + message.getJSONObject("event").getString("type"));
      } else if (type.equals("error")) {
        did.add("page error " + message.getJSONObject("error").getString("code"));
      } else did.add("page " + type);
    }

    @Override
    public void heard() {
      did.add("heard");
    }

    @Override
    public void over() {
      did.add("over");
    }

    @Override
    public long uptime() {
      return now;
    }
  }

  private final Pretend room = new Pretend();
  private final Voice voice = new Voice(room);

  /** What was done since the last time this was asked. */
  private void did(String... expected) {
    assertEquals(Arrays.asList(expected), new ArrayList<>(room.did));
    room.did.clear();
  }

  private void forget() {
    room.did.clear();
  }

  /** Time going by, a tick a second. */
  private void pass(long ms) {
    for (long t = 0; t < ms; t += 1_000) {
      room.now += Math.min(1_000, ms - t);
      voice.tick();
    }
  }

  private void accept() {
    voice.answered(room.ask, true, "unknown", null);
  }

  private void word() {
    voice.wake(new JSONObject("{type:'heard'}"));
  }

  private void event(String type) {
    voice.event(new JSONObject().put("type", type));
  }

  private void ended(String code) {
    voice.wake(new JSONObject().put("type", "ended").put("code", code).put("message", "why"));
  }

  /** Wanted, linked, in a dark room, with the microphone open and the listening accepted. */
  private void listening() {
    voice.hear(true, true);
    voice.link(true);
    voice.want(true);
    voice.microphone(null);
    accept();
    forget();
  }

  private void withPage() {
    listening();
    voice.page(true);
    forget();
  }

  @Test
  public void itListensOnceItIsWantedLinkedAndMayHear() {
    voice.want(true);
    voice.hear(true, true);
    did();
    voice.link(true);
    did("mic");
    voice.microphone(null);
    did("listen afresh");
    accept();
    did("sound");
    voice.page(true);
    did("page listening");
    voice.page(false);
    did("listen_stop", "mic off", "quiet", "page off");
    voice.page(true);
    did("mic", "page starting");
  }

  @Test
  public void aLitScreenWithAnotherAppPausesItButNotAtOnce() {
    withPage();
    voice.hear(true, false);
    pass(2_000);
    did();
    pass(1_000);
    did("listen_stop", "mic off", "quiet", "page paused");
    voice.hear(true, true);
    did("mic", "page starting");
  }

  @Test
  public void withoutTheMicrophoneAllowedItSaysSo() {
    voice.hear(false, true);
    voice.link(true);
    voice.want(true);
    voice.page(true);
    did("page error denied");
  }

  @Test
  public void aDroppedLinkIsSaidAndItAsksAfreshWhenItIsBack() {
    withPage();
    voice.link(false);
    did("mic off", "quiet", "page error disconnected");
    voice.link(true);
    did("mic", "page starting");
  }

  @Test
  public void aRunThatRanItsCourseIsAskedForAgainAtOnceAndBusyAfterAMoment() {
    withPage();
    for (String code : new String[] {"wake-word-timeout", "timeout", "run-end"}) {
      ended(code);
      did("listen afresh", "quiet", "page starting");
      accept();
      did("sound", "page listening");
    }
    ended("busy");
    did("quiet", "page starting");
    pass(1_000);
    did();
    pass(1_000);
    did("listen afresh");
  }

  @Test
  public void troubleIsWaitedOutEverLongerUntilItHasListenedAgain() {
    withPage();
    ended("run-rejected");
    did("quiet", "page error run-rejected (why)");
    for (long wait : new long[] {2_000, 4_000, 8_000, 16_000, 32_000, 60_000, 60_000}) {
      pass(wait - 1_000);
      did();
      pass(1_000);
      did("listen afresh");
      // Accepted and refused at once, which is no listening to speak of.
      accept();
      forget();
      ended("run-rejected");
      forget();
    }
    pass(60_000);
    accept();
    pass(Voice.SETTLED_MS);
    forget();
    voice.answered(room.ask, false, "listeners", null);
    did();
    ended("listeners");
    did("quiet", "page error listeners (why)");
    pass(2_000);
    did("listen afresh");
  }

  @Test
  public void anAskNobodyAnswersIsGivenUpAndItsLateAnswerIgnored() {
    voice.hear(true, true);
    voice.link(true);
    voice.page(true);
    voice.microphone(null);
    int first = room.ask;
    forget();
    pass(Voice.ANSWER_MS);
    did("page error no-answer");
    pass(2_000);
    did("listen afresh");
    voice.answered(first, true, "unknown", null);
    did();
    voice.answered(room.ask, false, "ha-disconnected", null);
    did("page error ha-disconnected");
  }

  @Test
  public void acceptedAfterItWasNoLongerWantedItIsStopped() {
    voice.hear(true, true);
    voice.link(true);
    voice.want(true);
    voice.microphone(null);
    int ask = room.ask;
    voice.want(false);
    forget();
    voice.answered(ask, true, "unknown", null);
    did("listen_stop");
  }

  @Test
  public void aMicrophoneThatWontOpenOrStopsIsSaidAndTriedAgain() {
    voice.hear(true, true);
    voice.link(true);
    voice.page(true);
    forget();
    voice.microphone("no-device");
    did("mic off", "page error no-device");
    pass(2_000);
    did("mic");
    voice.microphone(null);
    accept();
    forget();
    voice.microphone("no-device");
    did("mic off", "listen_stop", "quiet", "page error no-device");
  }

  @Test
  public void aMicrophoneThatNeverAnswersIsGivenUp() {
    voice.hear(true, true);
    voice.link(true);
    voice.page(true);
    forget();
    pass(20_000);
    did("mic off", "page error no-device");
  }

  @Test
  public void aTurnIsPassedOnAndItListensAgainOnceThePageIsDoneWithIt() {
    withPage();
    word();
    did("page heard", "heard");
    event("stt-vad-start");
    event("intent-progress");
    event("stt-vad-end");
    did("page stt-vad-start", "page stt-vad-end", "quiet", "audio_end");
    event("intent-end");
    event("run-end");
    did("page intent-end", "page run-end");
    pass(20_000);
    did();
    voice.voiceOver();
    // Said again within five minutes, it is the same conversation.
    did("over", "listen", "page starting");
    accept();
    ended("run-end");
    forget();
    accept();
    pass(Voice.TALK_MS);
    ended("run-end");
    assertEquals("listen afresh", room.did.get(room.did.size() - 3));
  }

  @Test
  public void theSoundEndsAfterTwentySecondsIfTheSpeakingDoesNot() {
    withPage();
    word();
    forget();
    pass(19_000);
    did();
    pass(1_000);
    did("quiet", "audio_end");
    event("stt-vad-end");
    did("page stt-vad-end");
  }

  @Test
  public void withNoPageTheTurnIsOverTenSecondsAfterItsRunAndWithOneAfterNinety() {
    listening();
    word();
    event("run-end");
    forget();
    pass(9_000);
    did();
    pass(1_000);
    did("over", "listen afresh");
    accept();
    voice.page(true);
    word();
    event("run-end");
    forget();
    pass(89_000);
    did();
    pass(1_000);
    assertEquals("over", room.did.get(0));
  }

  @Test
  public void aPageDoneBeforeTheRunIsWaitsTenSecondsForItsEnd() {
    withPage();
    word();
    forget();
    voice.voiceOver();
    pass(9_000);
    did();
    pass(1_000);
    did("cancel", "quiet", "over", "listen afresh", "page starting");
  }

  @Test
  public void aTurnTappedAwayIsCancelledAtOnce() {
    withPage();
    word();
    forget();
    voice.cancel();
    did("cancel", "quiet", "over", "listen afresh", "page starting");
    voice.voiceOver();
    event("run-end");
    did();
  }

  @Test
  public void aRunWithNoEndIsGivenUp() {
    withPage();
    word();
    pass(149_000);
    forget();
    pass(1_000);
    did("cancel", "page error timeout");
  }

  @Test
  public void anErrorAndALostLinkEndTheRun() {
    withPage();
    word();
    forget();
    voice.error(new JSONObject("{code:'no-speech',message:'No speech detected'}"));
    did("page error no-speech", "quiet");
    voice.voiceOver();
    forget();
    accept();
    word();
    forget();
    voice.link(false);
    did("page error disconnected", "quiet", "mic off", "page error disconnected");
  }

  @Test
  public void turnedOffOrOutOfEarshotATurnIsStillHeardOut() {
    withPage();
    word();
    forget();
    voice.page(false);
    did("page off");
    event("stt-vad-end");
    did("page stt-vad-end", "quiet", "audio_end", "mic off");
    event("run-end");
    voice.voiceOver();
    did("page run-end", "over");
  }

  @Test
  public void aPageThatComesLateIsSentTheWholeTurnOnceAfterHowThingsAre() {
    listening();
    word();
    event("stt-vad-end");
    forget();
    voice.page(true);
    did("page listening", "page heard", "page stt-vad-end");
    voice.page(true);
    did();
    voice.gone();
    event("run-end");
    did();
    voice.page(true);
    did("page listening", "page heard", "page stt-vad-end", "page run-end");
    voice.voiceOver();
    forget();
    voice.gone();
    voice.page(true);
    did("page starting");
  }

  @Test
  public void aWordHeardTooLateIsLetGo() {
    voice.link(true);
    word();
    did("cancel");
  }
}
