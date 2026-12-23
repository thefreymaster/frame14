package io.github.thefreymaster.frame14;

import static org.junit.Assert.assertEquals;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.json.JSONObject;
import org.junit.Test;

public class ScreenKeeperTest {
  /** A tablet that does as it is told and writes it down. */
  private static final class Pretend implements ScreenKeeper.Tablet {
    final List<String> did = new ArrayList<>();
    ScreenKeeper keeper;
    boolean lit;
    boolean mayTurnOff = true;
    boolean wakes = true;
    long now = 1_000_000;
    String clock = "12:00";

    @Override
    public void wake() {
      did.add("wake");
      if (wakes) turn(true);
    }

    @Override
    public void front() {
      did.add("front");
    }

    @Override
    public boolean sleep() {
      did.add("sleep");
      if (mayTurnOff) turn(false);
      return mayTurnOff;
    }

    void turn(boolean on) {
      if (lit == on) return;
      lit = on;
      keeper.turned(on);
    }

    @Override
    public void brightness(int level) {
      did.add("brightness " + level);
    }

    @Override
    public void watch(boolean on) {
      did.add(on ? "watch" : "look away");
    }

    @Override
    public void tell(boolean on, String why) {
      did.add("tell " + (on ? "on" : "off") + ": " + why);
    }

    @Override
    public long uptime() {
      return now;
    }

    @Override
    public String clock() {
      return clock;
    }
  }

  private final Pretend tablet = new Pretend();

  private ScreenKeeper keeper(boolean lit, boolean wakeOnMotion) {
    tablet.lit = lit;
    tablet.keeper = new ScreenKeeper(tablet, lit, wakeOnMotion, null);
    return tablet.keeper;
  }

  private static JSONObject state(String on) {
    return new JSONObject(
        "{state:'" + on + "',schedule:{enabled:true,on:'06:00',off:'22:00'},brightness:128,"
            + "dark:{enabled:false,from:'21:00',to:'06:30'},auto:{enabled:true,min:0,max:255},lux:4}");
  }

  /** What the tablet did since the last time this was asked. */
  private void did(String... expected) {
    assertEquals(Arrays.asList(expected), new ArrayList<>(tablet.did));
    tablet.did.clear();
  }

  /** The camera's pictures, five a second, for `ms`. */
  private void pictures(ScreenKeeper keeper, boolean moving, long ms) {
    for (long t = 0; t < ms; t += 200) {
      tablet.now += 200;
      keeper.saw(moving, moving ? 0.126f : 0);
    }
  }

  @Test
  public void frame14TurnsTheScreenOffAndOnAndIsNotToldWhatItAskedFor() {
    ScreenKeeper keeper = keeper(true, false);
    keeper.command(false);
    did("sleep");
    keeper.command(true);
    did("wake");
    keeper.brightness(40);
    keeper.brightness(900);
    did("brightness 40", "brightness 255");
  }

  @Test
  public void thePowerButtonIsToldToFrame14() {
    ScreenKeeper keeper = keeper(true, false);
    keeper.linked();
    keeper.settings(state("on"));
    did("brightness 128");
    tablet.turn(false);
    did("tell off: at the tablet");
    keeper.settings(state("off"));
    tablet.turn(true);
    did("tell on: at the tablet");
  }

  @Test
  public void theChargerComingOrGoingLightsNothing() {
    ScreenKeeper keeper = keeper(true, false);
    keeper.charger();
    did();
    keeper.command(false);
    did("sleep");
    tablet.now += 60_000;
    keeper.charger();
    tablet.now += 400;
    tablet.turn(true);
    did("sleep");
    assertEquals(false, tablet.lit);
    tablet.mayTurnOff = false;
    tablet.now += 60_000;
    keeper.charger();
    tablet.turn(true);
    did("sleep", "tell on: not allowed to turn it off");
  }

  @Test
  public void aScreenLitForAReasonAsTheChargerMovesStaysOn() {
    ScreenKeeper keeper = keeper(true, true);
    keeper.command(false);
    keeper.charger();
    keeper.command(true);
    did("sleep", "watch", "wake", "look away");
    keeper.command(false);
    pictures(keeper, false, 15_000);
    keeper.charger();
    pictures(keeper, true, 200);
    did("sleep", "watch", "wake", "tell on: motion in 13 percent of the view", "look away");
    // The power button, once the charger has had its moment.
    keeper.command(false);
    tablet.now += 60_000;
    keeper.charger();
    tablet.now += 3_000;
    tablet.turn(true);
    did("sleep", "watch", "tell on: at the tablet", "look away");
  }

  @Test
  public void aScreenItMayNotTurnOffIsSaidToBeOn() {
    ScreenKeeper keeper = keeper(true, false);
    tablet.mayTurnOff = false;
    keeper.command(false);
    did("sleep", "tell on: not allowed to turn it off");
  }

