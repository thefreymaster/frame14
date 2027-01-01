# Frame14

Frame14 turns a wall-mounted tablet into your home's display and your phone into its remote: clock, weather, photos, lights, climate and energy at a glance. It follows Home Assistant's WebSocket API, so everything on screen is live.

## First setup

1. **Make a token.** In Home Assistant, open your profile, then **Security**, and create a long-lived access token. Use an administrator's: the Software card's *Check for updates* asks the Supervisor to reload the store. Paste it into `ha_token`. It stays on the add-on and is never sent to a browser.
2. **Check `ha_url`.** `http://homeassistant:8123` works as it is. Change it only if Home Assistant uses another port or serves https itself: set it to the address you open Home Assistant at, such as `https://home.example.com:8123`.
3. **Set `web_ui_url`** to the address your devices reach the add-on at, such as `http://192.168.1.10:4000`. **Open Web UI** and the sidebar entry send the browser there; the value it starts with is a placeholder.
4. **Add the entities you want on screen** (below). A new install starts with every entity option empty, and a feature whose options are empty is left out — its nav entry, its Home card, its page and a remote's view of it. Lists are easiest to edit in YAML mode.
5. Turn on **Start on boot** and **Watchdog** (the Supervisor then restarts the add-on if it stops answering), and **Start** the add-on.
6. **Open the dashboard** at `http://<home-assistant>:4000` (or your `port`) on the tablet and on your phone. Every new device starts as a remote. To make the tablet a frame, turn on **Settings → Advanced** on it (the last card) and pick **Use as frame**.
7. On an iPhone or iPad, open the dashboard in Safari, give it a couple of seconds, then **Share → Add to Home Screen** to run it as an app.

Frame14 needs Home Assistant 2026.3 or newer.

## Options

### Connection

- `ha_url` — Home Assistant's address. Default `http://homeassistant:8123`.
- `ha_token` — the long-lived access token.
- `port` — the port the dashboard listens on. Default `4000`.
- `web_ui_url` — where **Open Web UI** and the sidebar entry send the browser.
- `cloudflare_access_team` — optional. If you reach Frame14 through Cloudflare Access, your Zero Trust team's name (`example` for `example.cloudflareaccess.com`). Settings then says who is signed in. Empty, nobody is named and nothing else changes.

### Photos, media and voice

- `immich_album_ids` — optional: the Immich albums the frames can play, by id — the last part of an album's address in Immich (`…/albums/<id>`). The photos come through Home Assistant's Immich integration, signed in with `ha_token`. Without any, there are no Photos pages.
- `plex_url`, `plex_token` — optional: your Plex server by its `plex.direct` hostname, and its token, for full-resolution movie posters.
- `media_player_entity` — the Plex player whose movie poster fills the frames while a movie plays.
- `music_player_entity` — optional: the HomePod whose song and artist Home shows, in a tag in its weather card (above the cards where there is no weather card), while Apple Music plays on it. Give Music Assistant's `media_player` for that speaker: Music Assistant reports what the HomePod plays even when it didn't start the music (Siri, the Home app, an iPhone). Apple Music only; a TV show's sound or the HomePod's ambient sounds don't count. Empty: no tag.
- `assist_pipeline_id` — optional: the Assist pipeline the mic, the wake word and the Chat page run. Empty uses Home Assistant's preferred one; the wake word is the pipeline's own.
- `assist_speaker` — optional: a `media_player` that also speaks the reply.

### Weather

- `weather_entity` — the current conditions. Without it, there is no Weather page and no Home weather card.
- `weather_forecast_entity` — the hourly and daily forecasts.
- `weather_temperature_entity` — an outdoor temperature sensor with long-term statistics, for the solar history's daily readout.
- `internet_entity` — optional: a binary sensor that is `on` while the internet is up, such as one from the Ping integration. The Home weather card shows Offline while it is off.

### Lights, climate and fans

- `light_entities` — lights and switches to control.
- `light_areas` — Home Assistant areas, by name or id, whose lights are all included.
- `climate_entities` — thermostats.
- `climate_names` — optional labels for thermostats: an `entity` and a `name` each.
- `fan_entities` — fans, on the Home page's Fans card.
- `light_all_off_exclude` — optional: lights and switches the **All off** buttons leave on, such as a night light.
- `scene_entities` — optional: scenes, scripts and automations the Lights page's **Scenes** card runs, in this order.

