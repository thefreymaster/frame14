<p align="center">
  <img src="frame14/icon.png" alt="" width="96" height="96">
</p>

# Home Assistant Add-on: Frame14

[![Version][version-shield]][releases]
[![Build][build-shield]][build]
[![Tests][tests-shield]][tests]
[![Release][publish-shield]][publish]
![Project Maintenance][maintenance-shield]
[![Home Assistant Add-on][addon-shield]][repository]

![Supports aarch64 Architecture][aarch64-shield]
![Supports amd64 Architecture][amd64-shield]

A home dashboard for a tablet on the wall — clock, weather, photos, lights, climate and energy at a glance — with your phone as its remote.

[![Add repository on my Home Assistant][repository-badge]][repository]

## About

Frame14 turns a wall-mounted tablet into the house's display and a phone into its remote. It runs as a Home Assistant add-on and follows Home Assistant's WebSocket API, so everything on screen is live.

- **Home** — weather, thermostats, energy, the calendar, the lights that are on, fans, the 3D printer and the robot vacuums as cards you can rearrange, resize and hide per device (press and hold). While Apple Music plays on a HomePod, the weather card shows the song and artist in a tag.
- **Clock and Photos** — an analog or digital clock, and an Immich album as a slideshow, through Home Assistant's Immich integration; a remote picks the photo the frames show.
- **Lights and Climate** — lights and switches grouped by room, under a card of scenes a tap runs; thermostats with a dial, mode and fan controls.
- **Energy** — the power flow now, today's solar curve, month and year history, and the draw per circuit; Home's Energy card opens the same views in a drawer.
- **Weather** — conditions and advisories, the moon's phase, hourly and daily forecasts, the radar.
- **Printer, Vacuum, Cameras, Calendar** — a Bambu Lab printer with its camera and job, Roborock vacuums with their maps, every camera live — and full screen, with its room's lights at hand; two fingers zoom the picture — and a two-week agenda.
- **Unraid** — with Home Assistant's Unraid integration, the server's CPU, memory and temperature, and the status of every Docker container and VM. Read only. Found in Home Assistant; nothing to configure.
- **Severe weather alerts** — US only, and off until turned on: while the National Weather Service has a severe or extreme warning or watch for your home, Home shows it across the top, and a tap opens it in full.
- **Stocks** — the prices of the tickers you list, from [Finnhub](https://finnhub.io) with a free API key: trade by trade while the market is open, with the day's change and range; a tap on a ticker opens its company, key numbers, analysts' ratings and news. No Home Assistant integration needed.
- **Chat** — type to the assistant the mic talks to, the conversation agent of your Assist pipeline (a local model, say), and read its reply as it is written; a follow-up goes on with the conversation. From the chat button in the header on any page, or its own page. Nothing to configure.
- **Speed test** — how fast the device in your hand, or on the wall, reaches the add-on: ping, download and upload over the Wi-Fi and LAN (or the tunnel from outside), measured on demand. Nothing to configure.
- **Wake word** — a device turned on to listen (Settings › Device › Voice, with **Advanced** on) answers the pipeline's wake word, "Hey Jarvis" say, as it answers a tap on the mic: its microphone stays open while the page is on the screen — on a tablet that runs the [Frame14 app](android/README.md), with the screen off as well — and Home Assistant's wake word engine listens to it. Off until turned on, one device at a time — the kitchen's frame, not every phone.
- **Opens at once** — the app keeps its page, its code and the last look of Home on the device. A launch shows Home as you left it straight away, before the app has loaded, and the app takes its place a moment later with the house as it is now; a light or a navigation entry tapped on that first screen already works. Nothing to configure.
- **And more** — a Plex movie takes over the frames as its poster; a tracked team's game day gets a scoreboard; a doorbell card pops up when someone is at the door; the mic runs an Assist pipeline.
- **An app for the wall tablet** — an Android app that holds Frame14 on the whole screen, turns the screen on and off for it, wakes it when the front camera sees movement or somebody says the wake word, and tells Home Assistant how full the tablet's battery is. See [android/README.md](android/README.md).
- **Frame or remote** — each device is a frame (the tablet) or a remote (a phone), with its own navigation; Home Assistant automations can switch the frames' view on motion. Every header has the mic and a chat button beside it; a remote's has a button that refreshes the frames and a switch for their screen; every header has a switch between bright and dark, and a pair of turning arrows while an update of the add-on is being installed. Installable as a PWA.

## Installation

Frame14 needs Home Assistant 2026.3 or newer — the oldest it is written against: the Vacuum page cleans a room with Home Assistant's `vacuum.clean_area` action, new in 2026.3 — and a 64-bit system, `aarch64` or `amd64`.

1. Add this repository to your Home Assistant instance with the My button above, or by hand: **Settings → Add-ons → Add-on Store → ⋮ → Repositories**, and add

   ```
   https://github.com/thefreymaster/frame14
   ```

2. Open the add-on and click **Install**.

   [![Open this add-on in your Home Assistant instance.][addon-badge]][addon]

3. On the **Configuration** tab, fill in the options below — at least `ha_token` and `web_ui_url`, and the entities you want on screen. A new install starts with every entity option empty, so nothing of the house is on screen until you add it. Everything else is optional: a feature whose options are empty is left out — its nav entry, its Home card, its page and the remote's view of it (no albums, no Photos pages; no thermostats, no Climate).
4. Turn on **Start on boot** and **Watchdog** (the Supervisor then restarts the add-on if it stops answering), then **Start** the add-on.
5. Open the dashboard at `http://<home-assistant>:4000` on the tablet and on your phone (**Open Web UI** and the sidebar entry go there too). Every new device starts as a remote, with Settings kept to that device's own cards. To make the tablet a frame, turn on **Settings → Advanced** there (the last card) and pick **Use as frame**. Advanced also brings back the frames' Views and Display tabs, the Software, Navigation and Voice cards, the header's chat, refresh and power buttons, and the 3D printer card on Home. A device that was already a frame before 0.189.0 counts as Advanced and stays a frame.
6. On an iPhone or iPad, add it to the Home Screen to run it as an app: open the dashboard in Safari, give it a couple of seconds, then **Share → Add to Home Screen**. The app opens on its logo — a picture iOS takes as the icon is added and keeps as it was then, made for that device's screen and in the theme the dashboard is wearing in Safari at that moment. So choose the theme there first (**Settings → Device → Appearance**) if you want another than the one it opens with; an icon added before 0.187.0 has no such picture until it is added again, and a newly added app starts with its own settings.

## Configuration

Set in the add-on's **Configuration** tab (lists in YAML mode). Entity IDs are Home Assistant's.

A new install starts with nothing of anyone's house: every option is empty but `ha_url`, `port`, `web_ui_url` (a placeholder address to replace with your own) and `stock_tickers` (SPY, QQQ and DIA). The **Example** columns show the shape of a value, not what is filled in.

### Connection

| Option | Description | Default |
|---|---|---|
| `ha_url` | Home Assistant's address. The default works as it is; change it only if Home Assistant uses another port or serves https itself, to the address you open it at | `http://homeassistant:8123` |
| `ha_token` | A long-lived access token (Profile → Security). An administrator's: the Software card's *Check for updates* asks the Supervisor to reload the store | |
| `port` | The port the dashboard listens on | `4000` |
| `web_ui_url` | Where **Open Web UI** and the sidebar entry send the browser — the add-on's address as your devices reach it, e.g. `http://192.168.1.10:4000`. Ingress only redirects there | `http://192.0.2.10:4000`, a placeholder |
| `cloudflare_access_team` | Optional: if you reach Frame14 through [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/policies/access/), your Zero Trust team's name — `example` for `example.cloudflareaccess.com`, the address Access's sign-in page is on. Settings then says who is signed in (see [Security](#security)). Empty: nobody is named, and nothing else changes | |

### Photos, media and voice

| Option | Description | Example |
|---|---|---|
| `immich_album_ids` | Optional: the Immich albums the frames can play, by id (see below). The frames play one of them, picked on the Settings page or a remote's Photos page, the first until one is picked. Without any, the Photos pages, the remote's Photos view and the album picker are left out | |
| `plex_url` | Optional: the Plex server, by its `plex.direct` hostname, for full-resolution marquee posters | |
| `plex_token` | Optional: the Plex token | |
| `media_player_entity` | The marquee's Plex player: its poster fills the frames while a movie plays | `media_player.plex_plex_for_apple_tv_apple_tv` |
| `music_player_entity` | Optional: Music Assistant's player for a HomePod; Home shows the song and artist in a tag in its weather card while Apple Music plays on it. Empty: no tag | `media_player.dining_room` |
| `assist_pipeline_id` | Optional: the Assist pipeline the mic, the wake word and the Chat page run; empty uses Home Assistant's preferred one. The wake word is the pipeline's own, set in Home Assistant's Voice assistants settings | |
| `assist_speaker` | Optional: a `media_player` that also speaks the reply | |

The photos come through **Home Assistant's Immich integration** (Settings → Devices & services → Add integration → Immich), signed in with `ha_token`: the add-on has no Immich address or key of its own. An album's id is the last part of its address in Immich (`…/albums/<id>`). Home Assistant lists up to 2,000 photos of an album, newest first; videos are left out. `ha_url` has to be Home Assistant's own address, as it is by default, because the pictures come from Home Assistant's `/immich` path rather than its API.

### Weather

| Option | Description | Example |
|---|---|---|
| `weather_entity` | Current conditions | `weather.systems_weatherkit` |
| `weather_forecast_entity` | Hourly and daily forecasts | `weather.systems_weatherkit` |
| `weather_temperature_entity` | An outdoor temperature sensor with long-term statistics, for the solar history's daily readout | `sensor.weatherkit_temperature` |
| `internet_entity` | Optional: a binary sensor that's `on` while the internet is up, such as one from Home Assistant's Ping integration. The Home weather card shows an Offline alert while it's off | `binary_sensor.1_1_1_1` |

Without `weather_entity` the Weather page and the Home weather and radar cards are left out; the frame's first card keeps the date and the clock.

### Lights, climate and fans

| Option | Description | Example |
|---|---|---|
| `light_entities` | Lights and switches to control | see below |
| `light_areas` | Rooms (Home Assistant areas, by name or id) whose lights are all included | see below |
| `climate_entities` | Thermostats | see below |
| `climate_names` | Optional labels for thermostats, by entity ID (otherwise the entity's name) | see below |
| `fan_entities` | Fans, on the Home page's Fans card | `- fan.living_room_ceiling_fan` |
| `light_all_off_exclude` | Optional: lights and switches the **All off** buttons leave on — a night light, say | `- light.kids_night_light` |
| `scene_entities` | Optional: scenes, scripts and automations to run from the Lights page's **Scenes** card, in the order listed | `- scene.movie_night` |

Each left empty takes its page and Home card out: no lights, light areas or scenes, no Lights; no thermostats, no Climate; no fans, no Fans card.

### Energy

| Option | Description | Example |
|---|---|---|
| `energy_current_production` | Live solar production | `sensor.envoy_xxx_current_power_production` |
| `energy_current_consumption` | Live consumption | `sensor.envoy_xxx_current_power_consumption` |
| `energy_production_today` | Today's production total. Needed unless both lifetime meters are set | `sensor.envoy_xxx_energy_production_today` |
| `energy_consumption_today` | Today's consumption total. Needed unless both lifetime meters are set | `sensor.envoy_xxx_energy_consumption_today` |
| `energy_lifetime_production` | The lifetime production meter. With both lifetime meters set, today's total is taken from them, which is steadier than an inverter's own "today" sensor. They can stand in for today's pair once Home Assistant has a day of their history | `sensor.envoy_xxx_lifetime_energy_production` |
| `energy_lifetime_consumption` | The lifetime consumption meter. Set both or neither | `sensor.envoy_xxx_lifetime_energy_consumption` |
| `circuit_main_entity` | The whole-house power sensor, for the Circuits tab | `sensor.vueenergymonitor_power_minute_average` |
| `circuit_balance_entity` | Optional: the unmonitored balance | `sensor.balance_power_minute_average` |
| `circuit_entities` | The circuits, a `name` and a `power` sensor each | see below |

The solar views — the Home Energy card, and the Energy page's Now card and Solar tab — need both power-now sensors (`energy_current_production` and `energy_current_consumption`) and a pair of totals: today's two, or the two lifetime meters. Without them they are left out, as the Circuits tab is without `circuit_entities`. With neither, there's no Energy page.

### Devices and cameras

| Option | Description | Example |
|---|---|---|
| `vacuum_entities` | Robot vacuums (Roborock). To clean one room, match the vacuum's rooms to areas in its entity settings in Home Assistant (its "Clean area" action, 2026.3): the Vacuum page then has a Room dropdown | `- vacuum.roborock_q5_pro` |
| `printer_status_entity` | Optional: the 3D printer's status sensor — ha-bambulab's `sensor.xxx_print_status` or Bambuddy's `sensor.xxx_status`; the other printer sensors are derived from it | `sensor.a1_xxx_print_status` |
| `team_tracker_entities` | TeamTracker sensors; a tracked team's game day gets the scoreboard | `- sensor.teamtracker_fsu` |
| `person_entity` | Optional: a binary sensor whose `on` pops up the doorbell card | `binary_sensor.front_porch_person_detected` |
| `camera_entity` | The doorbell card's camera | `camera.front_porch_high` |
| `camera_entities` | The Cameras page's cameras; the doorbell's when empty. A camera's full screen carries the lights of its Home Assistant area | `- camera.front_porch_rtsp` |
| `calendar_exclude` | Optional: calendars to leave off the Home card and the Calendar page | `- calendar.radarr` |

A printer, vacuums or TeamTracker sensors left empty take out their page and Home card; the Cameras page is there with a camera, the printer or a vacuum's map.

### Severe weather alerts

| Option | Description | Example |
|---|---|---|
| `weather_alerts` | `true` to show an alert across the top of Home while the US National Weather Service has a `Severe` or `Extreme` one for your home. US only. Sends the home's location to weather.gov. Off by default | `true` |

The add-on asks `api.weather.gov` once a minute, for the latitude and longitude Home Assistant has, rounded to three decimals. No key or account is needed. Advisories and statements are left out. An alert goes at its end, even while the service can't be reached. Don't rely on it in place of a weather radio or your phone's emergency alerts.

### Stocks

| Option | Description | Example |
|---|---|---|
| `stock_tickers` | The Stocks page's tickers, in the order you want them: US stocks and ETFs as Finnhub writes them, up to 50. Anything that isn't a ticker is left out (and said so in the add-on's log). Starts as SPY, QQQ and DIA | `- SPY` |
| `finnhub_api_key` | A [Finnhub](https://finnhub.io/register) API key; the free one is enough. Empty: no Stocks page | |

The add-on asks Finnhub itself, only while a page is showing Stocks: its live trades stream sets the prices during the regular session (9:30–16:00 New York), and its quotes give the previous close, the day's range and the price outside those hours. If the stream can't be reached, the quotes are asked for every few seconds and the page says Delayed. A free key has one live stream at a time, so give the add-on a key of its own (a second free key for local development). Indexes such as `^GSPC` aren't on Finnhub's free tier: SPY, QQQ and DIA follow the S&P 500, the Nasdaq-100 and the Dow.

A tap on a ticker's card opens its drawer — from the right on a desktop, from the bottom on a phone and the frame: today's figures, still live, then what Finnhub's free plan has of it — the company (logo, industry, exchange, market value), key numbers (the 52-week range, P/E, earnings per share, dividend yield, beta, average volume), the analysts' ratings and the week's headlines. A part Finnhub has nothing for is left out: an ETF has no company profile and no analysts. The first opening of a ticker takes a few seconds (four more questions to Finnhub, a little over a second apart on the free plan); the answers are then kept in the add-on's memory — the company and ratings a day, the key numbers six hours, the news fifteen minutes. A headline opens its article in a new tab on a phone or a desktop; on the frame headlines are text, so a tap can't take the wall away from the dashboard. There is no chart of the day: Finnhub's price history is a paid plan's.

### The frames' motion wake-up

| Option | Description | Example |
|---|---|---|
| `motion_entity` | Optional: a motion sensor that, turning on, puts the frames back on the view they were last sent to | `binary_sensor.kitchen_motion_sensor_motion` |
| `route_entity` | Optional: an `input_select` that keeps that view through a restart of the add-on, whose options are the view names (`home`, `clock`, `photos`, …). A view that isn't one of its options isn't kept — add `stocks`, `energy` and so on for the ones motion should bring back. Empty: the add-on remembers the view itself, until it restarts | `input_select.frame14_route` |

### The frames' screen

| Option | Description | Example |
|---|---|---|
| `screen_entity` | Optional: the [Fully Kiosk integration](https://www.home-assistant.io/integrations/fully_kiosk/)'s **Screen** switch for the frame. With its screen off, Fully pauses the page, so the page alone can't turn the screen back on. Not needed for a tablet that runs the [Frame14 app](android/README.md), which hears the add-on with its screen off. With this set, the add-on turns the screen on and off through the switch as well, and the header's power button and the Screen card show the screen as the switch reports it — one that woke or went dark by itself included (0.185.0). Empty: the page alone, as before | `switch.kitchen_frame14_screen` |

### Examples

**`light_entities`:**

```yaml
- light.living_room
- light.kitchen_main_lights
- switch.sonoff_1001816bdb
- light.front_yard
```

**`light_areas`** (every light in these rooms is included, no need to list them; `light_entities` still adds lights and switches elsewhere):

```yaml
- Living Room
- Kitchen
- Outside
```

The Lights page groups the lights by room — the areas they (or their devices) are assigned to in Home Assistant, the listed rooms first in that order. A light in no area shows under "Other lights". Lights disabled or hidden in Home Assistant, and config or diagnostic entities such as a plug's indicator LED, are not imported from a room.

The **Scenes** card at the top of the Lights page has a button for each entity in `scene_entities`: a scene or a script is turned on, an automation's actions are run (whatever its conditions say, as Home Assistant's "Run actions" does). The buttons take their names and icons from Home Assistant — set an icon on the scene, script or automation there to change one.

Light names and icons are derived from entity IDs — `light.kitchen_main_lights` becomes "Kitchen Main Lights" — until Home Assistant's own names arrive.

**`climate_entities`:**

```yaml
- climate.samsung_airconditioner_1
- climate.samsung_airconditioner_2
- climate.samsung_airconditioner_3rd_flr
```

**`climate_names`** (a thermostat without an entry shows its Home Assistant name; either is shown without the word AC, as the card says Climate already):

```yaml
- entity: climate.samsung_airconditioner_1
  name: 1st Floor AC
- entity: climate.samsung_airconditioner_2
  name: 2nd Floor AC
```

**`immich_album_ids`:**

```yaml
- faa8658c-4cc3-47b8-b912-6a713d7ed902
- e38508c9-f876-4afb-a248-caca8efb0766
```

**`circuit_entities`:**

```yaml
- name: Heat Pump 1
  power: sensor.ac1_power_minute_average
- name: Kitchen
  power: sensor.ac3_power_minute_average
```

## The pages

| Path | Description |
|---|---|
| `/` | Redirects to `/home` |
| `/home` | Overview: weather (with the moon's phase), climate, energy (a tap opens the Energy page's views in a drawer), calendar, the lights that are on, printer, vacuum, fans; cards rearrange per device (press and hold) |
| `/clock` | Analog or digital clock (tap to switch); frame-only nav item |
| `/lights` | Light and switch controls, grouped by room |
| `/climate` | The thermostats: dial, mode and fan controls |
| `/energy` | Power flow now — whether the house is importing or exporting in the card's header — with Solar (today, month and year history) and Circuits (per-circuit draw) as tabs; `/solar` and `/power` redirect here |
| `/printer` | The 3D printer: camera, job progress and controls, temperatures; two fingers zoom the camera's picture; off by default in a remote's nav |
| `/vacuum` | The robot vacuums: state, controls — Clean everywhere or in one room, picked from the rooms Home Assistant matches to areas, by floor —, map, wear parts; off by default in a remote's nav |
| `/cameras` | Every camera live (stills when the stream won't start) — each goes full screen, with the lights of its room as buttons in the header — the printer's camera (full screen with its chamber light) and the vacuum maps; two fingers zoom a camera's picture; off by default in a remote's nav |
| `/photos` | The album's photos as a slideshow; frame-only nav item, while `immich_album_ids` has an album |
| `/album` | A remote's Photos: the album as a grid, tap a photo to show it on the frames; while `immich_album_ids` has an album |
| `/weather` | Now (conditions + advisories from the forecast, and the moon's phase, worked out from the date), with Hourly, Daily and Radar as tabs; `/radar` redirects to the Radar tab |
| `/calendar` | The next two weeks across every Home Assistant calendar, a card per day |
| `/stocks` | The tickers in `stock_tickers`, a card each: the price — trade by trade during the market's regular hours, flashing green or red as it moves — the day's change, the day's range, the open and previous close, and whether the market is open; a tap on a card opens the ticker's drawer — its company, key numbers, analysts' ratings and news; while `finnhub_api_key` is set. Off by default in a remote's nav |
| `/chat` | A conversation in writing with the voice pipeline's assistant — the conversation agent the mic talks to, with what it can do in Home Assistant: its reply as it is written, a follow-up in the same conversation (Home Assistant forgets one after a few quiet minutes, and the page marks where it did), New chat, Stop and Try again. Kept on the device it was typed on: a frame's tap on it moves no other frame; off by default in a remote's nav |
| `/speedtest` | A speed test between this device and the add-on: ping and jitter, then download and upload for five seconds each, with the last result kept on the device. It measures the path to the add-on (Wi-Fi, LAN, a tunnel), not your internet connection. Each device's own page: a frame's tap on it moves no other frame; off by default in a remote's nav |
| `/seen/<id>` | What a camera saw when a notification went out: the still taken as it was sent, the automation's clip once it arrives (Clip / Photo to switch), the notification's words and Watch live; two fingers zoom the picture. Opened by tapping a notification that named a `camera`; no nav entry |
| `/timer` | Timer; frame-only nav item |
| `/marquee` | Plex now-playing poster art; auto-routed while a movie plays — a frame opened mid-movie goes there too |
| `/football` | Score bug + game detail for a tracked team; in the nav and auto-routed on game day — a frame opened mid-game goes there too |
| `/halloween` | Happy Halloween in neon over a hill of jack-o'-lanterns, a witch flying through now and then; in the nav and on a remote's Views card on Oct 30 and 31 only |
| `/blank` | Black screen (motion off) |
| `/control` | Settings + remote control: device mode, this device's navigation and notifications, software updates, the frames' screen and the hours it is on, and — behind Cloudflare Access with `cloudflare_access_team` set — who is signed in, each device under an alias if you give it one. The Display and Device tabs' cards start out folded to their headers: tap one to open it |

## Home Assistant automation (motion)

`frame14/ha-automation.yaml` is a reference automation: it calls `GET /api/change/:view` to switch the frames' view when motion is detected or times out. The add-on's own motion watcher also puts the frames back on the view they were last sent to when the `motion_entity` sensor trips — unless they are on a game, a movie poster or the Halloween page, which stay up until they end on their own. With no `route_entity` the add-on remembers that view itself, until it restarts; the helper keeps it through a restart.

The frames' screen can be turned off and on the same way, with `GET /api/screen/off` and `GET /api/screen/on`. An Android tablet can carry that out in two ways: the [Frame14 app](android/README.md) (0.191.0), made for it, which also wakes the screen when its front camera sees movement or somebody says the wake word, and needs nothing set in the add-on; or Fully Kiosk Browser, through Fully's JavaScript interface, over the frame's own connection to the add-on. In Fully, turn on **Enable JavaScript Interface** (Settings › Advanced Web Settings) and **Prevent Device from Sleep while Screen Off** (Settings › Power). With the screen off, though, Fully's web view pauses the page — Fully's own documentation: "you likely can't keep your website 'alive' once the screen is off" — so a page whose screen is dark may never hear `on`. Set `screen_entity` to the Fully Kiosk integration's Screen switch and the add-on turns the screen through it too: Fully's Remote Admin, which keeps running while the page sleeps (0.185.0). Then, in `configuration.yaml`:

```yaml
rest_command:
  frame14_screen_on:
    url: "http://<YOUR_HA_ADDON_IP>:4000/api/screen/on"
  frame14_screen_off:
    url: "http://<YOUR_HA_ADDON_IP>:4000/api/screen/off"
  frame14_screen_brightness:
    url: "http://<YOUR_HA_ADDON_IP>:4000/api/screen/brightness/{{ level }}"
```

The brightness command takes a `level` from 0 to 255 (`action: rest_command.frame14_screen_brightness` with `data: { level: 120 }`).

A remote (a phone) and any other browser ignore the command. The Settings page's **Screen** card does the same by hand — a switch — and the power button, the last of the header's buttons, turns the screen off with a tap — on a frame, and on a remote, where it is a switch that turns the frames' screen back on too (dimmed while they're dark) and leaves the remote's own screen alone; the card also keeps a schedule, the hours the screen is on, which the add-on runs itself: the screen goes off and on at those times whether or not a remote is open, and the switch works in between. On a phone and on the frame itself (not on a desktop) the card also has a brightness slider, **Adjust to the room** — the frames set their brightness from the tablet's light sensor, between the dimmest and brightest levels of a range slider, the room's light as the frame last read it shown under the switch; the dark hours win while they last, and moving the brightness slider turns it off — and the dark hours, a range during which the screen is at its darkest, the slider's level back at its end; the add-on runs those too, and a screen woken during the dark hours comes up dark. `GET /api/screen` answers the state, the brightness, both pairs of hours, the room-light setting and the last reading; `PUT /api/screen/schedule` and `PUT /api/screen/dark` set the hours, `PUT /api/screen/auto` the room-light setting (`{ "enabled": true, "min": 25, "max": 255 }`).

### The wall tablet's battery

A tablet that runs the [Frame14 app](android/README.md) tells the add-on how its battery is, and the add-on tells Home Assistant over MQTT (0.191.0). With Home Assistant's [MQTT integration](https://www.home-assistant.io/integrations/mqtt/) set up, a device named **Frame14 tablet** appears by itself, with nothing to configure:

| Entity | |
|---|---|
| `sensor.frame14_tablet_battery` | How full it is, in percent |
| `binary_sensor.frame14_tablet_charging` | On while it charges |
| `binary_sensor.frame14_tablet_plugged_in` | On while it has power, charging or not |

They change as the tablet does, and turn `unavailable` 15 minutes after it was last heard from. So an automation that switches the charger's outlet by the battery, to keep the tablet between 25 and 75 percent say, can tell a tablet that has gone quiet from one that is fine, and leave the charger on.

### Show a page on Frame14 (by voice, or from any automation)

An automation or script can move the frames by firing the `frame14_view` event with the page's name — the part of its address after the slash: `home`, `photos`, `clock`, `weather`, or a page's tab, `weather/radar` (0.185.0). The add-on hears it over its own connection to Home Assistant, as it hears `frame14_notify`, so nothing goes in `configuration.yaml` and no address is written into Home Assistant:

```yaml
actions:
  - event: frame14_view
    event_data:
      view: photos
```

To let the voice assistant do it — "set the frame14 to home", "put the pictures on the frame14" — give it a script that fires the event, and expose the script to Assist (**Settings → Voice assistants → Expose**; a script isn't exposed until you do). An LLM conversation agent reads the script's description and its field's to decide when to call it and with which page, so say what the pages are called. Paste this into a new script's **Edit in YAML**, keeping the pages your install has:

```yaml
alias: Show a page on Frame14
description: >-
  Changes which page the Frame14 dashboard shows on the kitchen wall tablet
  (the frame). Use this whenever someone asks to set, switch, change, put or
  show the Frame14, the frame, or the kitchen display to or on a page, for
  example "set the frame14 to home", "set the frame14 to pictures" or "show
  the weather on the frame". This changes the page only; it does not turn the
  screen on or off.
icon: mdi:tablet-dashboard
mode: queued
max: 5
fields:
  page:
    name: Page
    description: >-
      The page to show. home is the main dashboard. photos is the pictures,
      the photo slideshow. clock is the clock. weather is the forecast.
      calendar is the agenda. lights is the lights. climate is the thermostats
      and air conditioners. energy is solar and power use. cameras is the
      security cameras. printer is the 3D printer. vacuum is the robot vacuum.
      stocks is the stock prices. unraid is the server.
    required: true
    example: photos
    selector:
      select:
        options:
          - { label: Home, value: home }
          - { label: Photos (pictures), value: photos }
          - { label: Clock, value: clock }
          - { label: Weather, value: weather }
          - { label: Calendar, value: calendar }
          - { label: Lights, value: lights }
          - { label: Climate (thermostats), value: climate }
          - { label: Energy (solar), value: energy }
          - { label: Cameras, value: cameras }
          - { label: 3D printer, value: printer }
          - { label: Vacuum, value: vacuum }
          - { label: Stocks, value: stocks }
          - { label: Unraid server, value: unraid }
sequence:
  - event: frame14_view
    event_data:
      view: "{{ page }}"
```

A page the add-on isn't set up for opens Home instead, as a visit to it would, and so does a name that is no page at all. The frames go there as they do for `GET /api/change/:view` — a phone or other remote stays where it is — and the page is remembered for the motion wake-up when it is one of `route_entity`'s options; one that isn't lasts until the kitchen next sees motion, when the frames go back to the remembered page. The add-on ignores a `view` that isn't a page's name (a dot, a query, an address). Like `frame14_notify`, hearing the event takes an administrator's `ha_token`.

## Notifications

A phone can get notifications from Home Assistant, even with Frame14 closed. On the phone, open Frame14 at its https address (Web Push needs https, so the local `http://…:4000` address won't work), then turn on **Allow notifications** in Settings › Device and allow them when the browser asks. **Send a test** (with **Settings → Advanced** on) checks one arrives. On an iPhone or iPad, add Frame14 to the Home Screen first (Share › Add to Home Screen) and turn them on in that app: Apple allows notifications only for Home Screen apps.

An automation sends one by firing the `frame14_notify` event. It goes to every device that turned notifications on:

```yaml
actions:
  - event: frame14_notify
    event_data:
      title: "Washer finished"
      message: "Time to move the clothes to the dryer."
      tag: "appliance-washer"   # optional: a newer one with the same tag replaces it
      url: "/home"              # optional: the page a tap opens
```

The add-on hears the event over its own connection to Home Assistant, so nothing goes in `configuration.yaml`. Subscribing to an event of its own takes an administrator's `ha_token`, which the Software card already needs. The add-on makes its own push keys on first start and keeps them, with the devices' subscriptions, in its data folder.

### A camera's picture

A web notification can't carry a picture on a phone — an iPhone shows none, GIFs included — so Frame14 puts it one tap away (0.178.0). Name a `camera` and the add-on takes a still from it through Home Assistant as the notification goes out; tapping the notification opens a page with that still. To add a clip, record one after the notification, then fire `frame14_clip` with the same `tag` and the file's path under Home Assistant's media; the page swaps it in on its own:

```yaml
actions:
  - event: frame14_notify
    event_data:
      title: "Front Porch"
      message: "Someone's at the front door."
      tag: "front-porch-person"
      camera: camera.front_porch            # the still, and the page a tap opens
  - action: camera.record
    target:
      entity_id: camera.front_porch
    data:
      filename: /media/snapshots/front_porch.mp4
      duration: 5
      lookback: 5                          # the camera's stream must be preloaded for lookback
  - event: frame14_clip
    event_data:
      tag: "front-porch-person"
      media: /media/local/snapshots/front_porch.mp4   # a GIF, MP4 or WebM under /media/
```

The add-on fetches the clip with its token and keeps a copy, so the same filename can be written every time; a file Home Assistant says was written before the notification (a recording that didn't run) is left out. It keeps the newest 20 of these for a week.

## Security

Frame14 has no login of its own: anything that reaches its port can use it. Keep the port to the devices that use it, and reach it from outside through something that asks who you are, such as Cloudflare Access. What it does guard:

- **Your token stays on the add-on.** `ha_token` is used by the server and never sent to a browser.
- **Another website can't use it through your browser.** A browser's request from another site, or another app on the same domain, is refused, socket and routes alike (0.151.0). Home Assistant's `rest_command` calls still work.
- **It can say who is who, behind Cloudflare Access.** Access signs people in before a request ever reaches the add-on, and adds a signed token saying who they are. With `cloudflare_access_team` set, the add-on checks that token against your team's keys and Settings' **Account** card shows who is signed in and on what kind of device (0.168.0). A device can be given an alias there — "Office MacBook" for a row that could only say Mac — with the edit button at the row's end; the add-on keeps it, so every signed-in device shows the same one (0.173.0). Anyone Access signed in can set an alias on any row; nobody else can. This names people; it doesn't lock anything: a device on your own network isn't asked who it is, sees no Account card and no names, and works as before.
- **The Finnhub key stays on the add-on.** `finnhub_api_key` is used by the server alone, and the add-on asks Finnhub — the one outside service it calls for this — only for the tickers in `stock_tickers`, only while a page is showing Stocks; a page never names an address, and no ticker but one of those (0.179.0). What Finnhub sends for a ticker's drawer (0.180.0) is shown as text: the add-on passes on a headline's link only if it is `https`, and a logo only from Finnhub's own static hosts — which the browser loads directly, without saying which page asked.
- **Your location leaves the house only for weather alerts, and only if you turn them on.** With `weather_alerts` on, the add-on sends Home Assistant's latitude and longitude, rounded to three decimals, to the US National Weather Service (`api.weather.gov`) once a minute, naming no one (0.192.0). What comes back is shown as text, never as links. Off, the default, nothing is sent.
- **Notifications go only to browsers' push services.** A device's subscription is taken only when its address is Google's, Apple's, Mozilla's or Microsoft's push service, so the add-on never posts to an address a page chose (0.160.0). What is sent comes from Home Assistant's `frame14_notify` event, not from a request to the add-on.
- **A camera's picture comes only from Home Assistant.** A notification's `camera` must be a camera entity and a clip's `media` a path under Home Assistant's `/media/` view; the add-on fetches them with its token, keeps only pictures and videos, and serves them under ids of its own (0.178.0).
- **It only shows the albums you listed.** A photo is served only when it is in one of `immich_album_ids`, and the add-on fetches it from Home Assistant with its token (0.162.0).
- **The mic and the chat ask Home Assistant's assistant.** A spoken or typed question goes to the configured pipeline's conversation agent, which does what Home Assistant lets it — the entities exposed to Assist (Settings → Voice assistants → Expose), not only what the add-on's pages show. Whoever can reach the add-on can ask it, as anyone in the kitchen can speak to the mic (0.183.0: the chat).
- **A device listening for the wake word streams its microphone to Home Assistant** (0.184.0), all the while the page is on its screen — the Frame14 app on a wall tablet also while the screen is off (0.191.0) —, for Home Assistant's wake word engine to listen to — on your network, through the add-on, and nowhere else. The app keeps no sound and writes none down. Each device turns it on for itself in Settings, and it is off until then; three devices at most listen at once.
- **A tablet's battery is all it publishes.** Whoever reaches the add-on can say how a tablet's battery is (0.191.0), and the add-on passes that on over MQTT: a number, two yes-or-nos and the tablet's make and model, checked, under names of its own, for four tablets at most. A page can't publish anything.
- **It only controls what it shows.** Lights: the ones in `light_entities`, the lights of the rooms in `light_areas`, and the printer's chamber light (0.156.0). Switches: the ones in `light_entities` and the chamber light (0.151.0). Fans and thermostats: the ones in `fan_entities` and `climate_entities` (0.156.0). Scenes, scripts and automations: the ones in `scene_entities`, and only run — never switched off or changed (0.165.0). The vacuum and printer controls are held to the configured devices — a room to clean to the areas Home Assistant matches to that vacuum's rooms (0.182.0) — and a spoken reply plays only on `assist_speaker`. A call for anything else in Home Assistant is refused.

## Changelog & releases

Every version is on the [Releases][releases] page with its notes, and in the add-on's **Changelog** tab in Home Assistant ([CHANGELOG.md](frame14/CHANGELOG.md)). The Release workflow publishes a version the moment its bump lands on `main`; the add-on store picks it up on its next check, or at once from **Check for updates** on the dashboard's Software card.

## Versioning

From 1.0.0 the version is [semantic](https://semver.org): you can tell from the number what an update asks of you.

- **Major** (2.0.0) — something you set up may need your hands: an option renamed or removed, a page or an `/api` route removed, or a newer Home Assistant required.
- **Minor** (1.1.0) — something new: a page, a card, an option you can leave as it is.
- **Patch** (1.0.1) — a fix.

Before 1.0.0 anything could change in a minor version.

## Local development

```bash
cd frame14
npm install
```

Copy `.env.example` to `.env` and fill in your values (for the Stocks page, `FINNHUB_API_KEY`: a second free key, not the add-on's, or the two take turns on Finnhub's live stream). `frame14.json` in `frame14/` holds the entity config outside the add-on (the options above, camel-cased; the motion, route and screen helpers are `motion`, `route` and `screen`, `immich_album_ids` is `albums`, and `stock_tickers` is `stocks`; `weather_alerts` is `WEATHER_ALERTS=true` in `.env`):

```json
{
  "lights": ["light.living_room", "light.kitchen_main_lights"],
  "weather": {
    "current": "weather.systems_weatherkit",
    "forecast": "weather.systems_weatherkit"
  },
  "climate": ["climate.1st_floor_ac"],
  "energy": {
    "currentProduction": "sensor.envoy_xxx_current_power_production",
    "currentConsumption": "sensor.envoy_xxx_current_power_consumption",
    "productionToday": "sensor.envoy_xxx_energy_production_today",
    "consumptionToday": "sensor.envoy_xxx_energy_consumption_today"
  }
}
```

Run both processes:

```bash
npm run dev      # Vite dev server on :3000, proxies /api to :4000
node index.js    # Express server on :4000
```

Build for production:

```bash
npm run build
```

Swagger UI: `http://localhost:4000/api/docs`

### Tests

Unit tests run with [Vitest](https://vitest.dev) and the end-to-end tests with [Playwright](https://playwright.dev), against a stub Home Assistant that ships with the repository (`tests/stub/stub-ha.mjs`), so neither needs a real Home Assistant. Both run on every pull request and every push to `main`.

### Contributing

Changes land through pull requests against `main`: branch, push, open a pull request, and merge once **Lint and build**, **Unit tests** and **End-to-end tests** are green. A user-visible change bumps `version` in `frame14/config.yaml` and adds its section to `frame14/CHANGELOG.md`; merging it publishes the release.

```bash
npm test                              # the unit tests: the client's libs and components, the server's routes and socket
npm run test:watch                    # the same, re-run as files change
npm run build && npm run test:e2e     # the end-to-end tests: the built app in a desktop and a phone browser
npx playwright install chromium       # once, for the browser the end-to-end tests drive
```

## Authors & contributors

The original setup of this repository is by [Evan Freymiller][thefreymaster].

## License

Frame14 is released under the [MIT License](LICENSE).

[releases]: https://github.com/thefreymaster/frame14/releases
[version-shield]: https://img.shields.io/github/v/release/thefreymaster/frame14?label=version
[build]: https://github.com/thefreymaster/frame14/actions/workflows/build.yml
[build-shield]: https://img.shields.io/github/actions/workflow/status/thefreymaster/frame14/build.yml?branch=main&label=build
[tests]: https://github.com/thefreymaster/frame14/actions/workflows/test.yml
[tests-shield]: https://img.shields.io/github/actions/workflow/status/thefreymaster/frame14/test.yml?branch=main&label=tests
[publish]: https://github.com/thefreymaster/frame14/actions/workflows/release.yml
[publish-shield]: https://img.shields.io/github/actions/workflow/status/thefreymaster/frame14/release.yml?branch=main&label=release
[maintenance-shield]: https://img.shields.io/maintenance/yes/2026.svg
[addon-shield]: https://img.shields.io/badge/Home%20Assistant-add--on-41BDF5?logo=homeassistant&logoColor=white
[aarch64-shield]: https://img.shields.io/badge/aarch64-yes-green.svg
[amd64-shield]: https://img.shields.io/badge/amd64-yes-green.svg
[repository]: https://my.home-assistant.io/redirect/supervisor_add_addon_repository/?repository_url=https%3A%2F%2Fgithub.com%2Fthefreymaster%2Fframe14
[repository-badge]: https://my.home-assistant.io/badges/supervisor_add_addon_repository.svg
[addon]: https://my.home-assistant.io/redirect/supervisor_addon/?addon=a49505b0_frame14&repository_url=https%3A%2F%2Fgithub.com%2Fthefreymaster%2Fframe14
[addon-badge]: https://my.home-assistant.io/badges/supervisor_addon.svg
[thefreymaster]: https://github.com/thefreymaster
