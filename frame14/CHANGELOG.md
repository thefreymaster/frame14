# Changelog

## 0.196.2

- Changed: on a phone, the tag with the song and artist in Home's weather card runs the full width of the card.

## 0.196.1

- Changed: the song and artist playing on the HomePod are now inside Home's weather card, in a tag at the right end of the moon's line (under it on a phone, or wherever there isn't room beside it), and no longer above the cards. Only an install with no weather card still shows the tag above them.

## 0.196.0

- Added: two fingers zoom a camera's picture, up to five times its size: on the Cameras page, in a camera's full screen, on the 3D printer's camera, and on the picture a notification opens. One finger then moves it, and a double tap zooms in on a spot and back out. On a computer it is a trackpad's pinch or a double click, and a drag.
- Fixed: a camera shown as stills no longer goes black for a moment every five seconds, while its next picture is fetched.

## 0.195.0

- Added: while Apple Music plays on a HomePod, Home shows the song and artist in a chip centred at its top, above the cards. It is there only while music plays, and stays through the short gap between songs. It needs the new add-on option `music_player_entity`, Music Assistant's player for that HomePod; empty, there is no chip.
- Changed: the Gray theme takes the Claude app's grays, by day and by night, and its corners: fields, buttons and the chosen item in a control are a little rounder.
- Removed: the Embossed, Outlines and SKYNET themes. A device, or the wall's frames, that wore one wears Gray.
- Fixed: on a phone, the header shows everything it has room for again after the theme is changed; it could stay with a button hidden until the page was reloaded.

## 0.194.1

- Fixed: the app's icon has rounded corners where a computer draws it as it is: on Windows, in the taskbar, the Start menu and on the desktop shortcut, and beside a notification. They are the corners of the icon on the launch screen and an iPhone's Home Screen. An app already installed picks the new icon up when the browser next updates it, or when it is installed again. Android's icon is unchanged.

## 0.194.0

- Added: two new themes to choose in Settings, beside Gray, Outlines, Embossed and Apple Home. Jurassic Park is a 1990s control-room workstation: grey bevelled panels, black display panes, engraved capitals, sage buttons, coloured status chips and lights. SKYNET is a red head-up display: one red over near-black glass, with scan lines, corner brackets, reticles and glowing figures. Each restyles every page, card, menu, dialog, sheet and form, including the thermostat, fan and light controls, by day and by night.
- Changed: the Slate theme is gone. A phone, desktop or wall display that wore it now wears Gray.

## 0.193.0

- Added: on Home's Climate card, a double tap on a thermostat that's on turns it off. A single tap still opens its controls, now a third of a second after the tap, while the card waits to see whether a second tap follows. The Climate page's tiles open their controls at once, as before.

## 0.192.1

- Fixed: while you arrange Home's cards on a phone or the wall tablet, a swipe on a card scrolls the page, so the cards below the screen can be reached to hide, show or resize them. Before, the page scrolled only when you dragged a card to the screen's edge. To move a card, hold it a moment, then drag.

## 0.192.0

- Added: severe weather alerts. While the US National Weather Service has a warning or watch of severe or extreme level for your home, Home shows it across the very top, red for a warning and orange for a watch, and a tap opens it in full with what to do. It is always shown whole, whatever else is on the board, and goes when the alert ends. Lesser advisories and statements are left out.
- Added: the add-on option `weather_alerts`, off until you turn it on. US only. With it on, the add-on sends your home's location, as Home Assistant has it (rounded to about 100 meters), to weather.gov once a minute. No key or account is needed.
- Changed: a Home you have rearranged shows the alerts first. You can move or hide them like any card.

## 0.191.1

- Fixed: the Install prompt on Settings' Software card lists what's new again. Home Assistant 2026.12 hands over an update's notes in a new form, and the list had gone missing.
- Fixed: a new install can reach Home Assistant with the address it starts with. `ha_url` now starts as `http://homeassistant:8123`. It was `http://supervisor/core`, which turns a long-lived token away, and the setup guide said to keep it. If yours still says `http://supervisor/core`, change it on the add-on's Configuration tab.
- Fixed: with Watchdog on, Frame14 is no longer restarted every few minutes when another program on the same machine uses port 8099. Home Assistant now goes by a check of the dashboard itself, on the port you set, and restarts the add-on once three checks in a row, a minute apart, get no answer.
- Fixed: without a `route_entity`, motion now puts the frames back on the view they were last sent to. It used to send them Home every time. The add-on remembers that view until it restarts; a `route_entity` keeps it through a restart, as before.
- Fixed: the Energy card no longer reads 0% and 0 kWh when only the two live solar sensors are set. The solar views also need a pair of totals, either today's or the lifetime meters', and are left out until they have one. The Documentation and Configuration tabs now say so.

## 0.191.0

- Added: an Android app for the wall tablet, in place of Fully Kiosk Browser. It shows Frame14 on the whole screen, turns the screen on and off, sets its brightness, reads the room's light, and wakes the screen when the tablet's front camera sees movement. A screen that comes on fades in from black instead of lighting up all at once. It can be the tablet's home app. It is installed on the tablet itself, not through Home Assistant: see [android/README.md](https://github.com/thefreymaster/frame14/blob/main/android/README.md). Fully Kiosk Browser goes on working as before, and no add-on option changed.
- Added: in that app the wake word is heard with the screen off as well, and hearing it turns the screen on. It is switched on where it always was, on the tablet itself: Settings, the Device tab, the Voice card (with Advanced on). There it needs no https address. Outside the hours the schedule has the screen on, it goes dark again a minute after the talk, or five minutes after the last touch. While another app is open on the lit screen, the listening pauses.
- Added: that app tells Home Assistant how full the tablet's battery is, and whether it is charging and plugged in. The three show up by themselves as a device named Frame14 tablet, and turn unavailable 15 minutes after the tablet was last heard from. Home Assistant needs its MQTT integration for this; there is no option to set.
- Added: `GET /api/screen/on` and `/api/screen/off` take `?why=`, a few words that go into the add-on's log beside who asked.

## 0.190.1

- Fixed: picking a thermostat's mode now goes straight to that mode. Some air conditioners turn on in their last mode before switching to the one you picked, so picking Fan on a unit that was off and last heating used to show Heat ("Heating now") for a moment before Fan.

## 0.190.0

- Changed: a new install starts with nothing configured. The add-on's options no longer default to the author's house: every entity option and list now starts empty, and only `ha_url`, `port`, `web_ui_url` (a placeholder address) and `stock_tickers` (SPY, QQQ, DIA) start filled in. No option was added, renamed or removed. An existing install keeps whatever was saved on its Configuration tab; if you never saved an option there and relied on its old default, open the Configuration tab and save your options once before updating.
- Changed: Frame14 is offered for 64-bit systems only (`aarch64` and `amd64` in `config.yaml`'s `arch`). `armhf` and `armv7` were listed but could never build the add-on.
- Changed: Frame14 now requires Home Assistant 2026.3 or newer (`homeassistant` in `config.yaml`).
- Added: the add-on's Documentation tab has a setup guide, and its Configuration tab shows a name and a description for every option instead of the raw option names.
- Added: the add-on page's Watchdog switch now works for Frame14: with it on, Home Assistant restarts the add-on if it stops answering.
- Added: Frame14 is released under the MIT License.

## 0.189.3

- Changed: the libraries Frame14 is built on are up to date, with the security fixes they bring. Nothing looks or works differently.

## 0.189.2

- Changed: in the Apple Home theme, menus look like the Home app's: the navigation bar's More menu, and the header's menus for the connection, a running appliance or an update. At night they are a lighter grey glass, with a thin line of light along the top edge and a soft shadow instead of a dark halo. They grow out of the button that opened them and shrink back into it when they close; with reduced motion turned on they just fade. Other themes are unchanged.
- Changed: in the Apple Home theme, menu rows are closer together, start further in from the edge and use regular-weight type. The More menu is a little wider, with Settings below a thin line when it ends the list.
- Changed: in the Apple Home theme, the header's menus are split into sections by thin lines: the title, then the details, then Reload, which is now a menu row instead of a button. Each detail has its label on the left and its value in grey on the right, in larger type.

## 0.189.1

- Changed: Settings' Advanced switch is now a card of its own, the last card on the Device tab, instead of sitting at the top of the page.
- Fixed: opening the app right after turning Advanced on or off showed the Home screen from before the change for a moment, so Advanced looked as if it hadn't been kept. It was kept all along (on each device, through every reload); the app now opens straight onto the right screen after a change. The same goes for switching between frame and remote.
- Changed: while Advanced is off, Settings has no Voice card. A device already listening for the wake word keeps listening; turn Advanced on to change that.
- Changed: in the Apple Home theme, the menus (the navigation bar's More menu and the header's menus) are frosted glass, so the page behind them is a blur instead of faint words. The More menu's rows match the bar: white, with the page you're on in orange on a highlight.
- Changed: in the Apple Home theme, a thermostat's panel, like every other panel and dialog, is glass over the page instead of black. The dial's face is a lighter glass disc with round − and + buttons. Heat / Cool / Fan / Off is a rounded pill with the chosen mode in its own colour (Heat orange, Cool blue, Fan teal). The fan speed slider has a white knob. The other pickers and sliders in Settings and around the app get the same rounded pill and white knob. Other themes are unchanged.

## 0.189.0

- Added: an Advanced switch at the top of Settings, kept on each device and off by default. While it is off, the device is a remote and Settings shows only its own cards: the Frame / Remote choice, the Views and Display tabs, the Software and Navigation cards, Send a test on the Notifications card and the list of everyone else on the Account card are hidden. The header has no chat, refresh or power button, the connection menu shows only whether it is connected, and Home has no 3D printer card. Turning Advanced on brings all of it back. A device already set up as a frame, like the kitchen tablet, counts as Advanced, so it stays a frame and nothing changes on it until Advanced is turned off there.
- Changed: a device that hasn't picked a theme, and frames whose theme was never saved, now wear Apple Home instead of Embossed. A theme someone already picked is kept.
- Changed: in Settings the theme picker (Gray, Slate, Outlines, Embossed, Apple Home) is now called Theme, and the Auto / Device / Bright / Dark row above it is called Appearance. They were Colors and Theme.
- Fixed: in the Apple Home theme, the highlight behind the selected page in the side navigation on a desktop or a tablet on its side now has the same rounded corners as the rest, following the navigation's own corner, where it was rounder. The phone's bottom bar keeps its capsule highlight.

## 0.188.5

- Changed: in the Apple Home theme, a thermostat or fan that is on is a white tile with no coloured ring around it, as the Home app draws it; its mode still shows in its icon and status line. Every other theme keeps the ring.
- Fixed: in the Apple Home theme on a phone, the thermostat and fan tiles' corners now follow the card's corner around them, with the same gap all the way round, where they were a little less round.

## 0.188.4

- Changed: in the Apple Home theme's dark mode, a thermostat or fan that is on is a white tile with dark words again, as it was before 0.188.3.

## 0.188.3

- Changed: in the Apple Home theme's dark mode, a thermostat or fan that is on is now a dark tile inside its coloured ring, with light words, instead of a white one. By day it stays white with dark words, as before; lights that are on are unchanged.

## 0.188.2

- Changed: the Apple Home theme's wallpaper is a blue to teal gradient: blue at the top fading to teal at the bottom, sky blue to aqua by day and navy to a dark teal by night, with a soft blue glow in the top corner and a teal one at the bottom. It was a warm wash of amber, rose and blue.

## 0.188.1

- Fixed: the app no longer reloads itself over and over after an update, or once more as an iPhone's Home Screen app opens, on a network that blocks Cloudflare's Web Analytics script — an ad-blocking DNS such as AdGuard. Behind Cloudflare every page carries that script, and when it couldn't be loaded the app took the failure for its own script's and asked the server for the page again; on a quick device it did so again and again, the logo jumping for minutes. It now answers only for its own script. This is what 0.187.3 set out to fix and did not.

## 0.188.0

- Added: an **Apple Home** colour theme, in Settings › Display › Colors (the frames') and Settings › Device › Appearance (a phone's or laptop's own). It draws the dashboard the way Apple's Home app does. The page is a wallpaper, a warm wash with soft glows of amber, rose and blue: pastel by day, dimmed by night. The cards are frosted glass over it, with the wallpaper showing through and no shadow under them. The tiles are glass too, each icon in a round well with its bulb in yellow and its name in bold. A tile that is on turns white with dark words, as the Home app's do: a lit light's well takes the light's colour with the bulb in white, and a running thermostat or fan keeps its coloured ring. Scenes are capsules. The header's buttons sit together in one glass capsule, like the Home app's at its top right. The navigation is a floating glass capsule, on an iPhone too, where it otherwise sits flat along the bottom of the screen; its other tabs are white, and the page on screen is marked in the Home app's orange on a pill. Grey buttons, wells and badges are iOS's see-through grey, with no outline. The menus are almost solid glass, so the page doesn't show through them. The corners are rounder, a tile's following its card's curve. The other themes look as they did.
- Changed: the Colors choices sit a little closer together on a laptop and the frame, so all five fit the Display card, Apple Home's two words among them.

## 0.187.3

- Fixed: the app no longer gets stuck reloading itself after an update. On a phone or a browser that had Frame14 open while the add-on updated, the page could reload itself over and over — dozens of times a second, for anything from a few seconds to several minutes — and an iPhone's Home Screen app sat on the logo with the logo jumping; a reload brought back the old version each time. The browser no longer keeps a copy of the page of its own (the app's offline copy is the only one), so a reload always brings the version that is installed; and should the app ever reload itself three times in a row all the same, it stops there and shows the "New version available" notice with its Refresh button instead.
- Fixed: a file of the app that the add-on no longer has is answered "not found", where it was answered with the page itself, which a device could keep in the script's place and then never run.
- Changed: the add-on's log has a `[fresh]` line each time a device reloads the app itself — why (a new version, a sign-in, a script that couldn't be loaded, the add-on restarting, another device's Refresh, a tap), how many times running, and what kind of device — at most twenty a minute.

## 0.187.2

- Changed: a thermostat's target temperature now goes down to 50°, where it stopped at 60°. The dial's arc runs from 50° to 85°, and the − button lowers the target a degree at a time to 50°.

## 0.187.1

- Fixed: opening the app no longer shows the page popping in. When the app opens on the screen it was left on — or on a quick launch with no logo — the page now takes that screen's place whole and still, where it used to appear blank and fade and grow into place over a third of a second. On a slow connection, where the screen it was left on stays up a while, the page now replaces it the same way, with placeholders where its data hasn't come yet, rather than the logo flashing up and the cards rising into place. Moving to another page still eases in as before.

## 0.187.0

- Added: an iPhone's Home Screen app opens on the logo. From the moment the icon is tapped until the app's page is there, iOS showed a blank screen — white by day; it now shows the app's icon on the app's own colour, and the page carries on from that picture. **iOS reads it only as the icon is added, so add Frame14 to the Home Screen again to get it**: open Frame14 in Safari, wait a couple of seconds, then Share › Add to Home Screen (the old icon can stay until the new one is seen to work; deleting an icon also forgets what that app had kept — its theme, its notifications switch). The picture is made on the phone itself, for its exact screen and in the theme Frame14 is wearing in Safari at that moment, and iOS keeps it as it was then: before adding the icon, give Frame14 in Safari the theme — bright or dark, and its colours — the app will mostly wear (Settings › Device › Appearance), and give the new app the same, since it starts with its own settings. An iPad gets a picture for each way it can be held.
- Changed: in an iPhone's Home Screen app the app's own logo is whole from its first frame, where it used to draw itself in over a second, and the page follows as soon as it is ready rather than once the drawing had finished. A quick launch that has no first screen to show (the first after an update) keeps the logo up for the moment it waits, where it showed nothing.

## 0.186.0

- Added: the app opens on the screen it was left on. Home as it last looked is kept on the device and put up the moment the app opens, before any of the app has loaded; the app takes its place a moment later, with the house as it is now. Two things on that first screen already answer a tap. **A light**: its tile switches the light straight away — the opposite of what the tile shows — and dims until the app is there to show what came of it, a refusal included. **A navigation entry**: the app opens on that page. Everything else on it waits for the app, which on such a launch is ready about three tenths of a second later than on one without that first screen. In testing Home was on the screen in about a tenth of a second from the page starting to load, where it took half a second on Wi-Fi and a second on a poor connection, and a light tapped as it appeared was switched in a tenth of a second on Wi-Fi, where it took six tenths. It is the last picture of Home, so a light or a temperature that has changed since shows its old state for that moment. Kept per device, for a week at most, for a window of the size it was drawn in, and never across an update: the first launch after one opens as it always did.
- Changed: a launch no longer waits for the network before it shows anything. The app's page and code are kept on the device and used at once, and checked against the server behind the launch, where the page used to be asked of the server first — through Cloudflare, for a phone away from home — and the launch waited as long as that took: in testing the page now shows in about half a second on any connection, where mobile data took seven tenths and a poor connection a second. After an add-on update the app still reloads itself into the new version, as before. Where Cloudflare Access is in front of the add-on and its session has run out, the app goes to the sign-in as it opens. The app also loads in two parts now, a small one that starts the connection and the rest behind it.
- Added: `POST /api/call` sends one command to Home Assistant, the way a tap on a page does over the app's own connection and held to the same list of what a page may do. It is how the first screen switches a light before the app is connected; it is in the API docs at `/api/docs`.

## 0.185.1

- Fixed: a tap right after coming back to the app could do nothing. A phone cuts a sleeping app's connection without telling it, so the app came back believing it was connected, and a light tapped in the next three seconds went into the dead connection: the tile span, then "No answer from the server", and the light hadn't changed. The app now asks its connection whether it is still there in under a second — after twenty seconds or more away it makes a new one without asking — and holds a tap until it knows.
- Changed: the app connects sooner as it opens. Every launch made its connection twice — the first attempt was dropped half-way and begun again — and began it only once the whole app had loaded. It is made once now, starting as the app begins to load: about a third of a second sooner on mobile data, over half a second on a poor connection. Opening from the home-screen icon also draws Home in one pass, where the header and navigation were drawn first and the page after.

## 0.185.0

- Added: Jetson can change the page the frames show — "set the frame14 to home", "put the pictures on the frame14". Home Assistant moves the frames by firing the new `frame14_view` event with the page's name (`view: photos`, or a page's tab, `view: weather/radar`); the add-on hears it on its own connection to Home Assistant, so nothing goes in `configuration.yaml`. To let Jetson do it, add a script that fires the event and expose it to Assist — the README's "Show a page on Frame14" has one to copy. Any automation can fire it too, in place of calling `/api/change/<page>`. A phone or other remote stays where it is, as before.
- Fixed: turning the frames' screen back on — from kitchen motion, the schedule or the header's power button — often did nothing. With its screen off, Fully Kiosk pauses the page, and the page was the only thing that could turn the screen on. New option `screen_entity`: the Fully Kiosk integration's Screen switch for the frame (this house's `switch.kitchen_frame14_screen` by default). With it set, the add-on also turns the screen on and off through that switch, which works while the page sleeps.
- Fixed: the header's power button on a phone, and the Screen card's switch, showed what was last asked for rather than what the screen was doing, so a screen that woke or went dark by itself took two taps to change. With `screen_entity` set, they show the screen as Fully reports it.
- Changed: the add-on's log says when each screen command came and who sent it — Home Assistant, or the device and the person Cloudflare Access names — so a screen turned on in the night says what turned it on.
- Fixed: an address that is no page — a page named wrong in an automation's `/api/change/<page>`, an old bookmark — opens Home. The frames were left on a bare "404 Not Found" error page, with no navigation to leave it by.