Each left empty takes its page and Home card out: no lights, light areas or scenes, no Lights; no thermostats, no Climate; no fans, no Fans card.

### Energy

- `energy_current_production`, `energy_current_consumption` — live solar production and consumption.
- `energy_production_today`, `energy_consumption_today` — today's totals. Needed unless both lifetime meters are set.
- `energy_lifetime_production`, `energy_lifetime_consumption` — the lifetime meters, both or neither. Today's total is then taken from them, which is steadier than an inverter's own "today" sensor. They can stand in for today's pair once Home Assistant has a day of their history.
- `circuit_main_entity` — the whole-house power sensor, for the Circuits tab.
- `circuit_balance_entity` — optional: the unmonitored balance.
- `circuit_entities` — the circuits, a `name` and a `power` sensor each.

The solar views — the Home Energy card, and the Energy page's Now card and Solar tab — need both power-now sensors and a pair of totals: today's two, or the two lifetime meters. Without them they are left out, as the Circuits tab is without `circuit_entities`. With neither, there is no Energy page.

### Devices and cameras

- `vacuum_entities` — robot vacuums (Roborock). To clean one room, match the vacuum's rooms to areas in its entity settings in Home Assistant; the Vacuum page then has a Room dropdown.
- `printer_status_entity` — optional: the 3D printer's status sensor, ha-bambulab's `sensor.xxx_print_status` or Bambuddy's `sensor.xxx_status`. The other printer entities are found from it.
- `team_tracker_entities` — TeamTracker sensors; a tracked team's game day gets the scoreboard.
- `person_entity` — optional: a binary sensor whose `on` pops up the doorbell card.
- `camera_entity` — the doorbell card's camera.
- `camera_entities` — the Cameras page's cameras; the doorbell's when empty.
- `calendar_exclude` — optional: calendars to leave off the Home card and the Calendar page.

A printer, vacuums or TeamTracker sensors left empty take out their page and Home card.

### Severe weather alerts

- `weather_alerts` — shows an alert across the top of Home while the US National Weather Service has a severe or extreme one (a warning or a watch) for your home. Off until turned on. US only. No key is needed.

With it on, the add-on reads your home's latitude and longitude from Home Assistant and sends them, rounded to three decimals, to `api.weather.gov` once a minute. With it off, nothing is asked. Advisories and statements are left out. It is there only while the alert is in force; tap it for the full text and what to do. It is not a replacement for a weather radio or your phone's emergency alerts: it shows only while the add-on can reach the service and the screen is on.

### Stocks

- `stock_tickers` — the Stocks page's tickers, in order: US stocks and ETFs as Finnhub writes them, up to 50. Starts as SPY, QQQ and DIA.
- `finnhub_api_key` — a [Finnhub](https://finnhub.io/register) API key; the free one is enough. Empty, there is no Stocks page. A free key has one live stream at a time, so give the add-on a key of its own.

### The frames' motion wake-up and screen

- `motion_entity` — optional: a motion sensor that, turning on, puts the frames back on the view they were last sent to.
- `route_entity` — optional: an `input_select` that keeps that view through a restart of the add-on, whose options are the view names (`home`, `clock`, `photos`, …). A view that isn't one of its options isn't kept. Empty: the add-on remembers the view itself, until it restarts.
- `screen_entity` — optional: the Fully Kiosk integration's **Screen** switch for the frame. With its screen off Fully pauses the page, so with this set the add-on turns the screen on and off through the switch as well. Leave it empty for a tablet that runs the Frame14 app.

An Android tablet on the wall can run the [Frame14 app](https://github.com/thefreymaster/frame14/tree/main/android#readme) in place of Fully Kiosk Browser: it turns the screen on and off for the add-on, sets its brightness, reads the room's light, wakes the screen when its front camera sees movement, and hears the wake word with the screen off. With Home Assistant's MQTT integration set up, the tablet's battery appears there by itself, as a device named **Frame14 tablet**.

## More

The [README](https://github.com/thefreymaster/frame14#readme) has the rest: examples of every list option, the pages, the Home Assistant automations (motion, showing a page by voice), notifications, and what the add-on guards.