  @Test
  public void movementTurnsTheScreenOnOnceTheRoomHasBeenQuiet() {
    ScreenKeeper keeper = keeper(true, true);
    keeper.command(false);
    did("sleep", "watch");
    // Whoever turned it off is still there, and walks away.
    pictures(keeper, true, 8_000);
    did();
    pictures(keeper, false, 9_000);
    pictures(keeper, true, 1_000);
    did();
    pictures(keeper, false, ScreenKeeper.QUIET_MS + 400);
    pictures(keeper, true, 200);
    did("wake", "tell on: motion in 13 percent of the view", "look away");
  }

  @Test
  public void aPictureStillOnItsWayAsTheScreenComesOnIsLeftAlone() {
    ScreenKeeper keeper = keeper(true, true);
    keeper.command(false);
    pictures(keeper, false, 15_000);
    keeper.command(true);
    did("sleep", "watch", "wake", "look away");
    pictures(keeper, true, 1_000);
    did();
  }

  @Test
  public void aWakeThatDidNotTakeIsTriedAgainAndThePowerButtonIsNotCalledMotion() {
    ScreenKeeper keeper = keeper(true, true);
    keeper.command(false);
    did("sleep", "watch");
    tablet.wakes = false;
    pictures(keeper, false, 15_000);
    pictures(keeper, true, 2_000);
    did("wake");
    pictures(keeper, false, 11_000);
    pictures(keeper, true, 200);
    did("wake");
    tablet.now += 60_000;
    tablet.turn(true);
    did("tell on: at the tablet", "look away");
  }

  @Test
  public void theCameraOnlyWatchesInTheSchedulesHours() {
    ScreenKeeper keeper = keeper(true, true);
    keeper.linked();
    tablet.clock = "21:59";
    keeper.settings(state("on"));
    did("brightness 128");
    keeper.command(false);
    did("sleep", "watch");
    tablet.clock = "22:00";
    keeper.tick();
    did("look away");
    tablet.clock = "03:00";
    keeper.tick();
    pictures(keeper, true, 5_000);
    did();
    tablet.clock = "06:00";
    keeper.tick();
    did("watch");
  }

  @Test
  public void theScheduleLastHeardHoldsBeforeTheLinkIsUp() {
    tablet.lit = false;
    tablet.clock = "03:00";
    tablet.keeper =
        new ScreenKeeper(
            tablet, false, true, new JSONObject("{enabled:true,on:'06:00',off:'22:00'}"));
    tablet.keeper.tick();
    did();
    tablet.clock = "06:00";
    tablet.keeper.tick();
    did("watch");
  }

  @Test
  public void aScheduleAcrossMidnightIsReadAsFrame14ReadsIt() {
    ScreenKeeper keeper = keeper(false, true);
    JSONObject night = state("off");
    night.put("schedule", new JSONObject("{enabled:true,on:'20:00',off:'02:00'}"));
    tablet.clock = "23:30";
    keeper.settings(night);
    did("watch");
    tablet.clock = "02:00";
    keeper.tick();
    did("look away");
    night.put("schedule", new JSONObject("{enabled:false,on:'20:00',off:'02:00'}"));
    keeper.settings(night);
    did("watch");
  }

  @Test
  public void movementIsLeftAloneWhenItIsTurnedOff() {
    ScreenKeeper keeper = keeper(true, false);
    keeper.command(false);
    did("sleep");
    pictures(keeper, false, 15_000);
    pictures(keeper, true, 2_000);
    did();
    keeper.setWakeOnMotion(true);
    did("watch");
    keeper.setWakeOnMotion(false);
    did("look away");
  }

  @Test
  public void aRestartedFrame14DoesNotLightTheRoom() {
    ScreenKeeper keeper = keeper(true, false);
    keeper.linked();
    keeper.settings(state("on"));
    keeper.command(false);
    did("brightness 128", "sleep");
    // An update in the night: the link drops, and the new one has every screen on.
    keeper.linked();
    keeper.settings(state("on"));
    did("brightness 128", "tell off: reconnected");
  }

  @Test
  public void anOffMissedWhileTheLinkWasDownIsCarriedOut() {
    ScreenKeeper keeper = keeper(true, false);
    keeper.linked();
    keeper.settings(state("on"));
    keeper.linked();
    keeper.settings(state("off"));
    did("brightness 128", "brightness 128", "sleep");
  }

  @Test
  public void whatFrame14DidNotHearIsToldAgain() {
    ScreenKeeper keeper = keeper(false, false);
    keeper.linked();
    keeper.settings(state("off"));
    did("brightness 128");
    tablet.turn(true);
    did("tell on: at the tablet");
    keeper.untold();
    keeper.linked();
    keeper.settings(state("off"));
    did("brightness 128", "tell on: reconnected");
  }

  @Test
  public void theLevelForNowComesWithTheLink() {
    ScreenKeeper keeper = keeper(true, false);
    JSONObject state = state("on");
    state.put("dark", new JSONObject("{enabled:true,from:'21:00',to:'06:30'}"));
    tablet.clock = "23:00";
    keeper.linked();
    keeper.settings(state);
    did("brightness 0");
    tablet.clock = "12:00";
    keeper.linked();
    keeper.settings(state);
    did("brightness 128");
    // Later news of the settings is no command: the level comes on its own.
    keeper.settings(state);
    did();
    keeper.linked();
    keeper.settings(state.put("brightness", JSONObject.NULL));
    did();
  }