## 0.184.1

- Changed: in the **Embossed** colour theme the navigation bar along the bottom of a phone now stands up out of the page instead of being pressed into it: the header buttons' colour, with a shadow along its top edge. Press one of its entries and that entry is pushed into the bar, and comes back out when you let go. The frame's bar and the rail down the side of a desktop stay pressed in with the cards.

## 0.184.0

- Added: a device can listen for the voice pipeline's wake word and answer it as it answers a tap on the mic. Turn it on for that device in Settings › Device › Voice, "Listen for “Hey Jarvis”" — the word is whatever the pipeline has in Home Assistant's Voice assistants settings, so change it there and the device follows. It is off until turned on, on each device. While it is on, the device's microphone stays open as long as the page is on the screen, and its sound goes to Home Assistant, whose wake word engine (openWakeWord) listens for the word; say it, and the voice overlay opens listening for what you want, as after a tap. Once the answer is given it listens again, and a tap on the mic still works, on the same microphone. It pauses while the page isn't on the screen. The Voice card says how it is going, including when the browser won't let the microphone's sound go until the screen has been tapped once (in Fully Kiosk, its autoplay setting lifts that). Nothing to set up in the add-on.
- Fixed: after a command answered with the success chime, the voice overlay could stay on its tick until it was tapped away, when the chime finished before Home Assistant closed the run; and where the browser wouldn't play the chime at all, the turn waited for it for ever. A failed turn on a device listening for the wake word now goes by itself after a few seconds, so the device listens again.

## 0.183.2

- Changed: the assistant goes by its name in Home Assistant's Voice assistants settings wherever the app speaks of it. The mic's tooltip says "Talk to Jetson", the chat button's "Chat with Jetson", the chat opens on "Talk to Jetson" with "Ask Jetson…" in the field, and the chat panel's badge says "Jetson". Rename the assistant there and the app follows; with no assistant to name it says "the house", as before.

## 0.183.1

- Changed: the header's chat button starts a new conversation each time it opens the chat panel, rather than showing the last one again. While the panel is open you can still answer a reply. The Chat page shows the panel's latest conversation until the button is tapped again.
- Changed: the chat panel opened from the header names the voice pipeline that answers in a badge beside its title, as Home Assistant names it — "Orin (llama.cpp)".
- Fixed: the chat calls the assistant by its name in Home Assistant's Voice assistants settings — "Talk to Orin" — rather than by its conversation agent's, which for a llama.cpp model is the model file's ("Unsloth Qwen3.5 4b Gguf:q4 K M"). A note in brackets at the end of the name is left out, so an assistant named "Orin (llama.cpp)" is Orin. Rename the assistant there and the chat follows.

## 0.183.0

