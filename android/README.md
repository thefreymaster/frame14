# Frame14 for Android

The wall tablet's own app: Frame14 on the whole screen, and the tablet's screen in Frame14's hands. It does what the add-on otherwise needs [Fully Kiosk Browser](https://www.fully-kiosk.com/) for.

- **Listening** for the wake word, also with the screen off; hearing it turns the screen on. It takes the microphone permission, and Frame14's own switch in Settings, under Voice. Outside the hours Frame14's schedule has the screen on, the screen goes dark again a minute after the talk is over, or five minutes after the last touch. With another app open on the lit screen it doesn't listen; and while it does listen, Android gives the sound to this app alone, so another one that listens all the time (the Home Assistant app's own wake word) hears nothing.
- **Screen on and off**, by Frame14's schedule, its Settings page, or Home Assistant. The app holds its own connection to the add-on, so an "on" arrives with the screen dark. Turning the screen off or on at the tablet shows in Frame14 as well. When only the charger coming or going has lit it, as happens on most tablets, the app turns it off again.
- **Brightness**, as Frame14 sets it: the slider, the dark hours, and _Adjust to the room_ from the tablet's light sensor. A screen coming on fades in from black.
- **Battery**: how full it is, and whether it is charging, told to Frame14 for Home Assistant.
- **Movement**: with the screen off, the front camera watches for somebody coming near and turns the screen on. Only during the hours Frame14's schedule has the screen on. The pictures are compared on the tablet and thrown away.
- **Home app**: the Home button and a restart come back to Frame14. If you like, the tablet can be locked to it.

It needs Android 14 or later, and the add-on on the same network. Nothing has to be set in the add-on.

## Installing it

Build the `.apk` first ([below](#building-it)). Then, from a computer with [adb](https://developer.android.com/tools/releases/platform-tools), and with the tablet's **Developer options → Wireless debugging** on:

```bash
adb pair <tablet>:<pairing port>      # the code is on the tablet; once per computer
adb connect <tablet>:<port>
adb install -r frame14-0.2.1.apk
```

An app installed this way is exempt from the developer verification Google is bringing to Android. Opening the `.apk` on the tablet itself works too, but Android then blocks two permissions until you allow them (below), and may refuse updates later.

## Setting it up

The app opens its settings the first time. Later, five taps in Frame14's top left corner open them.

1. **On your home network**: the add-on's own address, like `http://192.168.1.10:4000`.
2. **Its https address**, if Frame14 has one: the page opens from there instead. The mic button only gets the microphone on an https page; the wake word needs no https. If a sign-in is in front of it (Cloudflare Access, say), sign in once on the page. Use an emailed code: Google refuses to sign anyone in inside an app. Fill it in before you arrange Frame14: what the page keeps on the tablet belongs to its address.
3. **What Android has to allow**: tap each one. If Android says **Restricted setting**, open _App info_, tap ⋮, _Allow restricted settings_, and tap it again.
   - _Turning the screen off_ makes the app a device admin, with that one power.
   - _Coming back to the front_: with it, a screen that Frame14 turns on shows Frame14 again, even if another app was left open or Frame14 was swiped away. Android calls it displaying over other apps; the app draws over nothing.
   - _Home app_ is optional. Without it the Home button leads to the tablet's own home screen, and after a restart Frame14 has to be opened by hand.
4. **Screen**: walk past the tablet and watch the meter. What passes the mark wakes the screen; change the sensitivity until it is right. Then try _Turn the screen off for five seconds_.

Set the tablet's own screen lock to _None_ if you don't want a PIN when you leave Frame14.

### Coming from Fully Kiosk Browser

- Stop or remove Fully, or the two will argue over the screen, and empty the add-on's `screen_entity` option. To go back to Fully, remove Frame14 first, for the same reason: it keeps hold of the screen whatever is open.
- What Frame14 keeps on the device itself stays behind in Fully's browser: Home's arrangement, favourite lights, the navigation's order. Set them up again in the app.

### Locking the tablet

_Lock the tablet to Frame14_ is Android's app pinning, which asks each time and can be left. For a lock nobody can leave, make the app the tablet's owner, on a tablet with no accounts on it:

```bash
adb shell dpm set-device-owner io.github.thefreymaster.frame14/.AdminReceiver
```

The settings then also have _Stop owning the tablet_; the app can't be removed before that.

## Building it

```bash
./build.sh test   # the tests, on this computer
./build.sh        # the app: out/frame14-<version>.apk
```

There is no Gradle and there are no libraries: the script calls the Android SDK's own tools. At the top it says what they need. The first build makes a signing key in `~/.config/frame14-android/`. **Back it up**: a tablet only takes an update signed with the key it was installed with, and without it the app has to be removed and set up again.

A new version raises `version` in `res/values/strings.xml` and `versionCode` in `AndroidManifest.xml`.

What isn't Android's is apart from what is, so that it can be tested on any computer: `Link` and `Ws` (the connection), `Voice` (listening, and the talk after the wake word), `ScreenKeeper` (what the screen should be doing), `Glide` (the fade), `Battery` (when to tell of it), `Sound`, `Motion` (whether something moved) and `Address`. The rest is Android's: `KioskService` runs all of it whatever is on the screen, `MainActivity` is Frame14's page, `HomeActivity` the way to it from the Home button, `Listening` and `Microphone` are the service's voice, `SetupActivity` the settings (`assets/setup.html`), and `Bridge` what the page finds as `window.fully`.