  @Test
  public void aStateThatIsNoneIsIgnored() {
    ScreenKeeper keeper = keeper(true, true);
    keeper.linked();
    keeper.settings(new JSONObject("{state:'dim'}"));
    keeper.settings(new JSONObject());
    did();
  }

  // ---- The wake word

  /** A dark screen, Frame14's hours 06:00 to 22:00, at `clock`. */
  private ScreenKeeper dark(String clock) {
    ScreenKeeper keeper = keeper(false, false);
    keeper.linked();
    keeper.settings(state("off"));
    tablet.clock = clock;
    tablet.did.clear();
    return keeper;
  }

  private void later(ScreenKeeper keeper, long ms) {
    tablet.now += ms;
    keeper.tick();
  }

  @Test
  public void theWordLightsADarkScreenAndBringsFrame14ToTheFront() {
    ScreenKeeper keeper = dark("12:00");
    keeper.heard();
    did("wake", "tell on: voice", "front");
    keeper.talked();
    later(keeper, 600_000);
    did();
    // And a lit one is let be.
    keeper.heard();
    did();
  }

  @Test
  public void outOfHoursTheScreenGoesDarkAgainAMinuteAfterTheTalk() {
    ScreenKeeper keeper = dark("23:00");
    keeper.heard();
    // Frame14 passes the app's own "on" to every screen.
    keeper.command(true);
    tablet.did.clear();
    later(keeper, 600_000);
    did();
    keeper.talked();
    later(keeper, 59_000);
    did();
    later(keeper, 1_000);
    did("sleep", "tell off: voice over");
    later(keeper, 600_000);
    did();
  }

  @Test
  public void moreTalkStartsTheMinuteOver() {
    ScreenKeeper keeper = dark("23:00");
    keeper.heard();
    keeper.talked();
    later(keeper, 50_000);
    keeper.heard();
    tablet.did.clear();
    later(keeper, 30_000);
    did();
    keeper.talked();
    later(keeper, 59_000);
    did();
    later(keeper, 1_000);
    did("sleep", "tell off: voice over");
  }

  @Test
  public void aTouchKeepsABorrowedScreenOnFiveMinutesMore() {
    ScreenKeeper keeper = dark("23:00");
    keeper.heard();
    // Tapped away in the middle of the talk.
    keeper.touched();
    keeper.talked();
    tablet.did.clear();
    later(keeper, 299_000);
    did();
    keeper.touched();
    later(keeper, 299_000);
    did();
    later(keeper, 1_000);
    did("sleep", "tell off: voice over");
    // Touched long before the talk is over, it still has its minute.
    keeper.heard();
    keeper.touched();
    later(keeper, 600_000);
    keeper.talked();
    tablet.did.clear();
    later(keeper, 59_000);
    did();
    later(keeper, 1_000);
    did("sleep", "tell off: voice over");
  }

  @Test
  public void aScreenFrame14OrAHandHasTurnedOnSinceStaysOn() {
    ScreenKeeper keeper = dark("23:00");
    keeper.heard();
    tablet.now += 6_000;
    keeper.command(true);
    keeper.talked();
    tablet.did.clear();
    later(keeper, 600_000);
    did();

    // Turned off and on by hand meanwhile: it is theirs as well.
    tablet.turn(false);
    keeper.heard();
    keeper.talked();
    tablet.turn(false);
    tablet.turn(true);
    tablet.did.clear();
    later(keeper, 600_000);
    did();
  }

  @Test
  public void withNoScheduleInForceTheScreenStaysOn() {
    ScreenKeeper keeper = keeper(false, false);
    tablet.clock = "03:00";
    keeper.heard();
    keeper.talked();
    tablet.did.clear();
    later(keeper, 600_000);
    did();

    ScreenKeeper off = dark("03:00");
    off.settings(new JSONObject("{state:'off',schedule:{enabled:false,on:'06:00',off:'22:00'}}"));
    off.heard();
    off.talked();
    tablet.did.clear();
    later(off, 600_000);
    did();
  }

  @Test
  public void aScreenWokenWithinTheHoursIsNotBorrowedThoughTheyEndMeanwhile() {
    ScreenKeeper keeper = dark("21:59");
    keeper.heard();
    keeper.talked();
    tablet.clock = "22:01";
    tablet.did.clear();
    later(keeper, 60_000);
    did();
  }

  @Test
  public void aBorrowedScreenItMayNotTurnOffIsLeftAsItIs() {
    ScreenKeeper keeper = dark("23:00");
    tablet.mayTurnOff = false;
    keeper.heard();
    keeper.talked();
    tablet.did.clear();
    later(keeper, 60_000);
    did("sleep");
  }
}