- Added: a Chat page, to type to the assistant the mic talks to — the conversation agent of the voice pipeline (`assist_pipeline_id`, or Home Assistant's preferred pipeline when that is empty), such as a local model — and read its reply as it is written. It is the same assistant as the mic's, so it can do what the mic can: answer, or turn something on. A question after it goes on with the same conversation; Home Assistant forgets a conversation after a few quiet minutes, and the page marks where that happened. New chat starts afresh, Stop ends a long answer, and Try again asks a failed question again. The conversation is kept on the device it was typed on. Chat is in a frame's navigation, after Halloween; on a phone, turn it on in Settings' Navigation card. Nothing to configure.
- Added: a chat button in the header, beside the mic, on every device: it opens the same conversation in a panel over whatever page is up — a sheet from the bottom on a phone and the frame, a panel down the right on a desktop — to ask, read the reply and answer it, then close it and carry on. Your questions are in the logo's bright blue. On a phone on a very busy day (five appliances running at once) the chat button makes room for the others, after the bright / dark switch; the Chat page still has the conversation.

## 0.182.2

- Fixed: a page asked the add-on for every light's, thermostat's and sensor's live state twice as it opened, and got each one twice; it now asks once. The same for the Stocks page's prices and the photo a frame says it is showing. On the house's Home page that was about half of what a phone received over the live connection as the page opened.
- Changed: the live connection between a page and the add-on is compressed. With the fix above, a phone opening the Home page now receives about a seventh of what it did (10 KB where it was 77 KB), which counts most on mobile data away from home.

## 0.182.1

- Fixed: Frame14 added to an iPhone's or iPad's Home Screen is named "Frame14" under its icon, as it is on Android and a desktop; it was named "Dashboard". An icon already on a Home Screen keeps the name it was given: remove it and add it again to have the new one.
- Changed: the page now tells Android browsers it can run as an app from the home screen in their own words, not only Safari's. A Fire tablet's Silk browser still opens a home-screen shortcut with its toolbar showing, since Silk doesn't install web apps: on a Fire tablet, use Fully Kiosk Browser to show Frame14 full screen.

## 0.182.0

- Added: the Vacuum page can send the vacuum to a single room. A Room dropdown above Clean lists its rooms under the vacuum's maps, its floors: pick one and Clean cleans that room alone, or leave it on "All of First Floor" for a whole clean. Rooms on a floor the vacuum isn't on are shown but can't be picked, since it can only clean the map it is on. The rooms come from Home Assistant's own "Clean area" action, so they are set up there: open the vacuum's entity settings in Home Assistant and match each of its rooms to an area. A new match shows up on the page at once; until then, or for a vacuum that can't clean by area, the page is as before.

## 0.181.1

- Changed: the Christmas tree's switch is on the Lights page, in its room, with the tree icon Home Assistant gives it. The `light_entities` option's default now lists the tree's plug, `switch.living_room_christmas_tree_ihome_outlet`, where it listed `switch.ihome_smartplug_05b4df_outlet`, a plug Home Assistant no longer has. An install that has saved its own `light_entities` keeps its list: add the tree's switch there in the add-on's Configuration tab. A switch shows the icon set for it in Home Assistant in place of the plug icon, as lights do.
- Changed: a tile on the Lights page and the Home card drops the word "Outlet" from a switch's name, as it drops "Light" from a light's: "Christmas Tree Outlet" reads "Christmas Tree". Home Assistant names a HomeKit plug's switch "Outlet" after its device; the name in Home Assistant is unchanged, and a name that is only "Outlet" stays as it is.

## 0.181.0

- Added: while an update of Frame14 is being installed, the header shows a pair of arrows turning among its status icons, on every device — whether the install was started from Settings' Software card, from another device or from Home Assistant's add-on page. Resting a pointer on it says which version ("A new version v0.181.0 is being installed"); a tap opens a small menu saying the same, since a touch screen has no tooltips. It goes when the install is over.

## 0.180.0

- Added: a tap on a Stocks card opens that ticker's drawer — from the right on a desktop, from the bottom on a phone and the frame — with today's figures, still live, and what Finnhub knows of it: the company (its logo, industry, exchange and market value), key numbers (where the price lies in the 52-week range, P/E, earnings per share, dividend yield, beta, average volume), the analysts' ratings as one bar from strong buy to strong sell, and the week's latest headlines. A section Finnhub has nothing for is left out — an ETF such as SPY has no company profile and no analysts. The first opening of a ticker takes a few seconds while Finnhub is asked; after that the answers are kept for a while. On a phone or desktop a headline opens its article in a new tab; on the frame headlines are text only, so a tap can't take the wall away from the dashboard.
- Fixed: a ticker that Finnhub's free plan doesn't cover no longer turns the whole Stocks page into "Finnhub refused the key". That card says it has no quote, and the others keep their prices.

## 0.179.0

- Added: a Stocks page. Each ticker you list gets a card with its price, the day's change against the previous close (green up, red down), where the price sits in the day's range, and the open and previous close. During the market's regular hours each trade moves the price as it happens, and the price lights up green or red as it moves; outside them the card shows Finnhub's latest quote. The page's header says whether the market is open, in pre-market, after hours or closed, and says "Delayed" if Finnhub's live stream can't be reached and prices are being checked every few seconds instead. On the frame, a handful of tickers fill the screen a row each, in large type. Stocks is in the frames' navigation once it's set up, and off by default in a remote's.
- Added: two config options for it, `stock_tickers` (SPY, QQQ and DIA unless you change them) and `finnhub_api_key`, a free API key from finnhub.io. Without a key there is no Stocks page. No Home Assistant integration is needed: the add-on asks Finnhub itself, and only while a page is showing Stocks.

## 0.178.1

- Fixed: the navigation stays along the bottom on a frame whose screen is shared. With another app pinned over Frame14 on the tablet (Android's split screen), Frame14's window is a little wider than it is tall, and the navigation moved to the left side as it does on a desktop. It goes by the screen now as well as the window: an upright tablet keeps the bar at the bottom however much of the screen Frame14 has, and the rail down the side is for a screen that is on its side — a desktop, or a phone or tablet turned over. Everything that makes room for the navigation (the page, Home's fitted board, toasts, the eye on Photos) follows it.
- Changed: the Football page fits whatever room it has. The scoreboard is sized by its own box instead of the whole screen, and has a third arrangement for a box that is about square — the frame with a game pinned over the app: each team keeps a row of its own with the clock between them, and the score stands beside the team's name instead of under it. That window used to get the broadcast row meant for a desktop, with the names cut to a letter and both scores over the clock. Drag the divider and it goes from one arrangement to the next. The upright frame's sizes are the ones it had; a team's name now sits a little inside its row instead of against the top edge. Two games on one day each fit their half of the page.
- Fixed: on a desktop a score of two figures no longer runs into the clock on the Football page. The row is drawn about a tenth smaller there, so a team's record, the down and a two-figure score fit side by side. Where a line still can't fit, the timeouts' strip shortens and then the record is cut with an ellipsis, rather than anything being drawn over the score.
- Changed: on a phone the Football page's small print — the league and stadium, the win probability's labels, the last play — is never smaller than 11px.

## 0.178.0

- Added: a notification can show what a camera saw. When a Home Assistant automation's `frame14_notify` names a `camera` (a camera entity), Frame14 takes a still from that camera as the notification goes out, and tapping the notification opens a page with it — when it was, the notification's words, and Watch live for the Cameras page. Phones can't show a picture inside a web notification (an iPhone shows none at all, GIFs included), so the picture is one tap away instead. The add-on keeps the last 20 of these for a week.
- Added: a clip on that page. After the notification, the automation can record the walk-up, turn it into a GIF (or keep the MP4) and fire `frame14_clip` with the notification's `tag` and the file's path under Home Assistant's media (`media: /media/local/snapshots/…`). The page swaps it in on its own a few seconds later, with Clip / Photo to go back to the camera's full-size still. The add-on keeps its own copy, so the automation can write the same file every time; a file written before the notification — a recording that didn't run because the camera was unavailable — is left out rather than showing the last visitor.

## 0.177.1

- Changed: the power flow's waves stand still. Each wire's pair of waves stays in place, drawn faintly in its colour, and a bright trace runs along them the way the power goes — from the panels to the house, and out to or in from the grid — drawing the line in full colour where it is and fading behind it, as an oscilloscope draws. The trace runs as fast as the waves used to travel: a crawl on a few hundred watts and faster the more power is on the wire. With reduced motion turned on in the device's settings there is no trace, and the waves are drawn whole in their colour.
- Changed: the light falling on the solar icon and the sparks round the grid's tower keep pace with the power, as the waves do. The rays fall faster the more the panels make — slowly at dawn, three times as fast at 9 kW — and the sparks crackle harder the more power goes through the meter, in or out. They speed up more gently than the waves, so neither flickers on a sunny afternoon.
- Fixed: after Home's Energy card was folded and opened again, or reduced motion was turned off, the power flow's waves moved at the 1 kW pace whatever the power, until the next reading came in. They keep the power's pace now.

## 0.177.0

- Added: a short crossfade when the theme turns from bright to dark or back — the page as it was fades into the page as it is over a quarter of a second, instead of changing in one frame. It runs however the theme turns: the header's switch, Settings, another frame, Auto at 7:00 and 19:00, or Device following the phone's or computer's own setting. With reduced motion turned on in the device's settings, and in browsers too old for it, the theme changes at once as before. Changing only the colours (Gray, Slate, Outlines, Embossed) is still instant.

## 0.176.1

- Changed: on a phone the header's buttons are back at its right end, after the name, as they were before 0.176.0. When a busy day leaves no room for the name, it still gives way to the buttons, which stay at the right.
- Changed: on the frame and desktops only the header's buttons — the mic, the theme switch and the power button (and a remote's refresh) — are in the middle of the header. The status icons — the running appliances, such as the dishwasher, and the connection's Wi-Fi icon — are at its right end, before the clock on a desktop.

## 0.176.0

- Added: a button in the header that switches between bright and dark — the sun while the theme is dark, the moon while it is bright, each showing what a tap brings. On a remote it changes that device's own theme; on a frame it changes the frames' theme, on every frame at once. It sets Theme (in Settings) to Bright or Dark outright, so a theme that was following the clock (Auto) or the system (Device) stays where the tap put it until that is picked again in Settings. On a phone with no room for every button — five appliances running at once — this is the one that steps aside; the theme is still in Settings.
- Changed: the header's buttons — the running appliances, the connection, the mic, a remote's refresh, the theme switch and the power button — are in the middle of the header, between the name at the left and, on a desktop, the clock at the right. They were at its right end. On a phone, where the name leaves no room to centre them exactly, they sit as near the middle as the name allows; on a busy day the name still gives way to them, and with the name gone they are in the middle.
- Changed: **Embossed** is the default colour theme. A new install's frames and a device opening Frame14 for the first time wear it; before, they wore Gray. Whatever was picked before is kept: frames whose theme was ever set in Settings, and every remote that has opened Frame14, stay in the colours they had, Gray included — and Gray is still there to pick. Only frames on an install where nobody ever touched the theme in Settings change, to Embossed.
- Changed: in the Embossed theme the calendar's events — on Home's Calendar card and on the Calendar page — are pressed into their card, as the forecast's hours and days are. In the other themes they are the flat grey rows they were.
- Changed: a tap on Home's Energy card opens the Energy page's own views in the drawer, without leaving Home: **Now** with the power flow, then the **Solar** tab — today's card with the coverage figure, the day's totals and the curve, over the month or year chart with its arrows and its Total / Daily and Month / Year switches — and the **Circuits** tab. The drawer used to have a layout of its own, with no month or year chart; its "Solar produced" and "Home used" bars, split into what was used at home and what went to or came from the grid, were never on the Energy page and are gone with it.
- Added: the Energy page's **Now** card (and the same card in the drawer) says in its header which way the power is going through the meter — **Exporting** in green or **Importing** in orange — beside the figure with the arrow. Neither shows while nothing is going either way.
- Changed: the power flow's three circles say more of what they are. While the panels are making power, small rays of light fall onto the solar icon's roof. The house is yellow until the panels have covered the day's use and green once they have (100% and over), as the big percentage is. And the grid is a transmission tower — a pylon for high-voltage lines, in place of the lightning bolt — in a blue circle, blue whichever way the power goes: the wave leading to it keeps its green for power sent out and orange for power taken in. Sparks flicker round the tower while any power is moving through the meter. Under reduced motion the rays stand still and there are no sparks.
- Added: the moon on Home's weather card — a line under the weather now with the moon drawn as it stands tonight, the phase's name, how much of it is lit and the day of the next full (or, once it is waning, new) moon. On the frame's time-and-weather card, a phone's weather card and a desktop's Weather card alike; it is what the Weather page's Now card says, worked out from the date.

## 0.175.1

- Changed: on the Unraid page, the dot beside a stopped container or VM is red. It was grey — white on the dark theme, where it read as a light that was on. Running stays green, paused orange and restarting blue.

## 0.175.0

- Added: a remote's header has a button that refreshes the frames, between the mic and the power button. A tap reloads the frames' pages from wherever the remote is, and a short message says it went — what **Refresh displays** on Settings' Display card does, without opening Settings. Like that button it reaches every other device with Frame14 open that isn't on its Settings page, and leaves the remote you tapped it on as it is. A frame's own header doesn't have the button: its reload is in the connection menu.
- Changed: on a phone, when the header's buttons need the room — a busy day, with a washer, a dryer, a dishwasher, a print and a vacuum each showing its icon — the name Frame14 steps aside and the app's icon stays alone at the left, so every button is on the screen. Before, the last buttons ran off the screen's edge. The name is back as soon as there is room for it.

## 0.174.0

- Added: the moon, in the Weather page's Now card and in the Weather sheet that Home's weather card opens — drawn as it stands tonight, with the phase's name, how much of it is lit and the day of the next full moon (or, once it is waning, of the next new one). It is worked out from the date: Apple Weather, as Home Assistant passes it on, reports nothing about the moon, so there is no entity for it and nothing to set up.
- Changed: the weather's conditions (feels like, humidity, wind, pressure, visibility, UV index) and the chart of the next hours each sit in a panel of their own, as the forecast's hours and days do — pressed into the card in the Embossed theme, a flat grey panel in the others. On a desktop's Weather page the moon sits under the temperature, with the conditions beside the two.

## 0.173.2

- Fixed: on the Energy card and the Energy page, the AC waves no longer stop short of the circles, cut off square with a gap either side. Each wave now comes out from behind one circle and goes in behind the next. A line with nothing on it reaches both circles too.

## 0.173.1

- Changed: the AC waves on the Energy card and the Energy page are taller and longer — twice as high, more than half the height of the circles they run between — so the two read as waves swinging apart rather than winding round each other like a double helix. The second wave of each pair is a little fainter.
- Changed: a line carrying more power now runs plainly faster. From 1 kW up the waves' speed is in proportion to the power — 2 kW twice as fast as 1 kW, 5.7 kW 5.7 times — up to eight times at 8 kW and over; before, 5.7 kW was only half as fast again as 2.5 kW. Under 1 kW a line eases off more gently, as it did, so a few hundred watts still moves. The bars on the Circuits tab move as before.

## 0.173.0

- Added: a signed-in device can be given an **alias**. On Settings' **Account** card every row now has an edit button at its far end: tap it, type what to call that device — "Office MacBook" where the row could only say Mac — and save with the tick or Enter (the cross or Escape leaves it as it was). The alias is kept by the add-on, not by the device you set it on, so every signed-in device shows it at once and it is still there after a restart or an update. Anyone Cloudflare Access signed in can set or change the alias of any row. Save the field empty to go back to the kind of device. An alias belongs to a person on a kind of device, as a row does: two Macs of yours are one row and share one alias. A device dropped from the list after a month away comes back under the alias it had.
- Added: a spinning fan icon now blows. Soft trails of air in the fans' teal are swept round the blades and thrown outwards, faster for a faster fan — on the Fans card's title and tiles, in a fan's dial, and on a thermostat in Fan mode. Nothing of it where the device asks for reduced motion, where the fan stands still too.
- Added: a thermostat's heat and cool icons give something off as well, each in its own colour: heat rises off the flame in orange, and cold sinks from the snowflake in blue, a little slower. Both come quicker while the unit is running than while it waits at its set point. On the thermostat tiles and in a thermostat's dialog; none under reduced motion.
- Fixed: on the Energy card and the Energy page, the ring round the **Home** circle is now as thin as the borders of the Solar and Grid circles beside it, on every screen. It was drawn half as thick again on a phone and more than twice as thick on the wall frame. It still fills with the share of today's use the solar has covered.
- Changed: the house in that Home circle, and beside **Home used** under it, is now the same house as the navigation's Home.
- Changed: the lines between Solar, Home and the grid are now AC waves in place of dots: two sine waves to a line, one the mirror of the other as a house's two legs are, the second fainter. They travel the way the power is going and as fast for the same power as the dots did — quicker the more is flowing. A line with nothing on it is still a thin rule, and the waves stand still where the device asks for reduced motion.
- Changed: in the **Embossed** colour theme every badge is now pressed in, as the cards and the forecasts are — the Fans card's **1 on**, the Energy card's coverage and grid figures, **Printing**, **Up to date**, a tile's **Off** and the rest. The other colour themes are as they were.
- Changed: every card on Settings' **Display** and **Device** tabs now starts out folded to its header, so a tab opens as a short list of its cards. Tap a header to open a card; it stays open on that device. A device that has already opened or folded a card keeps it as it was left.

## 0.172.0

- Changed: in the **Embossed** colour theme the forecasts are now pressed into their cards, as the cards are into the page: the **Next hours** strip on Home's weather card, and the hours and the days ahead on the Weather page and in the weather dialog. The container and VM tiles on the Unraid page, and the people signed in on Settings' Account card, are pressed in the same way, and lose their outline for it. The buttons still stand up, and the other colour themes are as they were.
- Changed: in the **Embossed** colour theme the navigation — the bar along the bottom, and the rail down the side on a desktop — is pressed into the page again, as the cards are and in their colour. It had stood up out of the page since 0.171.3. An entry still goes in when you press it.
- Added: every card on Settings' **Display** and **Device** tabs now folds to its header: tap a card's header to fold it away, and again to open it. Each card stays as you left it on that device. While you drag a row of the Navigation card, it now stops at the ends of its list.
- Changed: every device now refreshes itself as soon as a new version of Frame14 is installed, without asking. The **Refresh automatically** switch, and the Updates card that held it, are gone from Settings. Should a refresh still come up as the old version, the **New version available** message with its Refresh button asks, as before.
- Added: the lit icon in a header now glows while one of its lights is on — each room's bulb on the Lights page, the page's own, the Favorites card's star, and the Lights card on Home: a soft halo round the icon that fades in and out slowly. It is a steady halo where the device asks for reduced motion.

## 0.171.3

- Changed: in the **Embossed** colour theme the navigation — the bar along the bottom, and the rail down the side on a desktop — now stands up out of the page instead of being pressed into it: the buttons' colour, with a shadow under it. Press one of its entries and that entry is pushed into the bar, and comes back out when you let go.

## 0.171.2

- Changed: in the **Embossed** colour theme every button now looks like the voice and screen buttons in the header: the light, scene, thermostat and fan tiles and the All off buttons have the same colour, no outline, and no thin line of light or shade inside their top and lower edges. They stand up by the shadow they cast on the card, and still go in when pressed. A thermostat or fan that is on keeps its coloured ring, and a light that is on keeps its colour. The other colour themes are as they were.

## 0.171.1

- Changed: in the **Embossed** colour theme the buttons now stand up out of the pressed-in cards instead of being pressed in with them: the light, scene, thermostat and fan tiles, and every button with a face — the voice and screen buttons in the header, All off, a remote's Views. Each has a bevelled edge, lit along the top, and casts a small shadow on its card. **Press one and it goes from pushed out to pushed in**, like a real button, and comes back out when you let go. The cards, the navigation and the dial stay pressed in, and the other colour themes are as they were.
- Changed: on Home, the **+4 more** and **More** buttons under a card that was cut short to fit the screen are now a full row across the card's foot — as tall as a finger needs on the wall (77 pixels on the frame, where it was 42 with small grey type), with larger type and an arrow. Each cut card gives that row its room, so it may show a row less of its own than before.

## 0.171.0

- Changed: **Home fits the screen and no longer scrolls** on the wall frame, a tablet and a desktop or laptop — a phone's Home scrolls as before. Every card stays on the board. When they can't all be shown whole, a long list is trimmed first — the calendar shows the events there is room for and says **+4 more** along its foot —, then a card with two parts shows its first (the energy flow without the day's totals, the weather now without the next hours) with **More** under it, and only when nothing else will do is a card folded to its header line, which still says the essential (the weather's adds what it is out now). **Nothing is out of reach**: tap **+4 more**, **More** or a folded card and the whole card opens — a sheet on the frame, a dialog on a desktop —, scrolling inside itself if it is taller than the screen. Folding a card by hand gives its room to the others, and arranging (press and hold) shows every card whole, with the page scrolling, until **Done**. If a column runs short while another has room to spare, move a card across or make one half width: the board only ever cuts what its own column can't hold.
- Fixed: on an iPhone or iPad, the tick under a tap was missing from the navigation's **More** menu, from segmented controls (a thermostat's Heat / Cool / Fan / Off, Theme, Colors, Device mode…) and from the cards that open something when tapped (the weather, the energy and the printer cards on Home). Only buttons had it.

## 0.170.1

- Changed: on a desktop or laptop, a room's card on the Lights page holds two light tiles a row at most — it fitted as many as it could, three across on a wide window, and names like "Kitchen Cabinet" broke over two or three lines. In a narrower window, where even two would be too narrow for a name, each tile takes the card's full width. Favorites and Scenes, which span the page, are as they were.
- Changed: the tick on an iPhone or iPad is now made by the `ios-haptics` library, which is maintained to keep up with iOS, rather than by Frame14's own code for the same trick. It should feel exactly as it did in 0.170.0.

## 0.170.0

- Changed: **buttons and tiles feel like real buttons.** Whatever you touch goes in under your finger the moment you touch it — smaller, with a shadow along its top edge — and springs back when you let go: the light, scene, thermostat and fan tiles, every button, the navigation's entries, tabs and segmented controls, and the cards that open something. It goes further in than before (a tile shrank by 2%, which read as nothing on the wall), and even the quickest tap shows the whole press. Until now most buttons showed nothing at all on a touch screen, and a tile's press was slight and came late. On a page that scrolls, a touch waits a few hundredths of a second before it presses, so a swipe that starts on a tile just scrolls.
- Added: **a tick under your finger** as a tap lands, on devices that can give one. On Android — a phone, and the wall tablet if it has a vibration motor and its browser lets pages use it — it is a very short vibration. On an iPhone or iPad, Safari gives web pages no way to vibrate at all; Frame14 puts an invisible iOS switch behind every button instead, which ticks the way a switch in Settings does, and its own switches are real iOS switches now and tick too. That leans on how Safari happens to work, not on anything Apple promises: if an iOS update closes it, the ticks stop and nothing else changes. Nothing to configure.
- Changed: in the **Embossed** colour theme the light, scene, thermostat and fan tiles are pressed into their cards, as the cards are into the page: shaded along the inside of the top edge, with a thin line of light under the lower edge, and by night on a floor a shade lighter than the card's so the recess shows. A thermostat or fan that is on keeps its coloured ring, as the rim. The other colour themes' tiles are as they were.
- Fixed: a collapsed card — a room on the Lights page, a card on Home — opens again from a tap on its arrow. A tap exactly on the arrow of a collapsed card did nothing; anywhere else along the header worked.

## 0.169.3

- Changed: in the **Embossed** colour theme the dial is pressed in too, like the cards — a thermostat's, a fan's and a light's, on their sheets. Its coloured ring is the rim: the face is shaded along the inside of the ring's top edge, with a thin line of light under the ring's lower edge. The other colour themes' dials are as they were.

## 0.169.2

- Changed: a thermostat's name is shown without the word AC — "1st Floor AC" is "1st Floor", "Main Bedroom AC" "Main Bedroom" — on the Home card, the Climate page and the thermostat's own sheet, whether the name comes from `climate_names` or from Home Assistant. Nothing needs changing in the configuration.

## 0.169.1

- Changed: buttons and segmented controls have the smaller corner of the tiles inside a card — a thermostat's, a light's — rather than the cards' own larger one, which 0.169.0 gave them. That goes for every button: a dial's − and +, the timer's, and the small ones in the header and on a sheet's close.

## 0.169.0

- Changed: the **Sand** colour theme is gone. Colors now offers Gray, Slate, Outlines and Embossed. The frames, or a phone, that wore Sand wear Gray until you pick another.
- Changed: buttons and segmented controls (Theme, Colors, Device mode, a thermostat's modes…) have the same rounded corners as the cards, instead of fully rounded pill ends. Icon buttons are rounded squares with that corner too: a dial's − and +, the timer's, and the small ones in the header and on a sheet's close. Progress bars stay fully rounded.

## 0.168.0

- Added: an **Account** card on Settings' Device tab that says who is signed in, for installs reached through Cloudflare Access. It shows the email Access signed this device in as, and everyone signed in — a row per person and kind of device (iPhone, iPad, Mac…), with a green **Here now** while they have Frame14 open and when they were last here after that; the list updates as people come and go. Frame14 only reads what Access says: there is nothing to sign in to, and nothing is refused to anyone. A device that didn't come through Access — one on your home network, the frame on the wall — shows no Account card, is told no names, and works exactly as before. New option `cloudflare_access_team`: your Zero Trust team's name (`example` for `example.cloudflareaccess.com`). It is empty by default, and until it is set nothing changes. With it set, the add-on's log also says who switched something (`… by someone@example.com`).
- Added: an **Embossed** colour theme, next to Gray, Slate, Sand and Outlines under Colors (the frames' on Settings' Display card, a phone's own under Device). Every card and the navigation bar look pressed into the page instead of floating over it: shaded along the inside of the top edge, with a thin line of light on the lower lip. By day the cards stay white in a slightly deeper gray page; by night the page is charcoal and the cards are the darker floor of it. Its swatch is a small dimple.
- Changed: the Colors control shows each theme's swatch above its name instead of beside it, on every device. Five side by side no longer fitted a card.

## 0.167.0

- Added: a **Speed test** page (`/speedtest`) that measures the connection between the device you're holding — or the frame on the wall — and the add-on: the ping and its jitter, then the download and upload speeds, each over five seconds, with a live figure and a small trace of how steady the link was. Tap **Start**; **Stop** ends a test early. The last result stays on that device. It tests the path to the add-on (your Wi-Fi and LAN, or the tunnel when you're away), not your internet connection, and a test moves real data — a few hundred megabytes on fast Wi-Fi, more on a wired link — so mind a metered connection. On a frame the entry is in the navigation (under **More** on the wall tablet) and opens on that frame alone; on a phone, turn it on under Settings → Device → Navigation. Nothing to configure.

## 0.166.1

- Changed: on Settings' Device tab, the Notifications card's **Send a test** button is a small button in the card's header, beside its title, instead of a wide one under the switch. It still shows only while notifications are on.

## 0.166.0

- Added: an **Outlines** colour theme, next to Gray, Slate and Sand under Colors (the frames' on Settings' Display card, a phone's own under Device). The cards and the navigation bar are the same colour as the page, white by day and near-black by night, with no shadow, so only their thin outline marks them out. Its swatch is an empty ring.

## 0.165.1

- Changed: the Scenes card on the Lights page no longer uses the sparkles icon. Its title has a palette (Home Assistant's own icon for scenes), and a scene, script or automation with no icon set in Home Assistant shows a play button. One that has an icon there shows it, as before.

## 0.165.0

- Added: **Scenes** on the Lights page — a card at the top with a button for each scene, script or automation you choose, so a tap runs it from the frame or a phone the way a dashboard button does. Each button takes its name and icon from Home Assistant, spins while Home Assistant runs it, shows a tick when it has, and says why if it couldn't. New option `scene_entities` (a list of `scene.…`, `script.…` and `automation.…` ids, in the order the buttons show); its default is this house's Living Room Movie Mode automation, which dims the living room and turns the kitchen off. An automation's actions run whatever its conditions say, like Home Assistant's own "Run actions". Leave the list empty for no card. Only the entities listed there can be run.

## 0.164.0

- Changed: the three colour themes (Settings → Display → Colors, and a remote's own under Device) have new colours. **Slate** is a soft steel blue-gray instead of a saturated navy, **Sand** is ivory by day and a warm graphite by night instead of yellow cream and brown, and both have a softer dark mode: a charcoal page rather than a near-black one. **Gray** keeps its dark mode as it was; in the light theme its page is now a soft gray, so the white cards stand out from it. Nothing to set: whichever theme a frame or remote wears simply has the new colours.
- Changed: the little colour chips beside Gray, Slate and Sand show each theme's own tint, so the three can be told apart before one is picked.

## 0.163.2

- Fixed: the Bright theme stays bright on a frame whose Android tablet is set to dark mode. The tablet's browser was darkening the page itself, so a frame set to Bright still looked dark; phones whose browser darkens web pages are spared the same way.

## 0.163.1

- Changed: the temperature line in the weather's next-hours chart is a smooth curve instead of a jagged run of steps and corners.

## 0.163.0

- Changed: the connection menu (the connection icon in the header) always ends in a Reload button, not only once the connection has been lost.
- Changed: the header's buttons — the running appliances, the connection, the mic and the power button — are all the same size and sit closer together, evenly spaced. The appliance and connection icons look as before, without a button background.
- Added: on a computer, hovering the mic or the power button shows what a tap does: "Ask the house" (or "Stop" while a question is under way), "Turn the screen off" on a frame, and "Turn the frame's screen off" or "on" on a phone or other remote.
- Changed: the voice assistant has a sleeker look. Its card is gone: a blue orb and the words float over the page, which is blurred behind them (on an iPhone, iPad or computer; on the frame and Android phones the page is faded instead, as before). The orb shows the mic while listening, a spinning ring while thinking, a speaker while it answers, a green check or a red alert at the end. In portrait the words stay above the bottom bar, and a tap anywhere closes it.

## 0.162.0

- Changed: photos now come through Home Assistant's Immich integration, signed in with the add-on's Home Assistant token, so the add-on no longer talks to Immich itself. Add Immich in Home Assistant (Settings › Devices & services) if it isn't there yet. `ha_url` has to be Home Assistant's own address, such as `http://homeassistant.local:8123`, for the pictures to load.
- Added: new option `immich_album_ids`, the list of Immich albums the frames can play. It replaces the `immich_url`, `immich_api_key` and `album_entity` options, which are removed, and the `input_select` helper that held the albums is no longer used. The add-on keeps the album picked in Settings or on a remote's Photos page; after this update the frames start on the first album in the list.
- Changed: an album's photos play newest first (an album set to oldest first in Immich no longer plays in that order), and Home Assistant lists up to 2,000 photos of an album. Videos are still left out.
- Changed: only photos from the albums in `immich_album_ids` are shown or served.

## 0.161.0

- Added: a phone or other remote has the power button in its header too. A tap turns the frame's screen off, and another turns it back on; the remote's own screen stays on. The icon is dimmed while the frame's screen is off, and it follows changes made elsewhere, such as Home Assistant, the schedule or the Screen card.

## 0.160.0

- Added: notifications on your phone. Turn on **Allow notifications** in Settings › Device, and Home Assistant can send notifications to that phone, even with Frame14 closed. **Send a test** checks that they arrive. A Home Assistant automation sends one by firing the `frame14_notify` event with a `title` and a `message`. It can add a `tag`, so a newer notification with the same tag replaces the older one, and a `url`, the page a tap opens. On an iPhone, notifications need Frame14 added to the Home Screen, and every phone needs the https address rather than the local http one.

## 0.159.1

- Changed: on a phone, the Home weather card's icon is centred on the temperature, and today's high and low sit under both at the card's left edge.

## 0.159.0

- Added: anything you haven't set up is left out. Weather, energy, lights, thermostats, fans, the 3D printer, vacuums, cameras and football disappear when their entities are empty: no nav entry, no Home card, no row in Settings' Navigation card, and no tile in a remote's Views. Opening one of those pages directly goes to Home.
- Changed: the Energy page shows only what's set up. The Now card and the Solar tab need the two power-now sensors, and the Circuits tab needs circuits. The Home Energy card's detail drops its Circuits tab without them.
- Changed: these add-on options are now optional and can be left empty: `weather_entity`, `weather_forecast_entity`, `weather_temperature_entity`, `energy_current_production`, `energy_current_consumption`, `energy_production_today`, `energy_consumption_today` and `circuit_main_entity`.
- Added: new option `internet_entity`, the binary sensor the Home weather card watches for an internet outage (Home Assistant's Ping integration, for example). It was always `binary_sensor.1_1_1_1` before, which is its default. Leave it empty and there's no Offline alert.
- Fixed: leaving `weather_entity` empty no longer makes the add-on ignore all of its other options.

## 0.158.1

- Changed: Check for updates on the Software card no longer pops a notification when it finds a new version. The card already shows it, with the Update available badge and the Install button. "Up to date" still appears when there's nothing newer.

## 0.158.0

- Added: the connection menu (the header's connection icon) has a Reload button once the app has been disconnected for a minute, so you can reload without closing the app.

## 0.157.0

- Changed: notifications (a light that didn't answer, a new version, an update check) appear in the bottom-right corner instead of the top right. On a phone and the frame they sit just above the bottom bar.
- Changed: on a desktop, the Unraid page has the Docker containers on the left and the server's card and VMs on the right.
- Fixed: fan icons spin again while a fan runs, at its speed: on the Fans card's tiles, in its title, and in a fan's controls. They had stopped spinning in 0.50.0. Nothing spins when your device is set to reduce motion.
- Changed: a thermostat in Fan mode shows the fan icon, spinning at its fan speed, on its tile and in its controls. Before, it showed wind lines that didn't move.
- Changed: the Lights page's title bulb is filled and yellow while a light is on, and dim when none are, like the room cards' icons. Before, it was always a yellow outline.

## 0.156.0

- Changed: the dashboard now only turns on, off or adjusts the lights, fans and thermostats it shows. Lights are those in `light_entities`, the lights of the rooms in `light_areas`, and the 3D printer's chamber light. Fans are those in `fan_entities`, thermostats those in `climate_entities`. Before, any light, fan or thermostat in Home Assistant could be controlled through it, like switches before 0.151.0. Nothing on the pages changes.
- Changed: a spoken reply from the mic plays only on the `assist_speaker` media player. Before, the dashboard would play a reply on any media player in Home Assistant if asked.

## 0.155.0

- Changed: Halloween is listed in Settings › Device › Navigation only on Oct 30 and 31, the days it can be in the nav. The rest of the year its row is gone, and your choice for it is kept for next October.

## 0.154.0

- Added: each room on the Lights page has its own All off in its header while one of its lights is on, so you can turn off a room at once. Like the page's All off, it leaves the lights in `light_all_off_exclude` on. The Other lights, Switches and Favorites cards have one too.
- Changed: a room's icon on the Lights page lights up yellow while one of its lights is on. So do the Switches and Favorites icons, and the bulb on the Home page's Lights card.

## 0.153.0

- Added: favorite lights. Hold a light's tile and tap the star in its drawer to make it a favorite, and tap it again to take it off. Each device keeps its own favorites, so the kitchen frame and your phone can have different ones.
- Changed: the Lights card on the Home page shows your favorites, on or off, in place of the lights that are on. Its count and All off cover the favorites. A device with no favorites still shows the lights that are on, as before.
- Added: a Favorites card at the top of the Lights page. Your favorites stay in their rooms below it too.
- Changed: holding a switch, or a light that only turns on and off, now opens a drawer too, with its on/off switch and the star. Before, only dimmable lights had one, and on the Home page holding one of those tiles started rearranging the cards.

## 0.152.0

- Changed: on a desktop, the Unraid page is two columns. The server's CPU, memory and figures sit at the left with the VMs under them, and stay in view as you scroll through the containers, which fill the rest of the screen. Before, every card ran the full width of the screen, and the VMs sat below all the containers.
- Added: the Containers and VMs cards on the Unraid page fold away from their headers, like the other collapsible cards. The running count stays in the header, and each device remembers which you folded.
- Changed: the Unraid page has no title card at the top any more. The server's card names it. On a phone and the frame, the VMs now come before the containers.
- Added: a container's name that's cut short on its tile shows in full when you hover over it.

## 0.151.0

- Added: an **Unraid** page for the server Home Assistant's Unraid integration has, to read, not to control. It shows CPU and memory use as meters, the CPU's temperature and power, what the Docker containers use between them, and how long the server has been up. Below that, a tile for every Docker container and a card of the VMs, each with its status: Running, Paused or Stopped. Nothing on the page starts, stops or updates anything.
- Added: a container's CPU and memory show on its tile once you enable its "CPU" and "memory used" sensors in Home Assistant. The integration leaves them off by default. Hiding a container's or VM's switch in Home Assistant leaves it off the page.
- Added: Unraid is in the nav only when Home Assistant has an Unraid server. A frame shows it; on a remote, turn it on under Settings › Device › Navigation. There's nothing to set in the add-on's options: the server, its containers and its VMs are found in Home Assistant.
- Changed: the dashboard now only turns on or off the switches it shows: those in `light_entities` and the printer's chamber light. Before, any switch in Home Assistant could be switched through it, Unraid's array, VMs and containers among them.
- Changed: another website can no longer use the dashboard through your browser. Before, a page opened on any device that could reach the add-on could connect to its socket and switch lights, or call actions like turning the frames' screen off, without you noticing. That included other apps on the same domain behind Cloudflare Access. Home Assistant's `rest_command` calls to the add-on work as before. Anything on your network that reaches the add-on's port directly still needs no login, so keep that port to the devices that use it.

## 0.150.0

- Changed: on a desktop, the energy and weather details open as a panel that slides in from the right edge, so the cards stay in view beside it. Before, they opened as a dialog in the middle of the screen. The light, fan and thermostat controls and the confirmations stay as dialogs in the middle. On a phone and the frame, every modal is still a sheet from the bottom.
- Changed: on a desktop, Chrome, Edge and Firefox now blur the page behind a dialog or panel as well as dimming it, as Safari already did. Android devices, the frame among them, keep the plain dim so their sheets stay smooth.

## 0.149.1

- Changed: in Settings › Device, the Software card's Installed and Latest versions are links to their releases on GitHub, in place of the "on GitHub" button.

## 0.149.0

- Fixed: a thermostat or fan tile that's on has its coloured ring rounded on the inside as well as the outside, the same width all the way round. The inner corners were square. No other ring in the dashboard had this problem.
- Changed: on the thermostat, fan and light dials, the marked tick slides along the arc to its new place when you press − or +, instead of jumping.
- Changed: the dials' big number rolls from one value to the next as it changes.
- Changed: on an iPhone, an iPad and Safari on a Mac, the page behind a dialog or sheet is softly blurred again as well as dimmed. Android devices, the frame among them, keep the plain dim, so its sheets stay smooth.

## 0.148.0

- Added: an **Appearance** card under Settings › Device on a remote: its own Theme and Colors, kept on that device. A remote no longer changes the frames' look, nor takes theirs. A remote starts with the theme it had; a new one follows its own system setting.
- Changed: Theme and Colors under Display are the frames' alone: every frame wears them, and a remote shows them there to change the frames.
- Changed: on a desktop, the Views tiles are small, six or more to a row instead of three large ones.
- Changed: on a desktop, Settings' cards sit in two columns.

## 0.147.0

- Added: the Software card in Settings › Device links to the installed version's release on GitHub ("v0.147.0 on GitHub"), opening in a new tab.

## 0.146.0

- Added: a **Device** theme in Settings › Display, beside Auto, Bright and Dark: each screen follows its own system light / dark setting, and switches when that does.
- Added: **Colors** in Settings › Display: Gray (as before), **Slate** (blue grays) and **Sand** (warm grays: cream by day, espresso by night). Each has a light and a dark version, so it works with every theme, Auto and Device included, and every screen wears the same one.
- Fixed: the theme no longer goes back to Dark when the add-on restarts or updates. The add-on now remembers the theme and colors.

## 0.145.4

- Changed: the thermostat and fan tiles, and a phone's Views tiles in Settings, have tighter corners than the cards around them, so each tile's curve follows its card's instead of matching it. Every tile in a card is shaped this way now.

## 0.145.3

- Changed: on a phone, the Climate page's square thermostat tiles show the temperature in the thermostat dial's typeface and weight, a size smaller than the dial's. A long thermostat name keeps to one line there, so the tiles stay square.

## 0.145.2

- Changed: on a phone, the Climate page's square thermostat tiles show the temperature in the middle of the square, with what the unit is doing — "Heating to 70°", or Off — centred along the bottom.

## 0.145.1

- Fixed: on an iPhone whose screen corners are tighter than the newest models' — an iPhone 13 Pro, say — the bottom navigation bar no longer leaves a sliver of the page showing beside its bottom corners. The bar is square there now, and the screen's own corners round it, whatever the model.

## 0.145.0

Everything that was particular to one house is now an option, and what was switched off is gone.

- Added: five options for what was hard-wired to the first house — `motion_entity` (the motion sensor that wakes the frames onto their last view), `route_entity` (the `input_select` that view is kept in), `album_entity` (the `input_select` of Immich albums the slideshow plays), `light_all_off_exclude` (lights and switches **All off** leaves on, a night light say) and `calendar_exclude` (calendars left off the dashboard). Each starts at what it was before, so an existing install carries on unchanged; empty, the feature is off.
- Changed: Immich is optional. Without `immich_url` and `immich_api_key` the Photos pages, their navigation entries, the remote's Photos view and the album picker are left out, and the pages say Photos aren't set up. `ha_token` and `immich_api_key` are masked in the Configuration tab.
- Fixed: a frame that opens while the frames are on a game, a movie's poster or the Halloween page — a browser opened mid-game, the tablet's morning restart — goes there, instead of opening on Home with the game on. A reconnect never moves a frame off a page its user chose, and a phone stays put.
- Removed: the Media page and its `media_player_entities` option, both off since 0.109; the desktop lights strip, off since 0.91; the climate history route and the video routes, which nothing used. A media player now takes only the voice assistant's spoken reply from the dashboard. If your configuration still has `media_player_entities`, Home Assistant only notes it in the log until the options are saved again.
- Changed: the add-on's folder in the repository is `frame14` and its page links to `thefreymaster/frame14`. Installs keep working without reinstalling: Home Assistant knows the add-on by its slug, which hasn't changed.

## 0.144.1

- Fixed: the dots along the fan speed slider in a thermostat's controls sit under the thumb's stops. The first and last were a few pixels off the thumb; the thumb now also stays inside the track at either end, with the end dots under it.
- Fixed: stepping a thermostat's fan speed with the keyboard's arrows sent the speed before the press, one step behind; each press now sends its own. And a quick run of changes — presses, or two drags — no longer snaps back to an earlier speed when Home Assistant reports that one late: the slider holds what it sent until it comes back.
- Changed: the app is built with the React Compiler, which memoises every component for it, and its dependencies are brought up to date (React 19.3, React Router 8, ESLint 10 and Vite 8.3 among them).

## 0.144.0

- Added: every camera on the Cameras page goes full screen — the button at the right of its card's header — with the lights of the camera's room as icon buttons in the dialog's header: the lights and switches the add-on is configured with that sit in the same Home Assistant area as the camera (the Lights page's rooms), each in its colour while on, a tap turning it off or on as a Lights tile does. The printer's camera goes full screen too, with its chamber light. Escape or the close button brings the picture back to the card. The front-door pop-up — the card that comes up when someone is seen at the door — has the button too: its full screen takes the card's place, stays up as long as you watch, and closing it dismisses the card.

## 0.143.0

- Added: a Lights card on the Home page, showing the lights and switches that are on right now as the Lights page's tiles — a tap turns one off, a swipe across a dimmable light sets its brightness, a press and hold opens its controls — alphabetical, with the count beside the title and All off in the header. The card is there only while a light is on: turn the last one off and it goes, and it comes back with the next light turned on. Rearrange, resize or hide it as any card; it starts under the Calendar card.

## 0.142.0

- Added: the Energy dialog the Home card opens has tabs under its Now section, as the Energy page does: Solar — today's curve and totals, as before — and Circuits, every monitored circuit's draw right now, with the house's draw in its title. It opens on Solar.

## 0.141.0

- Changed: a light's controls are the thermostat's, as a fan's are. The drawer a press and hold on a light's tile opens now holds the thermostat's dial with the brightness on its arc, 0 to 100%, in the light's own colour — drag or tap along the arc, or step it a tenth at a time with the − and + under the reading, which goes to the light once the taps stop — with the bulb and whether it's on over the reading, and the On / Off switch under the dial. A brightness of 0 is off; the switch brings the light back at the brightness it had. The white and colour swatches follow under it as before. The drawer's close button is the thermostat's, beside the title. The vertical lever is gone.

## 0.140.2

- Changed: nothing on screen — a version to try 0.140.1's install with: the blue "Installing" badge on the Software card, and the Try again button if the add-on doesn't come back.

## 0.140.1

- Changed: while Frame14 installs, the Software card's header badge says "Installing", in the progress bar's blue, in place of the green "Update available".
- Added: when Frame14 doesn't come back after an update — the connection stays down, or the install runs past two minutes — the Software card offers a Try again button, which reloads this device.

## 0.140.0

- Changed: a fan's controls are the thermostat's. The drawer a fan's tile opens now holds the thermostat's dial with the speed on its arc, 0 to 100% by quarters — drag or tap along the arc, or step it with the − and + under the reading, which goes to the fan once the taps stop — with the spinning fan and what it's doing over the reading, and the On / Off switch under the dial. A speed of 0 is off. Only the speed: a fan has no temperature and no heat or cool to choose. The drawer's close button is the thermostat's, beside the title. The vertical lever is gone.

## 0.139.0

- Changed: a light's tile on the Lights page is one row — the bulb at the left, drawn in the light's colour while it's on, and beside it the name over its state — in place of the round badge, which looked like a button of its own inside the tile. On the frame the tiles sit two across a room instead of three, so a name has its room.
- Added: a swipe across a dimmable light's tile sets its brightness — the tile fills to where the finger is and the level goes to the light when it lifts. A tap still turns the light on or off, and a press and hold still opens its controls.
- Changed: a light's tile drops the word "Lights" from its name — "Kitchen Cabinet Lights" reads "Kitchen Cabinet" — the page being the Lights page.
- Added: a light with its own icon in Home Assistant shows that icon on its tile, in the light's colour, in place of the bulb.
- Changed: progress bars are the logo's blue — a print job's, a clean's, the install's — rather than each card's own colour; a battery and a vacuum's wear parts keep theirs, where the colour is the warning.
- Changed: the header's icons — the connection and the running appliances — are white once connected and running, grey while connecting, red only once the connection has been down a minute; they were green.
- Changed: the Settings page's tabs — Views, Display, Device — are on every device, not just a phone's; a frame and a desktop had the sections in one long page.
- Fixed: on Home, a card dragged to a new place while arranging sometimes snapped back to its old one. Two causes: on a touch screen the browser could take the drag as a scroll and cancel it, so a card now holds the finger while arranging (the page still scrolls when a card is dragged to its edge); and a drop could be saved a step behind the last move. The order you leave is the order kept.
- Fixed: coming back to Frame14 after it has been in the background, the connection sometimes stayed at "connecting". The page now checks the connection as it returns — a fresh one straight away if it's down, and a quick echo to the add-on if it looks up, reconnecting when no answer comes — instead of waiting out the retry timer the phone had frozen with the page.

## 0.138.1

- Changed: the highlight running along a circuit's bar moves at the pace of the circuit's draw, like the power flow's dots — slow on a few watts, quick on a few kilowatts.
- Changed: every progress bar is a pill: the circuits', the print job's, the install's.

## 0.138.0

- Changed: a page's tabs are part of its address — Energy's Solar and Circuits are `/energy/solar` and `/energy/circuits`, Weather's Hourly, Daily and Radar `/weather/hourly`, `/weather/daily` and `/weather/radar`, and a phone's Settings tabs `/control/views`, `/control/display` and `/control/device` — so a tab can be bookmarked, shared and sent to a frame, and a reload comes back to it. The page's plain address opens its first tab; the old `?tab=` addresses and `/power`, `/solar` and `/radar` still land on theirs.
- Changed: while Frame14 installs, the Software card's bar no longer waits for a percentage from Home Assistant — none came — and shows the install under way instead.
- Added: on the Energy page's Circuits tab, a circuit that is drawing power has a soft highlight running along its bar, left to right, the way the power flow's dots run along their wires; an idle circuit's bar is still.

## 0.137.0

- Added: the frames can set their own brightness from the tablet's light sensor. On the Settings page's Screen card (a phone's and the frame's), **Adjust to the room** turns it on, and a range slider sets the dimmest level, for a dark room, and the brightest, for a bright one — in between, the brightness follows the room's light the way the eye does, so a lamp coming on in the evening lifts it a little and daylight lifts it a lot. The card shows the room's light as the frame last read it, so you can see the sensor working before turning it on. The dark hours still win while they last, and moving the brightness slider by hand turns the adjustment off. `PUT /api/screen/auto` sets it for an automation. Fully Kiosk Browser's JavaScript interface has to be on, as for the screen commands.

## 0.136.1

- Changed: nothing on screen — a version to try 0.136.0's install prompt with: its changelog list and the progress bar as Home Assistant installs it.

## 0.136.0

- Added: tapping Install on the Software card now lists what's new in the version waiting in the add-on store — its changelog, as Home Assistant has it — before asking to go ahead.
- Added: while Frame14 installs, the Software card shows the download's progress, whether the install was started there or from Home Assistant's own add-on page.
- Changed: on Home, a tap on the weather card opens the weather over the page again — a drawer on a phone and the frame, a dialog on a desktop — with the conditions now, the next 24 hours and the days ahead, instead of going to the Weather page. The Weather page is still in the navigation, with the radar.

## 0.135.1

- Fixed: on the frame, a drawer stuttered as it slid in, out or under a finger. The page behind a pop-up is now dimmed without the blur — a full-screen blur is what the frame's browser renders slowly, on every frame of the slide — and the drawer moves as one piece instead of being redrawn as it goes.

## 0.135.0

- Changed: the frame's pop-ups are drawers from the bottom of the screen too, as a phone's have been since 0.134 — a thermostat, a light, a fan, the energy detail, the voice assistant and the "Stop the print?" and "Install?" questions. A desktop keeps its pop-ups in the middle.
- Changed: the thermostat's drawer is as tall as its controls, like every other, instead of the whole screen.
- Changed: the page behind a pop-up — a drawer or a desktop's dialog — is blurred less, a soft dimming rather than a wash.
- Added: a drawer closes with a swipe down, as in a native app — it follows the finger, and lets go past a short way (or a flick) it slides off; short of that it springs back. A drag on a slider, the thermostat's dial or the mode selector still works those, and a drawer whose contents have been scrolled down scrolls back up first.
- Fixed: a drawer slides down to close instead of fading out, and a light's drawer keeps its controls while it goes — it used to empty itself and send a bare title bar away.

## 0.134.0

- Changed: on a phone, every pop-up is now a drawer that comes in from the bottom of the screen instead of a box in the middle: a thermostat (still the whole screen), a light, a fan, the energy detail, the voice assistant and the "Stop the print?" and "Install?" questions. A drawer is as tall as what it holds and stops short of the status bar; a taller one scrolls. The frame and a desktop keep their pop-ups as they were.

## 0.133.0

- Changed: on a phone, the thermostat's dialog — from the Home card's tiles and the Climate page — fills the screen instead of floating over the page, with the dial and its controls in the middle. On the frame and a desktop it's the dialog it was. Its close button is now a small square button beside the thermostat's name, the same as the header's mic, everywhere.

## 0.132.0

- Added: − and + buttons on the thermostat's dial, under the reading, wherever the thermostat opens — the Home card's tiles and the Climate page. Each tap moves the target a degree at once, and the new target goes to the thermostat a moment after the last tap, so tapping 68 up to 72 sends one change, not four. They aren't there while a thermostat is off or only running its fan, as the dial's arc isn't.

## 0.131.1

- Fixed: on an iPhone — in Safari and the home-screen app — the Energy page's month card was squeezed to its header: its figures ran out of the card and the chart was cut off under the navigation. The page now grows and scrolls to it, as it always did in other browsers. The Weather page's hourly chart was cut off the same way, and shows now too.

## 0.131.0

- Added: the frames' screen brightness, on the Settings page's Screen card — a slider, live as it is dragged, through Fully Kiosk Browser's JavaScript interface on each frame, from a phone or from the frame itself (not from a desktop). The level is kept by the add-on and comes back after the dark hours. `GET /api/screen/brightness/:level` (0 to 255) sets it for a Home Assistant `rest_command`; a frame reports its own brightness as it arrives, so the slider starts where the screen is. For a level to hold, the tablet's adaptive brightness has to be off.
- Added: dark hours, on the same card (a phone's and the frame's, not a desktop's): a range during which the frames' screen is at its darkest — the lowest backlight, not off — and the brightness set comes back at its end. The add-on runs it like the schedule, so it happens whether or not a remote is open; a screen woken during the dark hours comes up dark. `PUT /api/screen/dark` sets it.
- Changed: on Home, the Teams and Climate cards say something beside their titles in grey, as the Calendar card does with its count, so a collapsed card still tells you something: Teams says who's playing, away first ("FSU vs MIA"), and Climate the rooms' temperatures, coolest to warmest ("64–75°").

## 0.130.0

- Added: on a frame, a power button at the header's right, after the mic, turns the frames' screen off — the same call as the Screen card's switch, so the card on every device shows it off — and kitchen motion or the schedule's on-time brings it back. A remote (a phone) has no button: its screen is its own.

## 0.129.0

- Added: Home Assistant can turn the frames' screen off and on through the add-on — `GET /api/screen/off` and `GET /api/screen/on` — instead of through Fully Kiosk Browser's Remote Admin API, whose entities kept dropping offline. A frame running in Fully gets the command over its own connection to the add-on and asks Fully to switch the screen; a remote and any other browser ignore it. In Fully, turn on **Enable JavaScript Interface** (Advanced Web Settings) and **Prevent Device from Sleep while Screen Off** (Device Management), so the tablet keeps its connection while dark; then point a `rest_command` at each address — the README has the YAML.
- Added: a Screen card on the Settings page (under Display on a phone): a switch that turns the frames' screen off and on, and a schedule — the hours the screen is on — that the add-on keeps and runs itself, so the screen goes off at night and comes on in the morning without a Home Assistant automation. The switch works in between: the screen holds whatever it was last told until the next scheduled time.
- Fixed: a frame sent to the Halloween page stayed there only until someone walked past the kitchen motion sensor, which put every frame back on its usual page. Motion now leaves a frame on Halloween — and on a game or a movie poster — where it is; each of those ends on its own (midnight on Nov 1, the game's final, the movie stopping). A blank frame still wakes onto its last page.
- Fixed: on a landscape screen, the side navigation scrolls when it has more entries than fit — a game day that is also Halloween, on a 1080px-tall screen — instead of cutting Settings off at the bottom.
- Removed: the `screen_type` option (OLED or LCD) from the add-on's configuration. Nothing used it — every page is the same on either — so it's gone from the Configuration tab, and `GET /api` no longer reports it. A value still saved for it is ignored.

## 0.128.1

- Changed: the Halloween greeting sparkles — small glints wink in and out over the letters, and a faint brightening ripples along each word.

## 0.128.0

- Added: a Halloween page, for Oct 30 and 31. "Happy Halloween" in neon tubes — orange, green, violet and pink, a letter each, one of them flickering — under a full moon, twinkling stars and a few bats, over a hill of glowing jack-o'-lanterns and a bare tree; and now and then a witch flies through on her broom. On those two days it is in the navigation (a remote's Navigation card offers it, off until turned on, like Football) and on a remote's Views card, which puts every frame on it; on any other day neither lists it, and a frame still on it at midnight on Nov 1 goes back to Home. Full screen like the movie posters: the navigation hides, and the eye at the corner brings it back. The `/halloween` path works all year for an automation (`GET /api/change/halloween`); the frames are never woken onto it by the motion sensor.

## 0.127.0

- Changed: the 3D printer card on Home is the Printer page's job card in brief. Its header says the print's status (Printing, or Paused in orange) and the time left, so a collapsed card still tells you how it's going; the body shows the model's picture and name over the layer and the finish time, the progress as one figure, and the bar in the status's colour. A tap opens the Printer page. The pop-up it used to open was written for ha-bambulab's sensors and showed dashes for the Bambuddy printer's.
- Changed: on a desktop, the Climate page's thermostat tiles show the room temperature a size larger.
- Changed: every card with a title has an icon beside it, as the Home cards had: the Energy page's Now, Today, month and Circuits cards; Weather's Now, Hourly, daily and Radar; the Printer page's Print job, Camera and Temperatures; the Vacuum page's cards and its map; the Lights page's rooms (and a toggle for Switches); the Calendar page's days; the Cameras page's cameras; the Media page's players; the Settings page's Software, Updates, Navigation, Voice, Views, Display and Album; the doorbell card; and the stand-ins while arranging Home.
- Added: on the Cameras page, the 3D printer's card has the Live badge the other cameras have (Offline when its stream fails), and the printer's icon.
- Fixed: the navigation's highlighted entry no longer jumps to Home — or wherever the frames were sent — while the page stays where it is. It used to follow every view change broadcast, which a remote, and a frame on Settings, don't act on; now it follows the page on screen.

## 0.126.2

- Changed: the add-on's build type-checks the test suite again, with the memory it needs — the build's limit goes from 512 MB to 1 GB — in place of 0.126.1's split type check.

## 0.126.1

- Fixed: 0.126.0 failed to install. The add-on's build type-checked the test suite along with the app and ran out of memory under the limit the build runs with; the build now checks the app alone, and the tests are type-checked by the repository's Tests workflow instead.

## 0.126.0

- Changed: a card on the Home page that expands or collapses (a section opening, data arriving) now moves only the cards under it, in its own columns, down or up. Each card's column is set by its place in the order — press and hold to change it — so no card jumps to another column when a neighbour changes height. A saved layout may sit a little differently at first; arranging it again puts it right.
- Changed: every card has the drop shadow the side navigation has.

## 0.125.0

- Added: a light's tile shows a spinner from the tap until Home Assistant reports the light off (or on), and ignores taps meanwhile. If Home Assistant refuses the call, doesn't answer, or the light never reports the change, the spinner stops and an error toast says why.
- Changed: toasts are quieter. A success, error or warning toast keeps the plain panel face and white text, with a thin border and icon in its colour, instead of being filled green, red or orange.
- Changed: All off on the Lights page leaves the kid's hatch light alone — it's a night light. The button goes away when that is the only light still on.

## 0.124.0

- Changed: on the frame the Climate page's thermostats are the larger tiles a desktop has had since 0.120 — bigger type, more room — two by two on the frame's portrait screen. The phone keeps its squares and the Home card its tiles.

## 0.123.0

- Changed: the Lights page lays its rooms out in columns — three on a desktop, two on a smaller screen such as the frame or a tablet, one on a phone — each row as tall as its tallest room. On a desktop the lights inside a room fit the room's width, so their names aren't cut short.

## 0.122.0

- Added: the Lights page groups the lights by room. The rooms are Home Assistant's areas: each light (and switch) goes under the area it, or its device, is assigned to, and a light in no area sits under "Other lights" (switches in none under "Switches"). Moving a light to another area in Home Assistant regroups it on the page a moment later, with no reload.
- Added: `light_areas` option — list rooms by name (or area id) and every light in them is included, without listing the lights one by one; `light_entities` still works beside it for lights and switches elsewhere. The listed rooms come first on the page, in that order. Set it in the add-on's Configuration tab; it is empty by default, so nothing is added until you do. Lights Home Assistant has disabled or hidden, and config or diagnostic entities such as a plug's indicator LED, are left out.

## 0.121.0

- Changed: the Control page's header no longer shows the version beside Connected — the Software card on the Device tab has this device's, the installed and the latest versions. The Update link still appears there when this page is older than the add-on.

## 0.120.0

- Changed: the Climate page's thermostats on the phone are square tiles — the room's name and mode icon along the top, the temperature and what it's doing along the bottom — and on a desktop they are the wide tiles with larger type and more room, so the row of four fills its card instead of sitting in a thin strip.
- Changed: the Home card's thermostats are the wide tiles again on every device, as before 0.119; the kitchen frame's Climate page is unchanged.

## 0.119.0

- Changed: the thermostats are square tiles on a desktop and on the phone — the room's name and mode icon along the top, the temperature and what it's doing along the bottom — on the Home card and on the Climate page alike. A desktop shows a row of them at a sensible size rather than stretching four across the whole card; the phone has them two by two. The kitchen frame keeps its wide tiles.

## 0.118.1

- Fixed: behind Cloudflare Access (or any sign-in that lives in a cookie) the browser never offered the install, because it asks for the app's manifest without cookies and got the sign-in page instead. The manifest is now requested with the session, so Chrome's and Edge's install button appears at frame's HTTPS address as it should.

## 0.118.0

- Added: Frame14 installs as an app on a desktop. Open it at its HTTPS address in Chrome or Edge and the install button sits at the right end of the address bar (and "Install Frame14" is in the browser's menu); it opens in its own window with the Frame14 icon, the way the iPhone home-screen app does. A plain http:// address never gets the offer, and Safari on a Mac installs from File › Add to Dock instead.
- Fixed: the app's PNG icons had pointed at files that no longer existed since the logo changed, so the installed app, the browser tab and the iPhone home screen made do with whatever the browser could find. The tab icon, the home-screen icon and the app's icons all name the right files again.

## 0.117.1

- Fixed: 0.117.0 changed nothing in Safari after all. Now, in Safari on an iPhone (the site in the browser, not the home-screen app), the page scrolls as a web page does, so Safari shrinks its bar as you scroll and the content runs on under it; the header and the navigation bar stay put above Safari's bar. The home-screen app is unchanged.

## 0.117.0

- Changed: in Safari on an iPhone (the site in the browser, not the home-screen app) the page runs on under Safari's bar, as any site does, so the bar shows the cards through its glass instead of a black strip. The navigation bar stays above Safari's, and the last card still scrolls clear of both.

## 0.116.1

- Changed: every toast has a close button, so any of them can be put away rather than waited out.

## 0.116.0

- Added: a Check for updates button on the Software card. It does what Home Assistant's own "Check for updates" does, without opening Home Assistant: the add-on store is reloaded and the card says whether a newer Frame14 is there, ready to install from the card. Home Assistant checks on its own every few hours; this is for a version just published.

## 0.115.2

- Fixed: on an iPhone the bottom bar sat a status bar's height above the screen's bottom, with black beneath it, since 0.114.0. The app measured its height from the area below the status bar; it measures the whole window again.

## 0.115.1

- Changed: nothing on screen. A release to try the Software card against: it should show 0.115.1 as available and install it from the card.

## 0.115.0

- Added: the Software card's new version can be installed from the card: an Install button asks first, then Home Assistant downloads the version and restarts the add-on. Every screen loses Frame14 for a minute or so, and each device then refreshes to the new version, or offers to, as it does after any update.

## 0.114.0

- Fixed: on a phone the bottom bar could end up two thirds of the way down the screen with black beneath it. The app sized itself to the visual viewport, which iOS shrinks for the keyboard, a pinch and some system sheets, and a change it never saw the end of left it stuck; it now sizes itself to the screen's layout and checks again whenever it comes back into view.
- Changed: pinch zoom is off everywhere.

## 0.113.0

- Added: a Software card on the Control page (first on a phone's Device tab): the version this device is running, the version installed, and the latest in Home Assistant's add-on store. When a newer Frame14 is published and the store has it, the card says "Update available" with the version and where to install it; it follows Home Assistant live, so it changes as soon as the store refreshes.

## 0.112.0

- Changed: the Home page's Calendar card offers its link to the Calendar page only while Calendar is in this device's navigation; with Calendar turned off in Settings the link is gone. The link is an arrow now, not a chevron like the collapsed cards'.

## 0.111.0

- Fixed: a page scrolled down no longer leaves the next page scrolled too; every page opens at its top.

## 0.110.0

- Changed: the Climate page shows the thermostats as the Home page's Climate card does — a tile each with the room temperature and what it's doing, two or four across as the screen allows, a tap opening the thermostat's controls — in place of a full card per thermostat with the dial, mode, fan speed and today's temperature strip open on the page.

## 0.109.0

- Changed: the navigation's default order is now Home, Lights, Climate, Photos, Energy, Weather, Printer, Vacuum, Cameras, Calendar, Football, Settings (Clock after Home on a frame), and on a phone only Home, Lights, Climate, Photos and Settings start on; the rest are off until turned on in Settings. A device whose navigation was never arranged follows the defaults; one that was keeps its own.
- Removed: the Media page, for now. It is out of the navigation and the remote's Views; the code stays, commented out.

## 0.108.0

- Added: the Home page's Energy card header carries the solar coverage figure — how much of today's use the solar has covered — as a tag beside the grid tag, so it reads with the card collapsed too.

## 0.107.0

- Changed: the app's files are compressed once, at build time, at the highest level, and sent as they are — a tenth smaller again than compressing them on the way out — and the API's answers are compressed harder. The socket's messages stay as they are: a few hundred bytes each, under the size compression pays for.

## 0.106.0

- Changed: the launch logo is shown only when the launch needs the time. On a device whose last launch was quick, the page stays blank for up to a moment and then appears whole, with no logo and no hand-off; the logo and its hand-off come up only if that moment runs out, and always on a device's first launch.

## 0.105.0

- Changed: the app starts faster. The page opens on what it last knew — the weather, thermostats, energy, calendar and entity states from the last visit, kept on the device — and refreshes them as the live answers come in, instead of opening on placeholders; the first launch after an update still starts from nothing. The app's own files are kept by the browser between launches and sent compressed when they are needed, the socket connects as a WebSocket straight away, and the burst of entity states that follows a connect is drawn in one go rather than one at a time.

## 0.104.0

- Added: an All off button in the Fans card's header while a fan is on, like the Climate card's: it turns off every fan that's on.

## 0.103.0

- Removed: the desktop footer from 0.102.0 (the version, Home Assistant and connection tags along the bottom of the screen). The side rail and the page have their room back. Frame14's version and the connection are still in the header's connection menu, and the version on the Control page.

## 0.102.0

- Added: on a desktop, a footer along the bottom of the screen, the header's height and on its frost, with the system in tags: this Frame14's version (and the installed one when the page is running an older build), Home Assistant Core's version, Home Assistant OS's, and the connection at the right (red when the server's link to Home Assistant is down). It comes and goes with the nav, the side rail stops above it, and it is veiled with the header while the Home page is being arranged.

## 0.101.0

- Changed: the Lights page's tiles are in alphabetical order, by the name each tile shows.

## 0.100.0

- Changed: the Home page's Fans card is reworked. Each fan is a tile laid out like the thermostat tiles: its name and the fan icon (spinning while it runs), then the speed and what it's doing, with a teal ring and status while it's on and a grey Off badge otherwise. The tiles take their columns from the card's width, as the thermostats do, and a tap still opens the fan's controls.

## 0.99.0

- Added: on a phone, the Home page's weather card shows today's high and low under the temperature.

## 0.98.1

- Fixed: rain chances in the hourly and daily forecasts are whole numbers ("58%"), not "57.99999999%".

## 0.98.0

- Added: cards on the Home page can be hidden. While arranging (press and hold), every card has an eye at its top-left corner: the crossed-out eye takes the card off the page, and the card stays as a dashed stand-in while arranging, where an open eye brings it back. Hidden cards are saved with this device's layout, and Reset shows them all again.
- Changed: while the Home page is being arranged, the header and the nav are blurred, dimmed and out of reach until Done, so a stray tap can't leave the page mid-arrange.

## 0.97.0

- Changed: a tap on the Home page's weather card opens the Weather page, instead of a forecast dialog over the Home page.

## 0.96.0

- Added: an Updates card on the Control page, above Navigation (in the Device tab on a phone), with a "Refresh automatically" switch for this device. On, the page reloads itself as soon as a new version is installed — once per version, so a reload that still comes up old falls back to the notice. Off, as before, the notice with the Refresh button asks first. Turning it on while an update is waiting takes it at once.

## 0.95.1

- Fixed: on a phone the printer's camera picture died once the app had sat in the background a while, and stayed dead until the page changed. The camera now asks for a fresh stream whenever the app comes back to the front.

## 0.95.0

- Added: a Chamber light switch on the Printer page, at the right of the Camera card's header (the Print job card's when the printer has no camera). It shows while Home Assistant has the printer's chamber light — ha-bambulab's light or Bambuddy's switch — and holds the asked-for state until the printer reports it.

## 0.94.0

- Added: the Energy page's Solar tab opens with a Today card above the month chart — how much of the day's use the solar has covered, the day's solar and home totals, and today's power curve, as the Home energy card shows them, with the curve readable by touch like the month chart. It collapses, so the month chart can have the height back.
- Changed: on a desktop the Energy page scrolls, since the two Solar cards are taller than a landscape screen.

## 0.93.0

- Added: the Lights page shows skeleton tiles, one per light, while their states are on their way, instead of an empty page until they arrive.

## 0.92.0

- Added: the 3D printer's camera shows a skeleton placeholder filling its picture while the stream starts, in place of the spinner.

## 0.91.1

- Fixed: the 3D printer's nozzle, bed and chamber temperatures are in °C, as the printer and the slicer have them, instead of the °F Home Assistant converts them to; the unit is written out ("220°C").

## 0.91.0

- Changed: the desktop's row of lights along the bottom of the screen is off for now, and so is its Show lights strip switch in Settings. The page has the room back; the front-door pop-up and the arranging bar sit at the bottom edge again. The code stays, commented out, in case it comes back.

## 0.90.0

- Added: the desktop header shows the date beside the clock, as the macOS menu bar does: "Mon Oct 26  12:23 PM".

## 0.89.0

- Added: on a desktop the Weather page lays everything out at once instead of behind tabs, and makes use of the width: the current conditions in one band (the temperature and condition at the left, the figures at the right) over the hourly chart and strip, the 10-day forecast in a column beside them, and the radar across the bottom. The page scrolls to the radar, and the old Radar link lands on it. A phone and the frame keep the tabs.

## 0.88.2

- Fixed: the header's running-printer icon is now the same 3D printer nozzle the left navigation uses, instead of a different hand-drawn one.

## 0.88.1

- Fixed: the Climate page puts all four thermostats in one row on a desktop. They sat 2x2 on a laptop because each card asked for more width than four of them could have across the page; the dial shrinks to its card, so the cards now ask for less. The frame keeps 2x2 and a phone one column.
- Changed: the Heat / Cool / Fan / Off control fits a narrow thermostat card instead of running past its edges: with four cards across on a laptop, and in a phone's thermostat dialog, its four segments share the card's width equally; in a very narrow one they keep their words and drop their icons.

## 0.88.0

- Added: the header shows a hairline along its bottom edge while the page has scrolled under it, as an iOS bar does, and loses it again at the top. It is drawn over the header's own last pixel, so nothing on the page moves when it comes or goes.

## 0.87.0

- Changed: the dots on the power flow's wires run at the pace of the power on them, where every wire ran at one pace: the solar wire by what the panels are making, the grid wire by what is coming in from the grid or going out to it. 1 kW runs as before; four times the power is twice the pace (a few hundred watts still visibly moves, several kilowatts don't blur), from a crawl at 60 W and under to the fastest at 9 kW and over. A new reading changes the pace without the dots jumping.

## 0.86.0

- Added: on a desktop, Settings' Display card has a Show lights strip switch for the row of lights along the bottom of the screen. Off, the strip slides away and the page takes the room. It is this computer's own setting; the strip only shows on desktops, so the switch only appears there.

## 0.85.1

- Fixed: the header's row is back where it was, 1.25rem under an iPhone's status bar. 0.85.0 docked it against the status bar, which wasn't asked for; only the frost was. The frost stays.

## 0.85.0

- Changed: the frame's bottom bar has six slots — five entries and More — where it had a phone's five; a nav of six or fewer now shows whole, and a longer one keeps its first five and puts the rest under More. A phone's bar keeps its five slots (four and More). Settings' Navigation card counts and badges by this device's bar.
- Changed: the header is frosted like the bottom bar — the page's colour at 72% over the same 8px blur — so a card scrolling under it shows through as it does under the nav, instead of being cut off at an opaque edge.
- Changed: on an iPhone the header's row docks right under the status bar again, so the status bar and the row make one frosted band as a native navigation bar does. Since 0.56 the row had sat 1.25rem lower, clear of a band iOS blurred under the status bar.

## 0.84.0

- Removed: the BirdNET-Go detection chip and its `bird_species_entity` option — BirdNET isn't running any more, and the chip had been switched off since the Home header was redesigned. The add-on ignores the option if it is still in its Configuration; delete it there when convenient.

## 0.83.0

- Added: a Media page (`/media`), in the nav after Calendar on every device and among a remote's Views (opening on the remote itself, like Lights). A card per media player: what is playing with its artwork, the artist and album or the series and episode, and the progress through it; then the controls the player supports — previous, play / pause, next, stop, power — the volume with a mute button, and the source.
- Added: `media_player_entities`, an add-on option listing the Media page's players. It is empty by default, when the page shows the marquee's `media_player_entity` (the Plex player); add the TV and the speakers in the add-on's Configuration.
- Changed: `/api/marquee/art` takes `?entity=` for one of the configured players (the Plex poster path stays the marquee player's). The media controls go through the socket as the vacuum's do, for the configured players only.

## 0.82.0

- Added: a Cameras page (`/cameras`): every picture of the house on one page — a card per camera with its live stream (Home Assistant's HLS, as the doorbell card plays it), falling back to a still every five seconds when the stream won't start, a Live / Stills / Offline badge and a retry; the 3D printer's camera while it has one; and each vacuum's map. In the nav after Vacuum on the frame; offered on remotes but off in their nav until turned on, like Printer and Vacuum, and among a remote's Views, which puts the frames on it. Automations can use `/api/change/cameras`.
- Added: `camera_entities`, an add-on option listing the Cameras page's cameras. It is empty by default, when the page shows the doorbell's `camera_entity`; add `camera.front_porch_rtsp` and the rest in the add-on's Configuration.
- Changed: `/api/camera/hls`, `/api/camera/stream` and `/api/camera/snapshot` take `?entity=` for one of the configured cameras; without it they mean the doorbell camera, as before.

## 0.81.0

- Added: a Calendar page (`/calendar`), in the nav after Weather on every device and among a remote's Views (opening on the remote itself, like Lights). The next two weeks as a card per day — Today, Tomorrow, then "Mon, Oct 27" — each with its events (the time or "all day", an event that has ended struck through) and, with more than one calendar, each event's calendar as a coloured badge; a free day is a header alone, so a free day reads as free. An all-day event that spans days appears on each. The header counts the fortnight's events and names the calendars. One across on a phone, two on the frame, more on a wide desktop.
- Added: the chevron in the Home calendar card's header opens the Calendar page.
- Added: `/api/home/calendar/agenda?days=14`, every calendar's events for the next days, bucketed by local day.

## 0.80.0

- Added: a Weather page (`/weather`), in the nav where Radar was — and on every device now, where Radar was the frame's alone. A collapsible Now card has the conditions (the icon, the temperature, the condition, today's high and low), the forecast's advisories and the figures the weather entity reports (feels like, humidity, wind with its compass point, pressure, visibility, UV index). Under it three tabs: Hourly (the next 24 hours as a temperature line with each hour's rain chance as a bar, over the hour-by-hour strip, which scrolls sideways), Daily (the days ahead, as in the forecast dialog) and Radar (the interactive map that was the Radar page). A remote's Views has Weather in Radar's place; like Lights it opens on the remote itself.
- Added: advisories, read from the WeatherKit forecast the page already has — the same signals the Home Assistant weather automations watch: a freeze in the next two nights, thunderstorms, snow or sleet, high winds (30 mph and up), a 15° drop within six hours, and rain on the way (a 50% chance and up while it isn't raining). The NWS integration is disabled and WeatherKit carries no alerts, so these are derived from the forecast, not official warnings.
- Changed: `/radar` redirects to the Weather page's Radar tab (`/weather?tab=radar`), so `/api/change/radar` and bookmarks still work, and a saved nav layout keeps Weather in Radar's place. On the frame the map now sits inside the page gutter with the cards' corners, as it did on a desktop, rather than edge to edge.
- Changed: `/api/home/weather` also returns the next 24 hours (`forecastHours`) and the entity's apparent temperature, wind (speed, unit, bearing), pressure, visibility and UV index.

## 0.79.0

- Added: a Climate page (`/climate`), in the nav after Lights on every device and among a remote's Views (where, like Lights, it opens on the remote itself). Each thermostat is a card: the dial, mode and fan-speed controls the Home card's dialog has, its status in the header ("Heating to 70°" in the mode's colour while it runs), and today's room temperature since midnight as a strip under the controls — the target as a dashed step, the quarter hours it heated or cooled tinted orange or blue, the day's low and high above it. The page header counts the units that are on and carries All off. An automation can put a frame on it with `/api/change/climate`.
- Added: the room's humidity under the dial's reading ("Indoor 64° · 46% humidity"), on the page and in the Home card's dialog, when the thermostat reports one.
- Added: `/api/home/climate/history`, today's room temperature, target and heating / cooling per quarter hour for each configured thermostat, from Home Assistant's history (so the recorder's keep-days must cover today, which the default ten do).

## 0.78.0

- Changed: the bottom bar and the left rail are frosted. They keep the cards' colour, but at 72%, over a blur (8px) of whatever scrolls beneath — the classic tab-bar material, not Liquid Glass: no refraction or highlight. The desktop lights strip stays opaque. On Home nothing passes under the rail, so its frost shows on full-bleed views and behind dialogs.

## 0.77.0

- Changed: the thermostats are the LocalThings ones (`climate.samsung_airconditioner_*`, local control of the Samsung mini splits) instead of SmartThings'. The add-on's `climate_entities` default lists them; an add-on that was configured before keeps its own list, so swap the four ids in its Configuration.
- Added: `climate_names`, labels for thermostats by entity id, since LocalThings names its entities after the device ("Localthings 1st FLR AC"). The default names the four as before: 1st, 2nd and 3rd Floor AC and Master Room AC. A thermostat without an entry still shows its Home Assistant name.

## 0.76.2

- Changed: the house's ring is a little heavier than the other nodes' edges — 3px on the card, 4px in the dialog and on the Energy page — so it reads as a gauge beside them.

## 0.76.1

- Changed: the house's ring is today's figure — how much of the day's use the solar has covered, the number under the diagram on the card — rather than the share of the draw right now. Past 100% it goes round again in green over the yellow, as the figure turns green: a 150% day is a full yellow ring with a green half over it, a 200% day all green.

## 0.76.0

- Added: the house in the power flow (the Energy card, its dialog, and the Energy page's Now card) wears a ring: how much of what the house is drawing right now the panels are covering, in solar yellow from the top clockwise, the rest the edge's grey. It's full whenever the panels make at least what the house uses (so all the while power is going out to the grid), part of the way round when the grid makes up the rest, and plain at night. It moves as the figures change.

## 0.75.0

- Changed: Solar and Power are one page, Energy, with the Home card's bolt in the nav. At the top is the Now card from Solar — the power flow from the Home energy card, the grid figure in its header, collapsible — and under it two tabs: Solar, the month or year chart as it was, and Circuits, the per-circuit breakdown that was the Power page.
- Changed: the Solar chart's controls moved from the page's header into the chart card's own: the month or year between its arrows at the left, Total / Daily and Month / Year at the right (on their own row on a phone).
- Removed: the Solar · Grid · Home figures that headed the Power page; the Now card's power flow shows the same three.
- Changed: a device whose nav was rearranged keeps Energy where Solar (or Power) was. The old /solar and /power addresses still open the Energy page, on the Solar or the Circuits tab, so automations that send a panel there keep working.

## 0.74.0

- Changed: the Solar page is drawn like the new Energy card. A Now card at the top shows the power flow — the panels, the house and the grid with dots running along the wires the way the power is going, the live kilowatts under each — with the grid figure in its header, and it can be collapsed. The month or year is one card: how much of the period's use the solar covered as the big figure (green past 100%), the two totals keyed to the lines, and the chart in the same style — solar over its wash and the house's use in grey, on a kWh scale with gridlines, the lines ending where the period has got to, with a dot on each. Total still draws the running totals and Daily each day's (or each month's) own.
- Changed: point at, drag across or arrow through the chart to read a day or month: the keys show its values and its name appears at the right, with its average temperature in Daily. Idle, Daily names the best day or month. The old tooltip is gone.
- Changed: the temperature is no longer drawn as a line over the chart (it was on a made-up scale); it reads out with the day instead.

## 0.73.0

- Changed: the Energy card on Home. Its body is now the Energy dialog's power flow at a smaller size — the panels, the house and the grid as round nodes, with dots running along the wires the way the power is going right now, in the flow's colour (yellow from the panels, green out to the grid, orange in from it) — with the live kilowatts under each node. Below it, how much of today's use the solar covered is the one big figure (green once it passes 100%), beside a strip of today's power curve: solar over its wash and the house's use, midnight to midnight, ending at the values now. The two day totals sit over the strip, keyed by the panel and house icons. The progress bar is gone. The card is a little taller than it was; a tap on the body still opens the dialog with the full chart.
- Changed: today's curve is fetched whenever Home is up (every five minutes), not only while the Energy dialog is open, so the dialog's chart is there as soon as it opens. The launch animation waits for it too (within its usual limit).

## 0.72.0

- Changed: the bottom bar never holds more than five buttons. With five views or fewer they all show; with more, the first four show and More takes the fifth place with the rest. It used to show five plus More.
- Changed: on an iPhone the bottom bar sits flush with the screen's sides and bottom, its bottom corners following the screen's, with only a top edge. Its buttons stay where they were. On the frame and on desktops the bar still floats a gap in from the edges.

## 0.71.0

- Changed: the nav no longer fills the current entry with a grey pill. The view on screen is marked only by its icon and label being bright, with the other entries dimmed. The same goes for the bottom bar, the side rail and the rows of the More menu.
- Changed: in dark mode, cards and the navigation are the grey of iOS's grouped lists (the Settings app's groups on black, #1C1C1E) instead of #23242b. Their edge is unchanged.
- Added: tap the connection icon in the header for a small menu about the connection: whether Frame14 is connected and since when, the round trip to the server, the transport, this device's IP address as the server sees it, the server's address, whether the server is connected to Home Assistant, and the version (and the newer installed one, if there is one).
- Added: tap a running appliance's icon in the header (washer, dryer, dishwasher, 3D printer, vacuum) for a small menu with its status, how long it has been running and since when. The printer's also shows its progress and time left.

## 0.70.0

- Changed: the connection icon in the header. While Frame14 is connecting — when it first loads, and after the connection drops — it's grey, and the Wi-Fi arcs light up one after another from the dot outwards, like an iPhone searching for a network. It used to show the red disconnected icon straight away. It goes red only after a minute without getting through, and green as soon as it connects.
- Changed: the connection in Settings says Connecting… or Reconnecting… in grey during that minute, instead of Disconnected.

## 0.69.0

- Added: a launch animation. As Frame14 loads, the app icon builds itself on the page's black (white in Bright): the house appears from its peak down, the framed photo grows into it, and the hills rise inside. When the page is ready the icon lifts away, and the Home cards rise into place one after another.
- Changed: on first load, Home waits until every card has its data, including the Teams, printer and lights that arrive live. Cards no longer pop in one at a time or move around after the page appears. It waits at most 3 seconds after the app starts; after that, a card that's still loading shows its placeholder.
- Fixed: the screen flashed white while the app loaded, even in dark mode. It's now black (or white in Bright) from the first moment.
- The blank screen stays black when it reloads, with no icon. With reduced motion turned on, the icon appears complete and the page fades in.

## 0.68.1

- No changes to the app: this release exists to try out the new-version notice from 0.68.0. An open Frame14 page should show "New version available" with a Refresh button, and Settings an Update link next to v0.68.0.

## 0.68.0

- Added: when the add-on updates while Frame14 is open, a notice says a new version is installed, with a Refresh button. It appears once per new version, on every device, including the frame.
- Added: Settings shows the version the app is actually running. When a newer one is installed, an Update link next to it reloads into it, so on an iPhone you no longer have to close the app fully to get the new version.

## 0.67.0

- Removed: the "Printer idle" and "Vacuum docked" chips at the bottom of Home. An idle printer or vacuum no longer shows on Home at all.
- Added: a vacuum icon in the header while a vacuum is cleaning or returning to its dock, next to the printer icon that already shows while a print runs. Both are green, like the washer, dryer and dishwasher icons, and disappear when the appliance is idle.

## 0.66.0

- Changed: the energy detail (tap the Energy card on Home) is redesigned. "Now" shows where the power is going: solar into the house, and the rest out to the grid, or the grid making up the difference, with moving dots on each line in the direction it flows. "Today" draws the day's solar and home use as a chart, with the day's solar peak; drag across it (or point at it) to read any quarter hour. Under the chart, what the panels produced is split into what the house used and what went to the grid, and what the house used into what came from solar and what came from the grid.
- Added: `/api/energy/today`, today's solar and home power in quarter hours (from Home Assistant's 5-minute statistics) and how much of the day's solar the house used itself.
- Changed: on a phone, Settings puts its sections in tabs: Views, Display (theme, navigation, refresh and the album) and Device (this phone's navigation and voice). The frame, tablets and desktop browsers keep the single page.
- No add-on options were added or changed: the chart uses the existing current power entities.

## 0.65.1

- Fixed: on an iPhone, the forecast dialog's close button sat under the status bar and couldn't be tapped, so the dialog couldn't be closed. Dialogs now keep clear of the status bar and the home indicator, and a dialog taller than the screen scrolls its contents while the title and close button stay in place. The same applies to the energy and printer details.

## 0.65.0

- Added: tap the time and weather card on Home to see the forecast. It shows the weather now with today's high and low, the next eight hours, and the next ten days, each with its rain chance, low and high, and a bar showing where the day's range falls in the week. The weather card on a phone and the Weather card on a desktop open it too.

## 0.64.0

- Added: a 3D printer page (Printer in the nav). It shows the printer's status, its camera live, the current job (model thumbnail, name, progress, layer, time left and when it should finish) and the nozzle, bed and chamber temperatures. While a print runs you can pause or resume it, and stop it after a confirmation.
- Added: a vacuum page (Vacuum in the nav). It shows the vacuum's battery, state and any error; the current clean's progress, area and time; when it last ran; and its map. It also shows wear on the brushes, filter and sensors, with overdue parts flagged. Clean, Pause, Resume, Dock and Locate buttons and a suction setting control the vacuum.
- Added: Settings has a Navigation card. Drag a tab's handle to change its place in the nav, and use its switch to show or hide it. Home always stays first, and Settings can move but stays shown. Each device keeps its own order, and Reset goes back to the default.
- Changed: the bottom navigation bar shows up to five tabs. With more, it shows the first five and a More tab that opens the rest as a menu above the bar. The side rail in landscape still shows every tab.
- Changed: Printer and Vacuum are in the nav on the frame and desktop browsers. On a phone used as a remote they're off until you turn them on in Settings. The remote's Views grid can also put the frames on either page.
- Changed: the 3D printer card on Home uses a 3D printer icon.
- No add-on options were added or changed: the pages use the existing printer status and vacuum entities.

## 0.63.3

- Changed: on an iPhone, the bottom navigation bar sits close in to the screen's edges, has a flat top, and its bottom corners follow the curve of the screen's corners. Its buttons sit a little higher, above the home indicator, so the Home and Settings labels stay clear of the curve. On the frame and in a browser window it's unchanged.

## 0.63.2

- Changed: the mic button in the header moved from beside the Frame14 name to the right, after the status icons. On a desktop it sits just before the time.

## 0.63.1

- Fixed: a phone in remote mode no longer jumps to another view when the frames change view. That includes the frame waking on kitchen motion (which kept pulling the phone to Photos), a game kicking off, a movie starting, or another device's navigation. The phone stays wherever you are.
- Changed: picking a photo on the phone only changes the photo. A frame on Photos shows it right away. A frame on another view stays where it is and starts from that photo the next time it goes to Photos.

## 0.63.0

- Added: on a phone in remote mode, a Photos tab with every photo in the album as a grid and the album picker on top. The photo the frame is showing is highlighted; tap any photo to show it on the frame, which switches to Photos if it's on another view.
- Changed: the slideshow shows the album in order instead of at random, so it goes through every photo before it repeats one. The order is the album's own, as Immich shows it: by date taken, newest first unless the album is set to oldest first. Each device picks up where it left off, rather than starting over when it comes back to Photos. Every photo gets its full 30 seconds, including one put up by a tap or from the remote.
- Changed: on the frame and phones, the time and temperature on Photos are the same size as Home's clock. On a desktop they stay the smaller size.
- Changed: hiding the navigation (the eye button, or Show navigation in Settings) only hides it on frame-mode devices. A phone in remote mode always keeps its navigation, and has no eye button on Photos and the movie poster. Its Show navigation switch still hides and shows the frame's.

## 0.62.0

- Added: on a desktop, Home's first card is a weather card in place of the big clock (the header already shows the time): the temperature and conditions now, today's high and low, and the next 8 hours with the chance of rain.
- Changed: cards and the navigation are a slightly darker, cooler grey in dark mode (#23242b).
- Changed: the header is attached to the top of the screen again, on the page's own black (or white), as before 0.61.0, but without the line along its bottom edge. The mic stays in it.

## 0.61.2

- Changed: the header lines up with the cards again on phones, instead of with the bottom navigation bar.

## 0.61.1

- Changed: on phones, the space between and around cards is a little wider (8px instead of 4px).
- Changed: on phones, the mic is in the header beside the name, like on the frame and desktop, instead of a floating button.
- Changed: in portrait, the header is inset from the sides by the same amount as the bottom navigation bar.

## 0.61.0

- Changed: the header floats like the navigation, a slim bar with the cards' rounded corners, inset from the top and sides by the same space as the cards.
- Changed: the frame and tablets use the same wider space between and around cards as a desktop. Only phones keep the narrow spacing.
- Changed: on a desktop, the Clock page sits in a card inside the page spacing, like Photos and Radar, instead of running under the lights strip. The card keeps the clock's black (or white, in Bright) background, and the analog face shrinks to fit it.

## 0.60.2

- Changed: on a desktop, every button in the lights strip is the same width. A long name is cut off with "…" instead of making its button wider; hover to see the whole name.
- Changed: the thermostat tiles in the Climate card have the same rounded corners as the cards.

## 0.60.1

- Changed: `web_ui_url` starts as a placeholder address (`http://192.0.2.10:4000`, which reaches nothing). Set it to your own address on the Configuration tab, or Open Web UI goes nowhere.

## 0.60.0

- Added: a `web_ui_url` option on the Configuration tab, the address you open Frame14 at. The add-on's **Open Web UI** button and its sidebar entry now take the whole tab there.
- Fixed: **Open Web UI** and the sidebar entry showed a "Bad gateway" error, because nothing answered on the port Home Assistant opens them through. If `web_ui_url` is empty, they now say how to set it.

## 0.59.1

- Changed: on a desktop, the lights strip along the bottom is a row of buttons like the side navigation's, each with the bulb over the light's name, instead of on/off switches. Click one to turn it on or off; a light that's on is highlighted like the selected navigation entry, its bulb lit in the light's colour. The strip is a little taller to fit them.

## 0.59.0

- Added: the doorbell pop-up plays the camera's live video through Home Assistant's own live stream (the same one Home Assistant's camera view plays), instead of the still-picture stream, which an RTSP camera without a still-image URL can't produce. If the live stream can't start, it falls back to still pictures and then "Camera unavailable".

## 0.58.1

- Fixed: when the doorbell camera can't be shown, the pop-up says "Camera unavailable" on a black picture instead of an empty (white in dark mode) box with a broken-image icon. It clears as soon as a picture arrives.
- Fixed: while falling back to still pictures, the pop-up asks Home Assistant for one at a time instead of one every second whether or not the last had answered, which piled up slow requests on Home Assistant.
- Fixed: on a desktop, the doorbell pop-up sits above the lights strip instead of covering its right end.

## 0.58.0

- Added: on a desktop, a lights strip along the bottom of the screen: every light and switch as an on/off switch with its bulb and name, in one row (it scrolls sideways when they don't all fit). It sits inside the page spacing and lines up with the side navigation.
- Changed: on a desktop and on the frame, the mic is a button in the header, next to the name, instead of a floating button. Phones keep the floating mic.
- Changed: the voice window no longer writes out the reply; it's spoken (or a tone plays). The text still shows if the reply couldn't be played, so it isn't lost.

## 0.57.3

- Fixed: on a desktop browser, Photos and Radar now sit inside the page like cards, and the header shows the clock. A desktop browser starts in frame mode, and these were wrongly treated as the frame and left full-screen. The kitchen frame (an Android tablet) and phones stay full-screen, with no header clock.
- Fixed: on a framed Photos page, the show/hide navigation button sits inside the card's corner instead of on it.

## 0.57.2

- Changed: the header clock shows only on a desktop (or a tablet held sideways that isn't the frame). Phones have their own clock, and the frame has the large one on Home and Clock.

## 0.57.1

- Changed: Radar works like Photos: on a desktop it sits inside the page like a card (the same spacing around it, rounded corners, a thin border); on the frame and on phones it fills the screen edge to edge.
- Changed: the header clock no longer shows seconds.
- Changed: the default `weather_temperature_entity` (the temperature line on the Solar month and year charts) is now `sensor.weatherkit_temperature`, replacing the OpenWeatherMap sensor. This only changes the default for new installs: an existing install keeps its saved setting, so set it in the add-on's Configuration tab.

## 0.57.0

- Fixed: the temperature at the top right of Photos shows again. When the weather forecast entity (`weather_forecast_entity`) fails, the current weather is still sent and only the forecast is left out, with the reason in the add-on log. Before, the whole weather request failed, which hid the Photos temperature and the hourly forecast.
- Changed: on a desktop (or a tablet held sideways), Photos sits inside the page like a card: the same spacing around it, rounded corners and a thin border. On the frame and on phones it stays full-screen.
- Changed: when a dialog is open (a thermostat, a light, a fan, the forecast, voice), the page behind it is blurred as well as dimmed.

## 0.56.3

- Added: the header's clock shows seconds, each digit rolling over as it changes.
- Added: the Frame14 icon next to the name in the header, at the size of the status icons.
- Changed: every card has the same thin border as the side navigation, so cards stand out from the page in dark mode too.

## 0.56.2

- Changed: the space around the cards now always matches the space between them: 16px on a desktop (and a tablet held sideways), 4px on phones and the frame. The header's icons and the side navigation line up with it.
- Changed: cards and both navigation bars have less rounded corners (12px), and the bottom bar on phones matches the cards instead of being a pill. The selected page's highlight keeps slightly tighter corners that follow the bar's.

## 0.56.1

- Added: the header shows "Frame14" at the left and the time at the right, after the status icons.
- Changed: on a desktop or a tablet held sideways (the four-column Home), cards sit 16px apart again. Phones and the frame in portrait keep the tight 4px gap.

## 0.56.0

- Added: a header across the top of every view, not just Home. It's taller, with larger icons, all at the right: anything running (washer, dryer, dishwasher, 3D printer) and the connection. It shows and hides with the navigation, so Photos and the movie poster stay full-screen.
- Changed: on an iPhone home-screen app the header sits a little lower, clear of the blurred band under the status bar, so its icons are sharp.
- Changed: the version moved from the header to the Settings page, next to the connection status.
- Changed: in landscape (and on desktop) the side navigation floats too: a rail with softly rounded corners, set in from the left edge under the header. The selected page's highlight has slightly tighter corners that follow the rail's, so the two outlines stay evenly spaced.
- Changed: cards sit much closer together and closer to the screen edges: 4px apart and 4px from the edges instead of 16px, on Home and every other page. The header's icons and the landscape side rail line up with the cards' edges; the bottom bar on phones keeps its wider float.
- Changed: cards have less padding on phones, giving their contents more room, and rounder corners that match the side navigation's; the tiles inside them keep their tighter corners.
- Changed: the Lights page is redesigned. Each light is a tile with its icon in a round badge, the brightness ("80%") or "Off", and its full name. A light that's on takes on its own colour (warm whites glow amber, a blue nightlight glows blue) and fills from the left to its brightness.
- Added: press and hold a dimmable light to open its controls: a brightness slider, white presets (Candle, Warm, Neutral, Daylight) for lights that change temperature, and colour presets for colour lights. Each light shows only what it supports.
- Added: the Lights page header shows how many lights are on, with an "All off" button.
- Changed: the BirdNET bird detection badge under the time on Home is hidden for now.
- Changed: on phones, Home's first card is a compact weather card (icon, temperature, condition and humidity in one row) instead of the large date, clock and weather card. Tablets, the frame and desktop keep the large card.

## 0.55.0

- Changed: in portrait the bottom navigation bar floats, like Apple Music's tab bar. It is a rounded capsule set in from the sides of the screen and sitting just above the bottom edge (on an iPhone, just above the home indicator), and the page scrolls on underneath it. The bar is solid, not see-through, and the selected tab is a rounded pill. The landscape side rail is unchanged.
- Changed: on phones the tab labels are a size smaller, so a sixth tab (Football on game day) still fits.
- Fixed: in portrait, the hide/show navigation button on Photos and the movie poster was tucked under the nav bar while the bar was showing. It now sits above the bar.

## 0.54.0

- Added: an "All off" button in the Climate card's header turns off every thermostat that's on. It shows only while at least one is on (in any mode, including auto and dry) and works with the card collapsed too.
- Fixed: on Home, the card under the time and weather no longer sits almost flush against it. Cards measured while the page was still animating in came out short, which took away the gap below them; every card is now evenly spaced.

## 0.53.0

- Added: the 3D printer card works with Bambuddy. Set `printer_status_entity` to Bambuddy's status sensor (for example `sensor.h2s_xxx_status`) and the card, its progress bar, the detail dialog and the printer indicator follow it. ha-bambulab's `sensor.xxx_print_status` keeps working as before.
- Fixed: the printer card and indicator now show while printing when the status is reported in capitals (`RUNNING`, `PAUSE`).
- Changed: with Bambuddy, the detail dialog shows "—" for speed, filament, weight, length and start/end time, which Bambuddy doesn't provide.

## 0.52.0

- Changed: Home no longer turns into one big loading placeholder while it waits for data. Each card shows its own placeholder and fills in as soon as its own data arrives, so the weather can show while the thermostats are still loading. The clock and date show straight away.
- Fixed: a collapsed card no longer opens to a full-size placeholder while Home loads and then snaps shut.

## 0.51.2

- Fixed: since cards turned lighter grey in 0.51.1, some things inside them blended into the card in dark mode: the loading placeholders, the outlines of the view buttons and Refresh displays on Control, and the edges of switches, dropdowns and the thermostat tiles. They are one shade lighter again inside cards.

## 0.51.1

- Changed: in dark mode cards are a lighter grey, so they stand out from the page on the frame's screen instead of nearly blending into it. Rows and buttons inside a card stay darker.

## 0.51.0

- Added: cards on Home can be made wider or narrower. Press and hold a card to start arranging, then pick a width under each card: ¼, ½, ¾ or full on a desktop or a tablet held sideways (four columns), ½ or full on the frame in portrait (two columns). A phone always shows one card per row. The columns show as dashed lanes while you arrange.
- Changed: Home is one grid instead of fixed columns and full-width bands. Cards pack under each other by height, so a short card doesn't leave a gap beside a tall one. Each device remembers its own arrangement for four and for two columns, and an arrangement you made before this version carries over.
- Changed: Reset in the arranging bar puts every card back in its default place and width.

## 0.50.1

- Fixed: in the iPhone home-screen app, the page no longer shows through below the navigation bar. The bar now runs down to the bottom edge of the screen.
- Fixed: in the iPhone home-screen app, content scrolled up no longer shows behind the clock and notch at the top of the screen.
- Changed: the view buttons on Control are rounded rectangles instead of circles.

## 0.50.0

- Changed: light and switch tiles no longer show a checkbox; the lit icon and the yellow tile show what's on. On a phone the tiles sit three across instead of four, and long names wrap instead of being cut off.
- Changed: every button is fully rounded: text buttons are pills and icon buttons are circles, and the segmented controls (such as heat / cool / fan / off) have a pill-shaped track.
- Changed: the digital clock on the Clock page and the time and temperature over Photos now match Home's clock: the same heavy semibold figures, with a smaller am/pm (and seconds on the Clock page). The Clock page is the same size as Home; Photos is about half that size so the picture shows.
- Changed: the clock and outside temperature on Home are larger and use a heavier semibold weight with tighter spacing. They grow with the width of their card, so they fill it on the frame, on a phone and in landscape, and the digits keep a fixed width so the time doesn't shift as it ticks.
- Changed: the dashboard now uses the standard Chakra UI look throughout. Cards have Chakra's own borders and rounded corners, text uses Chakra's type scale, and controls are stock Chakra buttons, tabs, switches, sliders and segmented controls. Card and page layout, and everything the dashboard does, are unchanged.
- Changed: dark mode is Chakra's own dark theme (a near-black background with soft grey cards) rather than pure black, and Bright is Chakra's light theme. Auto still switches between them at 7:00 and 19:00.
- Changed: everything is scaled up as one, so the frame reads like a large tablet page; phones are unaffected.
- Changed: every pop-up — thermostat, fan, energy, 3D printer, forecast and the voice assistant — is a standard Chakra dialog with a title and a close button. Tap outside or press Escape to close it.
- Changed: the thermostat mode selector is a segmented control (Heat / Cool / Fan / Off) and fan speed is a slider. The temperature arc itself still works the same way.
- Changed: the thermostats on Home are compact tiles instead of big round dials, so the Climate card takes about half the room. Each tile shows the unit's name, the room temperature and what it is doing; tap a tile to open the thermostat window.
- Changed: on phones (screens narrower than 768px) cards have tighter padding, the same as Chakra's small card, so more fits on screen. Tablets, desktops and the frame are unchanged.
- Changed: on phones, Home is one column. Every card takes the full width, in the same order as before, instead of being squeezed into two narrow columns. The thermostats there show as two rows of two.
- Changed: on a phone (or any narrow Teams card), the score bug stacks the two teams one above the other with the game time between them, so names and scores are readable instead of tiny.
- Fixed: on a narrow screen the Calendar card's event count ran past the edge of the card. It now moves under the title when there isn't room, and the loading placeholders stay inside their cards too.
- Fixed: on a phone the last bird seen was cut off to "Blue …". The common name now stays whole and the Latin name is shortened instead.
- Changed: cards have smaller, tighter rounded corners, and so do the tiles inside them (thermostats, calendar events, the score bug), so nothing inside a card is rounder than the card itself.
- Changed: a thermostat that is on now has a thick border in its colour around its tile, like the ring in the thermostat window — orange for heat, blue for cool, teal for fan — with its icon and status in that colour. The tile says "Heating to 70°" while it is running and "Heat · set 70°" while it is idle; an off thermostat keeps a plain tile with a grey "Off".
- Changed: the navigation icons are larger and the selected view has a grey highlight.
- Changed: Settings uses segmented controls for device mode and theme, a switch for "Show navigation", and a status dot for the connection.
- Added: a short notification when you refresh displays, change the photo album, or reset the Home layout.
- Added: a red LIVE badge on the Teams card while a game is on, and hover labels on the status icons at the top of Home.
- Changed: the doorbell camera card now shows above an open pop-up instead of underneath it.

## 0.49.0

- Added: rearrange the Home screen. Press and hold any card until the outlines appear, then drag cards to reorder them or move them between columns — in portrait, also into the full-width bands above and below the columns. Tap Done when finished (or leave it; it finishes itself after 90 seconds). Reset puts the original layout back.
- Added: while arranging, cards that are hidden right now (football, rain radar, 3D printer, vacuum) show as labelled stand-ins so they can be placed too.
- Added: the arrangement is saved on each device separately, and portrait and landscape are remembered independently.
- Changed: in portrait the Climate card now ends below its last thermostat, instead of stretching down to match the column beside it.

## 0.48.0

- Changed: a voice command that works now answers with a short chime and a checkmark instead of a spoken sentence — "Turned on the kitchen lights" is no longer read out. Answers to questions, questions back to you, and anything that only partly worked are still spoken, and the reply text still shows on screen either way.
- Added: a low two-note tone plays when a voice request fails, alongside the reason on screen.
- Changed: a reply answered with the chime is no longer played on `assist_speaker` either.

## 0.47.4

- Fixed: the Photos slideshow stayed black after upgrading Immich to 3.x — Immich no longer lists an album's photos where Frame14 looked for them. Photos load again from the album selected in `input_select.smart_frame_album`.

## 0.47.3

- Fixed: the Solar page's chart was missing on any device set to Remote mode (desktop browsers and phones) — only the totals and legend showed. The chart now fills the page there, as it does on the frame.
- Changed: in Remote mode the Timer and Power pages now fill the screen the same way they do on the frame, instead of stopping short of the bottom.

## 0.47.2

- Changed: on the portrait frame the rain radar now sits in the half-width column directly above the energy card, instead of spanning the full width of the screen.
- Added: the radar card can be collapsed — tap its header to fold it away, and it stays collapsed the next time it rains.

## 0.47.1

- Changed: weather now comes from Apple WeatherKit (`weather.systems_weatherkit`) instead of OpenWeatherMap — current conditions, the hourly forecast and the rain radar trigger all read it. The new default only applies to fresh installs: on an existing install, set `weather_entity` and `weather_forecast_entity` to `weather.systems_weatherkit` in the addon's Configuration tab.

## 0.47.0

- Added: rain radar card on the home screen — whenever Home Assistant's current weather is rain (including downpours, thunderstorms and sleet), a Windy radar map appears above the energy card. It goes away again once the rain stops.

## 0.46.0

- Changed: the movie marquee is now for movies only. A TV episode or live TV playing on Plex no longer takes the display over — it stays on whatever view it was showing.
- Changed: if a movie rolls into the next episode, or you switch from a movie to live TV, the marquee hands the display back instead of leaving the old poster up.
- Changed: opening the marquee by hand while a show or live TV is playing says "movies only" rather than showing its artwork.

## 0.45.0

- Changed: the full-screen game now fills the display instead of sitting in the middle with black above and below it. The scores are much larger, and the team blocks, clock and win-probability bar all grow to use the height.
- Changed: each team's name now has a line to itself with the score below it, rather than sharing a line. Long names like "FLORIDA STATE" were being cut off with an ellipsis because the score crowded them out; they fit now, in both the portrait display and a wide browser window.
- Fixed: the down-and-distance tag was drawn narrower than its own text, so it read as "3RD &" with the rest hanging outside the box.
- Fixed: when a team has no logo, the abbreviation shown in its place could spill outside the coloured block and off the edge of the card.

## 0.44.0

- Added: the full-screen game now shows the league and network, the stadium, which side is home and which is away, both records, and — while the game is live — each team's win probability as a percentage next to the bar, not just a coloured sliver.
- Added: a small football against whichever team has the ball, so possession is readable at a glance rather than inferred from where the down and distance sits.
- Fixed: long team names were cut off with an ellipsis ("FLORIDA ST…") because the score was crowding them out. The score is slightly smaller and names now fit.
- Fixed: before kickoff the page showed each team's record twice, and drew three timeout markers for a game that had not started. Timeouts and possession now appear only once the ball is in play, and the record appears once.
- Fixed: the winning team's possession marker stayed on screen after the final whistle.
- Changed: the stadium and network moved from the bottom of the page to a strip across the top, leaving the footer for the situation and the last play.

## 0.43.3

- Added: a Football button in the Views grid on the Settings/remote screen, so you can put the display on the game from your phone. It is always listed there, unlike the Football tab in the navigation bar, which still only appears on the day of a game.

## 0.43.2

- Fixed: the full-screen game was laid out sideways on the display. The teams, score and clock sat in one row across the screen — a shape that suits a wide TV graphic, not a tall panel — so on the frame the team colours became narrow vertical stripes and the names and scores were squeezed into a sliver in the middle. The two teams now stack, one per full-width row, with the clock on a band between them, which is how a scoreboard reads anyway. A wide browser window still gets the side-by-side version.
- Changed: the scoreboard now sits centred on the display at its natural size instead of being stretched down the full height, so the team colour blocks are a reasonable size rather than tall slabs of solid colour — easier to read, and easier on an OLED.

## 0.43.1

- Added: tap the sports card on the home screen to open the full-screen game. On the display it takes the other panels with it, the way the sidebar buttons do; from a phone it just opens on the phone.
- Changed: the Football tab and the full-screen game are now up for the whole day of the game, midnight to midnight, instead of only around kickoff. The run-up in the morning and the rest of the evening after the final are both one tap away.
- Changed: before kickoff the full-screen page is a proper preview — both teams with their records, the kickoff time, how long until it starts, and the network and stadium — rather than the "no game in session" message it used to show until the ball was snapped.
- Note: the display still switches itself over at kickoff, not first thing in the morning, so having the tab up all day does not mean the panel gets taken over all day.

## 0.43.0

- Added: a full-screen scoreboard for the teams you track. When one of them kicks off, the display switches itself to it — team colours and helmets filling the sides, the score at scoreboard size, the quarter and clock between them, and ESPN's win probability as a bar along the bottom that slides as the game swings.
- Added: below the score, the things the small card on the home screen has no room for — the down and distance including the yard line, ESPN's description of the last play, the network showing it, the stadium, and both records.
- Added: a Football tab, which appears half an hour before kickoff and disappears about half an hour after the final. It is only there when there is a game, so tap it any time during one to get back to the scoreboard.
- Changed: about five minutes after the final whistle the display returns to Home on its own. If a movie was playing on Plex when the game started, it goes back to the poster instead.
- Note: no new configuration. This uses the `team_tracker_entities` you already have set; if that list is empty, nothing about the display changes.

## 0.42.0

- Added: a microphone button on the display. Tap it, speak, and the answer is spoken back through the display's own speaker. Speech recognition, the language model and the voice all run on your own Home Assistant — nothing is sent to a cloud service. Tap the button again, tap outside, or press Escape to cancel a turn at any point.
- Added: `assist_pipeline_id` configuration option, naming the Assist pipeline the button runs. Leave it empty and your preferred pipeline is used. To pin a specific one, open Settings → Voice assistants in Home Assistant, click the pipeline, and copy the long id out of the browser's address bar.
- Added: `assist_speaker` configuration option. Leave it empty and the reply is only spoken on the display, which is what you usually want. Set it to a media player (a HomePod, a speaker group) and the reply is played there as well — useful if you want to ask at the kitchen panel and hear the answer in another room.
- Note: the microphone button only appears when the display is loaded over https, you have allowed microphone access, and the configured pipeline exists. If it is missing, check those three in that order.

## 0.41.0

- Changed: on the frame and on phones the thermostats now wrap two across — four units read as 2x2 and the dials get the full width of the climate card instead of being squeezed into one row at the top of it. A wide desktop window, where the card is genuinely wide, still puts them all on one row.
- Changed: the home screen no longer flashes the word "loading" while it waits for Home Assistant. It now draws the real layout in placeholder form — clock and weather, thermostat dials (one per configured thermostat), energy, calendar, fans and status chips — that fades into the live data, so nothing jumps around when it arrives.

## 0.40.1

- Fixed: closing the thermostat dialog after changing the temperature sometimes bounced it back open, forcing a second close. It now stays closed.

## 0.40.0

- Added: front door card — when the porch person sensor trips, a card slides up over whatever the frame is showing, in the bottom-right corner, with the live front-door camera in it. It stays for 30 seconds and then hides itself; tap the X in its corner — or anywhere on the card — to dismiss it sooner. It shows on every screen, including the blank motion-off screen, so you always see who walked up.
- Changed: on a wide desktop browser window the thermostats now sit on a single row instead of wrapping onto a second line. The frame's own portrait layout is unchanged.
- Added: `person_entity` and `camera_entity` configuration options — the person/motion sensor that triggers the card (e.g. `binary_sensor.front_porch_person_detected`) and the camera it shows (e.g. `camera.front_porch_high`). Set them in the addon's Configuration tab after updating; leave either empty and the card never appears.

## 0.39.1

- Fixed: the addon failed to build, so 0.39.0 could not install. Team logos on the sports card are drawn with a plain image element now; the build completes and the card ships as described below.

## 0.39.0

- Added: sports card on the home overview — for each team you track with the TeamTracker integration it draws a college broadcast score bug. Team logos sit on end caps in the school's colours with a helmet stripe in its second colour, AP rank runs ahead of the name, and both scores face a dark centre block holding the period and game clock. Under each name is that team's remaining timeouts, or the down and distance when they have the ball. While the game is live a win-probability rule runs along the bottom in both schools' colours and the play-by-play reads underneath; scores roll over like a stadium scoreboard as they change. Before kickoff it shows the start time, both records, and the stadium; at the final the losing side dims. The card updates as the game does, with no refresh. A game appears in the 24 hours before kickoff and clears about six hours after the final, so the card is off the screen the rest of the week.
- Added: `team_tracker_entities` configuration option, listing the TeamTracker sensors to follow (one per team, e.g. `sensor.teamtracker_fsu`). Set it in the addon's Configuration tab after updating — leave it empty and the card never appears.
- Removed: the hourly forecast strip from the home overview, in both portrait and landscape. Current conditions still show in the header.

## 0.38.0

- Fixed: the energy figures were wrong. "Usage today" read far too high — 21.2 kWh at 10am on a day whose real usage was 16.6 — and yesterday's bar on the solar chart claimed 87.6 kWh against a real 52.3. The inverter's own "energy consumption today" sensor drifts and rolls over on the inverter's clock rather than at local midnight; the daily and monthly totals now come from the lifetime meters, so they match what the Home Assistant energy dashboard shows.
- Fixed: one bogus day on the yearly solar chart (an inverter reboot booked a 14,971 kWh spike in July, inflating the whole month) no longer counts.
- Added: `energy_lifetime_production` and `energy_lifetime_consumption` configuration options, naming the inverter's lifetime energy meters (for Enphase these are `sensor.envoy_<serial>_lifetime_energy_production` / `..._lifetime_energy_consumption`). Set them in the addon's Configuration tab after updating — leave them empty and the totals keep coming from the old "today" sensors.

## 0.37.0

- Changed: the marquee now shows nothing but the poster, filling the whole screen — the title, series or library line, rating, progress bar and time readout are gone. A poster wider or taller than the screen is cropped to fit.
- Fixed: marquee posters are no longer blurry — Home Assistant only hands out a 200x300 thumbnail, which turned to mush filling the screen. Set the new `plex_url` and `plex_token` options in the addon's Configuration tab and the poster is fetched from Plex at full size instead; leave them empty and nothing changes.
- Added: `plex_url` and `plex_token` configuration options. `plex_url` must be the `plex.direct` hostname (`https://10-0-0-5.<server-id>.plex.direct:32400`) — a bare IP address fails certificate validation. Get the token from Plex Web: any item, ... , Get Info, View XML, then copy `X-Plex-Token` out of the URL.

## 0.36.0

- Added: marquee screen — when a movie or show starts playing on Plex, the frame switches itself to a full-screen poster with the title, series or library details, and a progress bar; pausing keeps it up, and stopping sends the frame back to Home
- Added: `media_player_entity` configuration option naming the Plex media player to watch — set this in the addon's Configuration tab after updating, or the marquee stays off
- Added: the eye button hides and shows the navigation bar on the marquee screen, the same way it does on the photo slideshow; the navigation starts hidden there

## 0.35.0

- Added: fan speed slider in the thermostat pop-up — drag or tap the bars under the mode buttons to set the AC's fan mode (auto, low, medium, high, turbo, or whatever your unit reports); the command is sent when you let go
- Changed: the slider dims while the system is off, and is hidden entirely for thermostats that report no fan modes

## 0.34.0

- Changed: the lights, power, solar, timer, and control pages now use the same raised-card layout as the home overview — matching page padding, card corners, and section headers
- Changed: buttons, toggles, and light tiles are filled panels instead of thin outlines, so they stay visible on lower-quality panels
- Changed: cards, chips, and pop-up panels have tighter corners throughout
- Changed: text now uses each device's own system font instead of downloading Inter — the display paints text immediately, even with no internet
- Added: light groups on the lights page are collapsible and remember whether you left them open
- Fixed: controls on those pages were washed out or invisible in bright mode (timer ring, solar chart legend and tooltip, circuit bars, album picker)
- Fixed: on landscape displays the home overview's clock and temperature could overflow their card, clipping the temperature and pushing the degree sign onto its own line

## 0.32.3

- Changed: cards and chips in dark mode use brighter grays, so card edges (time/date, climate) are visible on lower-quality tablet panels
- Changed: muted and faint text is one step brighter, and clock face markers, dividers, and progress-bar tracks lightened to match

## 0.32.2

- Fixed: colors on the home overview
- Fixed: text overflowing its container
- Changed: latest bird detection now shows under the time
