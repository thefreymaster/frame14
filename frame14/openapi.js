export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "Frame14 API",
    version: "1.0.0",
    description:
      "REST API for the Frame14 server. Connected Socket.IO clients can emit `change` and receive `change_view` events to synchronize view changes. A browser's request from another site — its `Sec-Fetch-Site` cross-site or same-site, or, from a browser without that header, an `Origin` that isn't this server's — is refused with a 403 on every route, and its socket isn't accepted (0.151.0); a request with neither header, such as Home Assistant's rest_command, passes.",
  },
  servers: [
    {
      url: "/",
      description: "Current server",
    },
  ],
  tags: [
    {
      name: "Health",
      description: "Basic API status endpoints.",
    },
    {
      name: "Weather",
      description: "Weather data proxied from Home Assistant NWS integration.",
    },
    {
      name: "Climate",
      description: "The configured thermostats and their day, from Home Assistant.",
    },
    {
      name: "Calendar",
      description: "Home Assistant's calendars: today and tomorrow for the Home card, the fortnight for the Calendar page.",
    },
    {
      name: "Photos",
      description: "The frames' photo slideshow: Immich albums through Home Assistant's Immich integration.",
    },
    {
      name: "Marquee",
      description: "Now-playing artwork for the configured media player.",
    },
    {
      name: "Camera",
      description: "Live view of the configured camera, proxied from Home Assistant.",
    },
    {
      name: "Printer",
      description:
        "The 3D printer page's camera and model thumbnail, proxied from Home Assistant. Entity IDs are derived from the configured printer status sensor.",
    },
    {
      name: "Vacuum",
      description: "The configured vacuums and their maps, from Home Assistant.",
    },
    {
      name: "Views",
      description: "Endpoints that broadcast view changes to connected clients.",
    },
    {
      name: "Screen",
      description:
        "The frames' screen, on or off, through the Frame14 app or Fully Kiosk Browser on each frame.",
    },
    {
      name: "Energy",
      description: "Solar production and consumption data proxied from Home Assistant.",
    },
    {
      name: "Assist",
      description:
        "Voice assist and the chat. The spoken turn itself runs over Socket.IO (assist:start / assist:audio / assist:audio_end / assist:cancel, with assist:event and assist:error coming back); these endpoints cover configuration, audio playback and the Chat page's written questions.",
    },
    {
      name: "Speed test",
      description:
        "The Speed test page's measurements (0.167.0): the connection between the device that asks and this server — its Wi-Fi, the LAN, a tunnel — and not the internet beyond it. The page times round trips, then pulls and pushes bytes over several requests at once for a few seconds each, stopping every request when its time is up.",
    },
    {
      name: "Account",
      description:
        "Who is signed in (0.168.0): the people Cloudflare Access named, by the device each is on. The server only reads what Access says; it signs nobody in and refuses nobody.",
    },
    {
      name: "Stocks",
      description:
        "The Stocks page's prices (0.179.0), from Finnhub with the add-on's `finnhub_api_key`, for the tickers in `stock_tickers` — US stocks and ETFs. A page on /stocks hears each change over Socket.IO (`stocks:watch`, then `stocks`, at most one a second): the server holds Finnhub's trades socket open while a page watches, and asks for its quotes every minute — every few seconds while the socket is down (\"delayed\"). A trade sets the price only in the regular session; outside it the price and change are Finnhub's quote's. The key never leaves the server.",
    },
    {
      name: "Commands",
      description:
        "A light, a switch, a thermostat or anything else a page controls, told what to do (0.186.0). The pages send these over Socket.IO (`entity:call`, acked with the same answer); this is the same call for a page that has no socket yet — the screen a launch shows before the app has loaded.",
    },
    {
      name: "Notifications",
      description:
        "Web Push to the devices that turned notifications on in Settings. What is sent comes from Home Assistant: an automation fires the `frame14_notify` event with `title`, `message`, and optionally `tag` (a later notification with the same tag replaces it), `url` (the page a tap opens, a path) and `camera` (a camera entity: the tap opens that camera's still from the moment instead, see Seen).",
    },
    {
      name: "Seen",
      description:
        "What a camera saw when a notification went out (0.178.0). A `frame14_notify` that names a `camera` makes a moment — the camera's still, taken through Home Assistant as the notification goes — and a tap opens /seen/<id>. An automation adds a clip after with the `frame14_clip` event: `tag` (the notification's) and `media` (a path under Home Assistant's /media/ view, such as `/media/local/snapshots/porch.gif`). The newest 20 moments of the last week are kept.",
    },
  ],
  paths: {
    "/api": {
      get: {
        tags: ["Health"],
        operationId: "getApiStatus",
        summary: "Check API status",
        responses: {
          200: {
            description: "The API is reachable.",
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ApiStatus",
                },
              },
            },
          },
        },
      },
    },
    "/api/connection": {
      get: {
        tags: ["Health"],
        operationId: "getConnectionInfo",
        summary: "Describe the caller's connection",
        description:
          "What the header's connection menu shows: the caller's address as the server sees it (cf-connecting-ip, then x-forwarded-for, then the socket's), the server's hostname, LAN addresses, installed version and uptime, and whether the server's Home Assistant WebSocket is up.",
        responses: {
          200: {
            description: "The connection as seen from the server.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ConnectionInfo" },
              },
            },
          },
        },
      },
    },
    "/api/account": {
      get: {
        tags: ["Account"],
        operationId: "getAccount",
        summary: "Say who the caller is and who is signed in",
        description:
          "For Settings' Account card. With `cloudflare_access_team` set, the server reads who a caller is from the token Cloudflare Access adds to every request it lets through (the `Cf-Access-Jwt-Assertion` header, or the browser's `CF_Authorization` cookie), checked against the team's signing keys. `user` is null for a caller Access didn't sign in — a device on the house's own network — and nothing is refused to one: this names people, it is not a login. `people` is everyone signed in, a row per person and kind of device, those with a page open now first; a caller who isn't named gets none of them. Without a team configured, `enabled` is false and nobody is named. Never cached.",
        responses: {
          200: {
            description: "The caller and the people signed in.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Account" },
              },
            },
          },
        },
      },
    },
    "/api/weather/alerts": {
      get: {
        tags: ["Weather"],
        operationId: "getWeatherAlerts",
        summary: "The home's severe weather alerts",
        description:
          "The US National Weather Service's active alerts for Home Assistant's location, asked by the add-on once a minute: those of `Severe` or `Extreme` severity that haven't ended, extreme first, then warnings before watches, then the earlier start. Answered from memory. A page hears each change over Socket.IO (`weather_alerts`, the same shape). Texts are the service's own, stripped of control characters and capped. Never cached.",
        responses: {
          200: {
            description: "The alerts; an empty list when there are none.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    alerts: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string" },
                          event: { type: "string", example: "Tornado Warning" },
                          severity: { type: "string", enum: ["severe", "extreme"] },
                          kind: { type: "string", enum: ["warning", "watch"] },
                          onset: { type: "string", format: "date-time", nullable: true },
                          ends: { type: "string", format: "date-time", nullable: true, description: "Null: until further notice." },
                          summary: { type: "string", nullable: true },
                          description: { type: "string" },
                          instruction: { type: "string", nullable: true },
                          sender: { type: "string", nullable: true, example: "NWS Upton NY" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          404: { description: "`weather_alerts` is off." },
        },
      },
    },
    "/api/stocks": {
      get: {
        tags: ["Stocks"],
        operationId: "getStocks",
        summary: "The configured tickers' prices",
        description:
          "Every ticker in `stock_tickers`, in that order, with its price, the day's change against the previous close, and the day's open, high and low; and the US market's session. Quotes more than a minute old are asked of Finnhub first, waiting five seconds at most. `status` is `live` while Finnhub's trades socket is open, `delayed` while the prices come from polling its quotes, `connecting` before either has said anything, and `error` when Finnhub refused the key (`error` says what it said). A ticker Finnhub doesn't know has null figures. Never cached.",
        responses: {
          200: {
            description: "The prices.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Stocks" },
              },
            },
          },
          404: {
            description: "Stocks aren't set up: no `finnhub_api_key`, or no ticker in `stock_tickers`.",
          },
        },
      },
    },
    "/api/stocks/{symbol}": {
      get: {
        tags: ["Stocks"],
        operationId: "getStockDetail",
        summary: "One ticker's detail",
        description:
          "For the drawer a Stocks card opens: Finnhub's company profile, key numbers, analysts' ratings and the week's news for one of the `stock_tickers`. Each part is null where Finnhub has none — an ETF has no company and no analysts. The parts not yet held are asked of Finnhub first, waiting five seconds at most: `pending` names those still on their way (ask again in a second), `failed` those Finnhub didn't answer for (tried again after a minute). Held in the add-on's memory — the company and the ratings a day, the key numbers six hours, the news fifteen minutes — and asked of Finnhub only while a page is on Stocks: with none, the answer is what is held. Everything in it is Finnhub's, cleaned: text one line, a headline's `url` only if it is https, the `logo` only from Finnhub's own static hosts. Never cached.",
        parameters: [
          {
            name: "symbol",
            in: "path",
            required: true,
            description: "One of the `stock_tickers`, in any case.",
            schema: { type: "string", example: "SPY" },
          },
        ],
        responses: {
          200: {
            description: "The detail.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/StockDetail" },
              },
            },
          },
          404: {
            description: "Not one of `stock_tickers`, or Stocks isn't set up.",
          },
        },
      },
    },
    "/api/call": {
      post: {
        tags: ["Commands"],
        operationId: "callEntityService",
        summary: "Tell a light, switch, thermostat or other controlled entity what to do",
        description:
          "The Socket.IO `entity:call` by HTTP. The body is the call: a `domain`, a `service` and an `entity_id`, with the service's own arguments beside them (`brightness_pct`, `temperature`, `percentage`, …). Only what the pages themselves can do is passed on to Home Assistant — a light or switch the pages show, a configured thermostat, fan or vacuum, the printer's buttons, one of `scene_entities` — and with arguments of the shapes they send; anything else is refused. The answer comes once Home Assistant has run the call. Like every route here, refused to a page on another site.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["domain", "service", "entity_id"],
                properties: {
                  domain: { type: "string", example: "light" },
                  service: { type: "string", example: "turn_on" },
                  entity_id: { type: "string", example: "light.living_room" },
                },
                additionalProperties: true,
              },
            },
          },
        },
        responses: {
          200: {
            description: "Home Assistant ran the call.",
            content: {
              "application/json": {
                schema: { type: "object", properties: { ok: { type: "boolean", example: true } } },
              },
            },
          },
          400: { description: "The body isn't a call." },
          403: { description: "Not a call the server passes on: an entity, service or argument the pages don't use." },
          502: {
            description: "Home Assistant refused the call or didn't answer; `error` says which.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { ok: { type: "boolean", example: false }, error: { type: "string", example: "The bulb isn't answering" } },
                },
              },
            },
          },
          503: { description: "The server isn't connected to Home Assistant." },
        },
      },
    },
    "/api/account/alias": {
      put: {
        tags: ["Account"],
        operationId: "setDeviceAlias",
        summary: "Give a signed-in device an alias",
        description:
          "For the edit button on each row of Settings' Account card. A row of `people` — a person on a kind of device — can be called something of your own (\"Office MacBook\" where the page could only say Mac). The alias is kept by the server, not by the device that set it, and the list goes out again to every signed-in device at once, so they all read the same one. An empty alias, or null, takes it away. It is its row's: one person's two Macs are one row and share one alias; and it outlives the row, so a device dropped after thirty days away comes back under it. Anyone Cloudflare Access signed in may alias any row of the list; a caller Access didn't name can't, and is told of no rows.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "device", "alias"],
                properties: {
                  email: { type: "string", description: "The row's person, as `people` gives it.", example: "someone@example.com" },
                  device: {
                    type: "string",
                    description: "The row's kind of device, as `people` gives it.",
                    enum: ["iPhone", "iPad", "Mac", "Windows PC", "Android phone", "Android tablet", "Chromebook", "Linux PC", "Frame", "Browser"],
                  },
                  alias: {
                    type: "string",
                    nullable: true,
                    maxLength: 40,
                    description: "What to call it: trimmed, its runs of white space made one space each. Empty or null for none.",
                    example: "Office MacBook",
                  },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: "The alias was saved; the caller and the people signed in, as they are now.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Account" },
              },
            },
          },
          400: {
            description: "Not `{ email, device, alias }`: `device` must be one of the kinds, and `alias` text of at most 40 characters with no control characters.",
          },
          403: {
            description: "The caller isn't someone Cloudflare Access signed in.",
          },
          404: {
            description: "Nobody is listed as that person on that device, or `cloudflare_access_team` isn't set and nobody is named at all.",
          },
        },
      },
    },
    "/api/speedtest/ping": {
      get: {
        tags: ["Speed test"],
        operationId: "speedTestPing",
        summary: "Answer at once, for the round trip to be timed",
        responses: {
          204: { description: "Nothing: the time the answer took is the measurement." },
        },
      },
    },
    "/api/speedtest/download": {
      get: {
        tags: ["Speed test"],
        operationId: "speedTestDownload",
        summary: "Send random bytes for the download speed to be measured",
        description:
          "Streams `bytes` random bytes (application/octet-stream, never compressed or cached) as fast as the caller takes them. One request sends at most 128 MiB; a page that wants more asks again. A caller that stops reading just ends the stream.",
        parameters: [
          {
            name: "bytes",
            in: "query",
            required: false,
            description: "How many bytes to send: a whole number above zero. 16 MiB when left out; more than 128 MiB is cut to that.",
            schema: { type: "integer", minimum: 1, example: 16777216 },
          },
        ],
        responses: {
          200: {
            description: "The bytes, with their count as the Content-Length.",
            content: { "application/octet-stream": { schema: { type: "string", format: "binary" } } },
          },
          400: {
            description: "`bytes` isn't a whole number above zero.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
        },
      },
    },
    "/api/speedtest/upload": {
      post: {
        tags: ["Speed test"],
        operationId: "speedTestUpload",
        summary: "Take bytes for the upload speed to be measured",
        description:
          "Reads the request's body, keeps none of it, and says how much arrived. A caller that leaves before the body's end gets no answer.",
        requestBody: {
          required: false,
          content: { "application/octet-stream": { schema: { type: "string", format: "binary" } } },
        },
        responses: {
          200: {
            description: "How many bytes arrived.",
            content: {
              "application/json": {
                schema: { type: "object", required: ["bytes"], properties: { bytes: { type: "integer", example: 16777216 } } },
              },
            },
          },
        },
      },
    },
    "/api/entities": {
      get: {
        tags: ["Health"],
        operationId: "getEntities",
        summary: "The entity configuration, with the lights by room",
        description:
          "The entity ids the add-on is configured with (options.json, or frame14.json outside the add-on). `lights` is the explicit light_entities list grown by every light in the configured light_areas, and `rooms` groups the lights and switches by Home Assistant area — the configured areas first, then any other area a light is in — each with the configured `cameras` in it (0.144: a camera's full screen carries its room's lights). `unraid` (0.151.0) is every server Home Assistant's Unraid integration has, found in the registries by unique id: its CPU and memory sensors, its containers (each one's switch, read for its state and Docker's status — the page is read only and the server won't switch it — and its CPU and memory sensors while those are enabled) and its VMs (each one's switch, read the same way), for the Unraid page. Until the registries have been read, `lights` is the explicit list and `rooms` and `unraid` are empty. `stocks` (0.179.0) is the Stocks page's tickers — empty without a `finnhub_api_key`. `vacuumRooms` (0.182.0) is each vacuum's rooms to clean. `weatherAlerts` (0.192.0) is whether severe weather alerts are turned on. Pushed again over Socket.IO (\"entities\") when any of them change.",
        responses: {
          200: {
            description: "The entity configuration.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    lights: { type: "array", items: { type: "string" } },
                    rooms: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string", example: "living_room" },
                          name: { type: "string", example: "Living Room" },
                          lights: { type: "array", items: { type: "string" } },
                          cameras: { type: "array", items: { type: "string" } },
                        },
                      },
                    },
                    climate: { type: "array", items: { type: "string" } },
                    vacuums: { type: "array", items: { type: "string" } },
                    vacuumRooms: {
                      type: "object",
                      description:
                        "Each configured vacuum's rooms (0.182.0): the Home Assistant areas its entity settings match to its segments, for `vacuum.clean_area`, each on the vacuum's map its segments are on (`map`, the floor; null where the integration has none). Read from the vacuum's registry entry; empty until areas are matched.",
                      additionalProperties: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            id: { type: "string", example: "kitchen" },
                            name: { type: "string", example: "Kitchen" },
                            map: { type: "string", nullable: true, example: "First Floor" },
                          },
                        },
                      },
                      example: { "vacuum.roborock_q5_pro": [{ id: "kitchen", name: "Kitchen", map: "First Floor" }] },
                    },
                    fans: { type: "array", items: { type: "string" } },
                    weatherAlerts: { type: "boolean", description: "Whether `weather_alerts` is turned on." },
                    stocks: {
                      type: "array",
                      description: "The Stocks page's tickers (`stock_tickers`), uppercased; empty without a `finnhub_api_key`.",
                      items: { type: "string", example: "SPY" },
                    },
                    unraid: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          id: { type: "string", description: "The integration's config entry." },
                          name: { type: "string", example: "UnServer" },
                          cpu: { type: "string", nullable: true, example: "sensor.unserver_cpu_usage" },
                          cpuTemperature: { type: "string", nullable: true },
                          cpuPower: { type: "string", nullable: true },
                          memory: { type: "string", nullable: true, example: "sensor.unserver_ram_usage" },
                          memoryUsed: { type: "string", nullable: true },
                          dockerCpu: { type: "string", nullable: true },
                          dockerMemoryUsed: { type: "string", nullable: true },
                          upSince: { type: "string", nullable: true },
                          version: { type: "string", nullable: true },
                          containers: {
                            type: "array",
                            items: {
                              type: "object",
                              properties: {
                                name: { type: "string", example: "Plex" },
                                switch: { type: "string", example: "switch.unserver_container_plex" },
                                cpu: { type: "string", nullable: true },
                                memory: { type: "string", nullable: true },
                              },
                            },
                          },
                          vms: {
                            type: "array",
                            items: {
                              type: "object",
                              properties: {
                                name: { type: "string", example: "Home Assistant" },
                                switch: { type: "string", example: "switch.unserver_vm_home_assistant" },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                  additionalProperties: true,
                },
              },
            },
          },
        },
      },
    },
    "/api/icon/{name}": {
      get: {
        tags: ["Health"],
        operationId: "getIcon",
        summary: "A Material Design Icons glyph, by name",
        description:
          "One icon of the Material Design Icons set as an SVG (0.139), named as Home Assistant names an entity's icon (`mdi:ceiling-light` → `ceiling-light`): the Lights page draws a light's own icon with it. Cacheable for good (the set is versioned with the add-on).",
        parameters: [{ name: "name", in: "path", required: true, schema: { type: "string", pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$", example: "ceiling-light" } }],
        responses: {
          200: { description: "The icon.", content: { "image/svg+xml": { schema: { type: "string" } } } },
          400: { description: "Not an icon name.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          404: { description: "The set has no icon of that name.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/software": {
      get: {
        tags: ["Health"],
        operationId: "getSoftwareInfo",
        summary: "Describe the installed add-on and the store's latest",
        description:
          "The installed add-on version and, in the add-on, its update entity in Home Assistant (found by title in the state cache): the installed and latest versions, whether the add-on store has a newer one to download, whether an install is under way (`inProgress` — the entity's, so an install started from Home Assistant shows too) and the newer version's section of the CHANGELOG (`releaseNotes`, from Home Assistant's release notes). `repoUrl` is the add-on's repository, whose v<version> releases the card links. `update` is null outside the add-on.",
        responses: {
          200: {
            description: "The software as the server knows it.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/SoftwareInfo" },
              },
            },
          },
        },
      },
    },
    "/api/software/check": {
      post: {
        tags: ["Health"],
        operationId: "checkSoftwareUpdates",
        summary: "Check the add-on store for a newer version",
        description:
          "What Home Assistant's \"Check for updates\" does, from here: the Supervisor reloads the add-on store (every repository fetched again, through Core's supervisor/api passthrough — the token's user must be an admin), the add-on's update entity is refreshed, and the answer is GET /api/software's a moment later, with `checkedAt`.",
        responses: {
          200: {
            description: "The software after the check.",
            content: {
              "application/json": {
                schema: {
                  allOf: [
                    { $ref: "#/components/schemas/SoftwareInfo" },
                    { type: "object", properties: { checkedAt: { type: "string", format: "date-time", example: "2026-10-28T20:41:00.000Z" } } },
                  ],
                },
              },
            },
          },
          502: { description: "Home Assistant couldn't reload the store (not an admin's token, or no Supervisor).", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "Home Assistant is not connected.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/software/install": {
      post: {
        tags: ["Health"],
        operationId: "installSoftwareUpdate",
        summary: "Install the add-on store's newer version",
        description:
          "Asks Home Assistant to install the add-on's update (`update.install` on its update entity). The Supervisor pulls the new image and restarts the add-on, so the answer only confirms the request was sent.",
        responses: {
          202: {
            description: "The install was requested.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    ok: { type: "boolean", example: true },
                    version: { type: "string", nullable: true, example: "0.115.0" },
                  },
                },
              },
            },
          },
          404: { description: "No update entity for the add-on (outside the add-on).", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          409: { description: "Nothing newer to install.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "Home Assistant is not connected.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/weather": {
      get: {
        tags: ["Weather"],
        operationId: "getWeather",
        summary: "Get current weather and forecast",
        description:
          "Fetches the weather.nws_hourly entity from Home Assistant and returns normalized current conditions plus an 8-period forecast.",
        responses: {
          200: {
            description: "Current weather and forecast data.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/WeatherResponse" },
              },
            },
          },
          503: {
            description: "HA_TOKEN is not configured.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
          502: {
            description: "Home Assistant returned an error.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
        },
      },
    },
    "/api/home/weather": {
      get: {
        tags: ["Weather"],
        operationId: "getHomeWeather",
        summary: "Get current weather and hourly + daily forecasts for HomeOverview",
        description:
          "Fetches the configured weather entity from Home Assistant plus its hourly and daily forecasts via the weather.get_forecasts service. Returns current state, temperature and unit, humidity, the next 8 hourly periods and up to 10 daily periods from today (today's gives its high and low). A failing forecast call leaves only that list empty.",
        responses: {
          200: {
            description: "Current weather and hourly forecast.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/HomeWeatherResponse" },
              },
            },
          },
          503: {
            description: "HA_TOKEN is not configured.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
          502: {
            description: "Home Assistant returned an error.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
          500: {
            description: "Failed to fetch weather from Home Assistant.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
        },
      },
    },
    "/api/photos/config": {
      get: {
        tags: ["Photos"],
        operationId: "getPhotosConfig",
        summary: "The slideshow's album",
        description: "The album the frames play (`defaultAlbumId`, kept by the server: the first configured until one is picked) and the configured albums (`options`, the add-on's `immich_album_ids`). None without albums.",
        responses: {
          200: {
            description: "The photos configuration.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    defaultAlbumId: { type: "string", nullable: true },
                    options: { type: "array", items: { type: "string" } },
                  },
                },
              },
            },
          },
        },
      },
      post: {
        tags: ["Photos"],
        operationId: "setPhotosAlbum",
        summary: "Pick the slideshow's album",
        description: "Every frame plays the album (`photos_refresh` to all clients); kept across restarts.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { type: "object", required: ["option"], properties: { option: { type: "string", description: "One of `options`." } } },
            },
          },
        },
        responses: {
          200: {
            description: "The album picked.",
            content: { "application/json": { schema: { type: "object", properties: { defaultAlbumId: { type: "string" } } } } },
          },
          400: { description: "Not one of the configured albums.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          404: { description: "No albums configured.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/photos/albums": {
      get: {
        tags: ["Photos"],
        operationId: "listAlbums",
        summary: "The configured albums",
        description: "The add-on's `immich_album_ids`, in their order, named by Home Assistant's Immich integration (an album it doesn't have is named by its id).",
        responses: {
          200: {
            description: "List of albums.",
            content: {
              "application/json": {
                schema: { type: "array", items: { $ref: "#/components/schemas/Album" } },
              },
            },
          },
          502: { description: "Home Assistant's Immich integration failed (not set up, or Immich refused).", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "No albums configured, or Home Assistant isn't connected.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/photos/albums/{albumId}": {
      get: {
        tags: ["Photos"],
        operationId: "getAlbum",
        summary: "A configured album's photos",
        parameters: [{ name: "albumId", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          200: {
            description: "The album's pictures (not its videos) as Home Assistant's Immich media source lists them: newest taken first, at most 2000.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/AlbumDetail" } } },
          },
          404: { description: "Not one of the configured albums, or Home Assistant's Immich doesn't have it.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          502: { description: "Home Assistant's Immich integration failed.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "No albums configured, or Home Assistant isn't connected.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/photos/asset/{assetId}/thumbnail": {
      get: {
        tags: ["Photos"],
        operationId: "getAssetThumbnail",
        summary: "A photo's picture",
        description: "From Home Assistant's Immich view, signed in with the add-on's HA token. Only a photo of a configured album.",
        parameters: [
          { name: "assetId", in: "path", required: true, schema: { type: "string" } },
          {
            name: "size",
            in: "query",
            required: false,
            description: "preview (default, about 1440px, for the slideshow) or thumbnail (Immich's small one, for the remote's photo grid).",
            schema: { type: "string", enum: ["preview", "thumbnail"] },
          },
        ],
        responses: {
          200: { description: "Thumbnail image.", content: { "image/jpeg": {}, "image/webp": {} } },
          404: { description: "Not a photo of the configured albums.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          502: { description: "Home Assistant's Immich refused it.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "No albums configured.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/marquee/art": {
      get: {
        tags: ["Marquee"],
        operationId: "getMarqueeArt",
        summary: "Proxy the artwork of a configured media player",
        description:
          "For the marquee's player (media_player_entity, the default), when PLEX_URL and PLEX_TOKEN are configured, renders the poster at 1280x1920 through Plex's transcoder using the media_content_id (Plex ratingKey) from the cached Home Assistant state. Otherwise — or if that fetch fails, or for any other configured player named by `entity` — it proxies entity_picture from the same cached state. Either way clients never need an HA or Plex token. The v parameter is ignored by the server and exists only for client-side cache busting.",
        parameters: [
          { $ref: "#/components/parameters/MediaPlayerEntity" },
          {
            name: "v",
            in: "query",
            required: false,
            description: "Cache-busting token; changes when the media changes.",
            schema: { type: "string" },
          },
        ],
        responses: {
          200: { description: "Poster image.", content: { "image/jpeg": {} } },
          404: { description: "Nothing playing, or the media has no artwork.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          502: { description: "Home Assistant returned an error.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "Home Assistant or the media player entity is not configured.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/camera/stream": {
      get: {
        tags: ["Camera"],
        operationId: "getCameraStream",
        summary: "Proxy the MJPEG live stream of a configured camera",
        description:
          "Pipes Home Assistant's camera_proxy_stream for a camera in the entity config, attaching the server's HA token so clients never need one. `entity` must be one of the configured cameras (camera_entity or camera_entities); without it the doorbell camera is meant. The upstream request is aborted as soon as the client disconnects.",
        parameters: [{ $ref: "#/components/parameters/CameraEntity" }],
        responses: {
          200: { description: "MJPEG stream (multipart/x-mixed-replace).", content: { "multipart/x-mixed-replace": {} } },
          502: { description: "Home Assistant returned an error.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "No camera entity configured, or HA_TOKEN is missing.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/camera/hls": {
      get: {
        tags: ["Camera"],
        operationId: "startCameraHls",
        summary: "Start Home Assistant's live HLS stream of a configured camera",
        description:
          "Asks Home Assistant (WebSocket camera/stream, format hls) to start or join the camera's live stream and returns the master playlist's URL under this server's HLS proxy. Works for an RTSP camera whose stills (and so the MJPEG stream) don't. `entity` must be one of the configured cameras; without it the doorbell camera is meant.",
        parameters: [{ $ref: "#/components/parameters/CameraEntity" }],
        responses: {
          200: { description: "The master playlist to play.", content: { "application/json": { schema: { type: "object", properties: { url: { type: "string", example: "/api/camera/hls/0123abcd/master_playlist.m3u8" } } } } } },
          502: { description: "Home Assistant could not start the stream.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "No camera entity configured, or HA_TOKEN is missing.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/camera/hls/{token}/{file}": {
      get: {
        tags: ["Camera"],
        operationId: "getCameraHlsFile",
        summary: "Proxy one file of Home Assistant's HLS stream",
        description:
          "Forwards a playlist (master_playlist.m3u8, playlist.m3u8), the init segment (init.mp4) or a segment (segment/<n>.m4s, segment/<n>.<part>.m4s) of the stream started by /api/camera/hls. Only those files are served; only the LL-HLS _HLS_msn and _HLS_part query parameters are passed on. The token is the stream's own credential and no HA bearer token is sent.",
        parameters: [
          { name: "token", in: "path", required: true, schema: { type: "string" } },
          { name: "file", in: "path", required: true, schema: { type: "string" } },
        ],
        responses: {
          200: { description: "The playlist or media segment, as Home Assistant served it." },
          404: { description: "Not one of the stream's files." },
        },
      },
    },
    "/api/camera/snapshot": {
      get: {
        tags: ["Camera"],
        operationId: "getCameraSnapshot",
        summary: "Proxy a single still image from a configured camera",
        description:
          "Fallback for clients that cannot play the live stream: one JPEG from Home Assistant's camera_proxy for a configured camera, sent with no-store so each request is a fresh frame. `entity` must be one of the configured cameras; without it the doorbell camera is meant.",
        parameters: [{ $ref: "#/components/parameters/CameraEntity" }],
        responses: {
          200: { description: "JPEG still image.", content: { "image/jpeg": {} } },
          502: { description: "Home Assistant returned an error.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "No camera entity configured, or HA_TOKEN is missing.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/printer/camera/stream": {
      get: {
        tags: ["Printer"],
        operationId: "getPrinterCameraStream",
        summary: "Proxy the MJPEG live stream of the printer's camera",
        description:
          "Pipes Home Assistant's camera_proxy_stream for the printer's camera (camera.<printer>_camera, derived from the configured status sensor), attaching the server's HA token. The client supplies no entity ID. The upstream request is aborted as soon as the client disconnects.",
        responses: {
          200: { description: "MJPEG stream (multipart/x-mixed-replace).", content: { "multipart/x-mixed-replace": {} } },
          404: { description: "No printer configured, or it has no camera.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          502: { description: "Home Assistant returned an error.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "HA_TOKEN is missing.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/printer/cover": {
      get: {
        tags: ["Printer"],
        operationId: "getPrinterCover",
        summary: "The current job's model thumbnail",
        description:
          "Home Assistant's image_proxy for the printer integration's cover image (Bambuddy image.<printer>_cover, ha-bambulab image.<printer>_cover_image). The client supplies no entity ID; `v` is ignored and exists only for cache busting (the page passes the image entity's state).",
        parameters: [{ name: "v", in: "query", required: false, schema: { type: "string" } }],
        responses: {
          200: { description: "The thumbnail image.", content: { "image/png": {} } },
          404: { description: "No printer configured, or it has no cover image.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          502: { description: "Home Assistant returned an error.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "HA_TOKEN is missing.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/home/climate": {
      get: {
        tags: ["Climate"],
        operationId: "getClimate",
        summary: "The configured thermostats",
        description:
          "State of each climate entity in the entity config, in its order, named by the add-on's climate_names where set.",
        responses: {
          200: {
            description: "One entry per configured thermostat.",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      entity_id: { type: "string", example: "climate.samsung_airconditioner_1" },
                      name: { type: "string", example: "1st Floor AC" },
                      state: { type: "string", example: "cool" },
                      currentTemp: { type: "number", nullable: true },
                      currentHumidity: {
                        type: "number",
                        nullable: true,
                        description: "Relative humidity, %, when the thermostat reports one.",
                      },
                      targetTemp: { type: "number", nullable: true },
                      hvacMode: { type: "string", nullable: true, example: "cool" },
                      hvacAction: { type: "string", nullable: true, example: "cooling" },
                      fanMode: { type: "string", nullable: true, example: "auto" },
                      fanModes: { type: "array", items: { type: "string" } },
                    },
                  },
                },
              },
            },
          },
          500: { description: "Home Assistant returned an error.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "HA_TOKEN is missing.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/home/calendar": {
      get: {
        tags: ["Calendar"],
        operationId: "getHomeCalendar",
        summary: "Today's and tomorrow's events",
        description:
          "Every Home Assistant calendar's events today and tomorrow (calendar.radarr left out), all-day ones first then by start, plus the calendar entity ids the page subscribes to.",
        responses: {
          200: {
            description: "Today, tomorrow and the calendars.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    today: { type: "array", items: { $ref: "#/components/schemas/CalendarEvent" } },
                    tomorrow: { type: "array", items: { $ref: "#/components/schemas/CalendarEvent" } },
                    entities: { type: "array", items: { type: "string", example: "calendar.family" } },
                  },
                },
              },
            },
          },
          500: { description: "Home Assistant returned an error.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "HA_TOKEN is missing.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/home/calendar/agenda": {
      get: {
        tags: ["Calendar"],
        operationId: "getCalendarAgenda",
        summary: "The next days' events, by day",
        description:
          "Every calendar's events for the next `days` days (14 by default, 31 at most), one entry per local day with its events (all-day first, then by start): a timed event on the day it starts, an all-day one on each day it covers.",
        parameters: [
          { name: "days", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 31, default: 14 } },
        ],
        responses: {
          200: {
            description: "The span, the calendars and the days.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    start: { type: "string", example: "2026-10-25", description: "The first day." },
                    end: { type: "string", example: "2026-11-08", description: "The day after the last." },
                    calendars: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          entity_id: { type: "string", example: "calendar.family" },
                          name: { type: "string", example: "Family" },
                        },
                      },
                    },
                    days: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          date: { type: "string", example: "2026-10-25" },
                          events: { type: "array", items: { $ref: "#/components/schemas/CalendarEvent" } },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          500: { description: "Home Assistant returned an error.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "HA_TOKEN is missing.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/home/vacuum": {
      get: {
        tags: ["Vacuum"],
        operationId: "getVacuums",
        summary: "The configured vacuums",
        description:
          "State of each vacuum in the entity config, with its maps: the image entities its integration names after it (core Roborock: image.<vacuum>_<map>), found in the server's state cache.",
        responses: {
          200: {
            description: "One entry per configured vacuum.",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      entity_id: { type: "string", example: "vacuum.roborock_q5_pro" },
                      name: { type: "string", example: "Robovac" },
                      state: { type: "string", example: "docked" },
                      progress: { type: "number", nullable: true },
                      battery: { type: "number", nullable: true },
                      maps: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            entity_id: { type: "string", example: "image.roborock_q5_pro_first_floor" },
                            name: { type: "string", example: "First Floor" },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          500: { description: "Home Assistant returned an error.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "HA_TOKEN is missing.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/home/vacuum/map/{entityId}": {
      get: {
        tags: ["Vacuum"],
        operationId: "getVacuumMap",
        summary: "One of a vacuum's maps",
        description:
          "Home Assistant's image_proxy for a map image entity. Only the maps of the configured vacuums (as listed by /api/home/vacuum) are served. `v` is ignored and exists only for cache busting (the page passes the image entity's state, the time the map last changed).",
        parameters: [
          { name: "entityId", in: "path", required: true, schema: { type: "string", example: "image.roborock_q5_pro_first_floor" } },
          { name: "v", in: "query", required: false, schema: { type: "string" } },
        ],
        responses: {
          200: { description: "The map image.", content: { "image/png": {} } },
          404: { description: "Not a configured vacuum's map.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          502: { description: "Home Assistant returned an error.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          503: { description: "HA_TOKEN is missing.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/home/fan": {
      get: {
        tags: ["Vacuum"],
        operationId: "getHomeFans",
        summary: "The configured fans' states",
        description:
          "Every fan in fan_entities as the Home page's Fans card reads it: the state, the speed as a percentage and the preset mode.",
        responses: {
          200: {
            description: "The fans.",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      entity_id: { type: "string" },
                      name: { type: "string" },
                      state: { type: "string", example: "on" },
                      percentage: { type: "number", nullable: true },
                      presetMode: { type: "string", nullable: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    "/api/energy": {
      get: {
        tags: ["Energy"],
        operationId: "getEnergy",
        summary: "Get current energy snapshot",
        description: "Returns today's production and consumption totals plus current live wattage from Home Assistant. Totals are measured from the lifetime energy counters when energy_lifetime_production/energy_lifetime_consumption are configured, otherwise from the 'today' sensors.",
        responses: {
          200: {
            description: "Current energy data.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/EnergyResponse" },
              },
            },
          },
          503: {
            description: "HA_TOKEN or energy entities not configured.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
          500: {
            description: "Failed to fetch from Home Assistant.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
        },
      },
    },
    "/api/energy/today": {
      get: {
        tags: ["Energy"],
        operationId: "getEnergyToday",
        summary: "Get today's power curve",
        description:
          "Returns the solar production and home consumption power since local midnight, as quarter-hour means of Home Assistant's 5-minute statistics (in watts, whatever unit the sensors report in), plus how much of the day's solar the house used itself. The energy dialog draws the curve and splits the day's totals by it.",
        responses: {
          200: {
            description: "Today's power.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/EnergyTodayResponse" },
              },
            },
          },
          503: {
            description: "HA_TOKEN or energy entities not configured.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
          500: {
            description: "Failed to fetch from Home Assistant.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
        },
      },
    },
    "/api/energy/monthly": {
      get: {
        tags: ["Energy"],
        operationId: "getEnergyMonthly",
        summary: "Get daily energy totals for a month",
        description:
          "Returns one entry per day from the 1st through today (current month) or the full month (past months). Each entry includes daily production/consumption and running totals for the month. Uses Home Assistant long-term statistics.",
        parameters: [
          {
            name: "month",
            in: "query",
            required: false,
            description: "Month to query in YYYY-MM format. Defaults to the current month.",
            schema: { type: "string", example: "2026-04" },
          },
        ],
        responses: {
          200: {
            description: "Nivo line series: production, consumption, runningProduction, runningConsumption (kWh), plus temperature (daily mean outdoor temp) when a temperature entity is configured. Each point x is YYYY-MM-DD, y is null if no statistics recorded for that day.",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/NivoSeries" },
                },
              },
            },
          },
          400: {
            description: "Invalid month parameter.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
          503: {
            description: "HA_TOKEN or energy entities not configured.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
          500: {
            description: "Failed to fetch from Home Assistant.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
        },
      },
    },
    "/api/energy/yearly": {
      get: {
        tags: ["Energy"],
        operationId: "getEnergyYearly",
        summary: "Get monthly energy totals for a year",
        description:
          "Returns one entry per month from January through the current month (current year) or the full year (past years). Daily long-term statistics are summed per month; each entry includes monthly production/consumption and running totals for the year. Uses Home Assistant long-term statistics.",
        parameters: [
          {
            name: "year",
            in: "query",
            required: false,
            description: "Year to query in YYYY format. Defaults to the current year.",
            schema: { type: "integer", example: 2026 },
          },
        ],
        responses: {
          200: {
            description: "Nivo line series: production, consumption, runningProduction, runningConsumption (kWh), plus temperature (monthly average of daily mean outdoor temps) when a temperature entity is configured. Each point x is YYYY-MM, y is null if no statistics recorded for that month.",
            content: {
              "application/json": {
                schema: {
                  type: "array",
                  items: { $ref: "#/components/schemas/NivoSeries" },
                },
              },
            },
          },
          400: {
            description: "Invalid year parameter.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
          503: {
            description: "HA_TOKEN or energy entities not configured.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
          500: {
            description: "Failed to fetch from Home Assistant.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
        },
      },
    },
    "/api/push/key": {
      get: {
        tags: ["Notifications"],
        operationId: "getPushKey",
        summary: "The VAPID public key a browser subscribes with",
        responses: {
          200: {
            description: "The key, base64url.",
            content: { "application/json": { schema: { type: "object", properties: { publicKey: { type: "string" } } } } },
          },
        },
      },
    },
    "/api/push/subscribe": {
      post: {
        tags: ["Notifications"],
        operationId: "subscribePush",
        summary: "Send this device the notifications",
        description: "Takes a browser's PushSubscription (its `toJSON()`). Only a push service's endpoint is taken: Google's, Apple's, Mozilla's or Microsoft's.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["endpoint", "keys"],
                properties: {
                  endpoint: { type: "string", example: "https://fcm.googleapis.com/fcm/send/abc123" },
                  keys: { type: "object", required: ["p256dh", "auth"], properties: { p256dh: { type: "string" }, auth: { type: "string" } } },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Subscribed.", content: { "application/json": { schema: { type: "object", properties: { ok: { type: "boolean", example: true } } } } } },
          400: { description: "Not a push subscription from a push service.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/push/unsubscribe": {
      post: {
        tags: ["Notifications"],
        operationId: "unsubscribePush",
        summary: "Stop sending this device the notifications",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["endpoint"], properties: { endpoint: { type: "string", example: "https://fcm.googleapis.com/fcm/send/abc123" } } } } } },
        responses: {
          200: {
            description: "Whether it was subscribed.",
            content: { "application/json": { schema: { type: "object", properties: { ok: { type: "boolean" }, removed: { type: "boolean" } } } } },
          },
          400: { description: "No endpoint.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/push/test": {
      post: {
        tags: ["Notifications"],
        operationId: "testPush",
        summary: "Send this device a test notification",
        requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["endpoint"], properties: { endpoint: { type: "string", example: "https://fcm.googleapis.com/fcm/send/abc123" } } } } } },
        responses: {
          200: { description: "Sent to the push service.", content: { "application/json": { schema: { type: "object", properties: { ok: { type: "boolean", example: true } } } } } },
          404: { description: "That device isn't subscribed.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
          502: { description: "The push service refused it.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/seen/{id}": {
      get: {
        tags: ["Seen"],
        operationId: "getSeen",
        summary: "A moment a notification showed",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", pattern: "^[A-Za-z0-9_-]{16}$" } }],
        responses: {
          200: {
            description: "The moment; `still` and `clip` are null until they are kept.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    id: { type: "string" },
                    at: { type: "string", format: "date-time" },
                    camera: { type: "string", example: "camera.front_porch_high" },
                    title: { type: "string", example: "Front Porch" },
                    message: { type: "string", example: "Someone's at the front door." },
                    still: { type: "string", nullable: true, example: "/api/seen/AbCdEfGhIjKlMnOp/still" },
                    clip: {
                      type: "object",
                      nullable: true,
                      properties: { url: { type: "string" }, type: { type: "string", example: "image/gif" } },
                    },
                  },
                },
              },
            },
          },
          404: { description: "No such moment, or it is gone.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/seen/{id}/still": {
      get: {
        tags: ["Seen"],
        operationId: "getSeenStill",
        summary: "The camera's still from that moment",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          200: { description: "The still.", content: { "image/jpeg": {}, "image/png": {}, "image/webp": {} } },
          404: { description: "No still for that moment.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/seen/{id}/clip": {
      get: {
        tags: ["Seen"],
        operationId: "getSeenClip",
        summary: "The clip the automation sent for that moment",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
        responses: {
          200: { description: "The clip.", content: { "image/gif": {}, "video/mp4": {}, "video/webm": {} } },
          404: { description: "No clip for that moment (yet).", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/assist/config": {
      get: {
        tags: ["Assist"],
        operationId: "getAssistConfig",
        summary: "Resolve the configured Assist pipeline",
        description:
          "Resolves the `assist_pipeline_id` option (or Home Assistant's preferred pipeline when it is blank) to a pipeline name and its speech-to-text, conversation and text-to-speech engines. Returns `enabled: false` with an `error` of `unknown_pipeline` or `ha_unreachable` when the mic button should stay hidden. Cached for 60 seconds.",
        responses: {
          200: {
            description: "Resolved pipeline, or the reason voice is unavailable.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/AssistConfigResponse" },
              },
            },
          },
        },
      },
    },
    "/api/assist/chat": {
      post: {
        tags: ["Assist"],
        operationId: "chatWithAssist",
        summary: "Ask the voice pipeline's assistant in writing, and stream its reply",
        description:
          "The Chat page's question. It runs the configured pipeline (`assist_pipeline_id`, else Home Assistant's preferred one) from its text — `assist_pipeline/run` from the `intent` stage to the `intent` stage — so the same conversation agent answers as for the mic, with its tools and its local intents, and nothing is transcribed or spoken. The answer is `application/x-ndjson`, one JSON object a line as the agent writes: `{ \"type\": \"message\" }` when the agent begins a new message (what came before was its preamble to a tool call, and the reply starts over), `{ \"type\": \"delta\", \"text\" }` the next piece of the reply, `{ \"type\": \"end\", \"text\", \"conversationId\", \"startedOver\", \"failed\" }` the reply whole — `startedOver` when the conversation asked for had been forgotten (Home Assistant forgets one after a few quiet minutes) and a new one began, `failed` when Home Assistant's answer is an error — or `{ \"type\": \"error\", \"code\", \"message\" }` when there is no reply. Closing the request cancels the run. At most four run at once.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["text"],
                properties: {
                  text: { type: "string", maxLength: 2000, description: "The question, trimmed.", example: "Is the garage door open?" },
                  conversationId: {
                    type: "string",
                    nullable: true,
                    description: "The conversation to go on with: the last `end` line's `conversationId`. Leave it out, or null, to begin a new one.",
                    example: "01JQ8Z3VJ7K5M4R0Y2C6W9T1BE",
                  },
                },
              },
            },
          },
        },
        responses: {
          200: {
            description: "The reply, streamed a line at a time.",
            content: { "application/x-ndjson": { schema: { type: "string" } } },
          },
          400: {
            description: "No text, text longer than 2000 characters, or a `conversationId` that isn't one.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
          429: {
            description: "Four questions are being answered already (`code`: `busy`).",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
          503: {
            description: "Home Assistant isn't reachable (`code`: `ha-disconnected`), or no pipeline matches the configured id (`unknown_pipeline`).",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
        },
      },
    },
    "/api/assist/tts/{id}": {
      get: {
        tags: ["Assist"],
        operationId: "getAssistTts",
        summary: "Stream the spoken reply for a completed turn",
        description:
          "Proxies the Piper audio for one reply from Home Assistant so the panel plays it from this addon's own origin — fetching it from Home Assistant directly would be blocked as mixed content. The id is minted server-side when the pipeline reports its audio; the client never supplies a URL. Ids expire two minutes after they are issued.",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
            description: "Opaque id from the `tts-end` assist event.",
          },
        ],
        responses: {
          200: {
            description: "Audio stream.",
            content: { "audio/mpeg": { schema: { type: "string", format: "binary" } } },
          },
          404: {
            description: "Unknown or expired audio id.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          502: {
            description: "Home Assistant refused the audio request.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/circuits": {
      get: {
        tags: ["Energy"],
        operationId: "getCircuits",
        summary: "Get live per-circuit power breakdown",
        description:
          "Returns whole-home (main) and unmonitored (balance) live wattage plus a per-circuit breakdown from the Emporia Vue monitor, sorted by current watts descending. Read from the live Home Assistant state cache.",
        responses: {
          200: {
            description: "Live circuit power data.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/CircuitsResponse" },
              },
            },
          },
          503: {
            description: "HA_TOKEN or circuit entities not configured.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
          },
        },
      },
    },
    "/api/change/{view}": {
      get: {
        tags: ["Views"],
        operationId: "changeView",
        summary: "Broadcast a view change",
        description:
          "Emits a `change_view` Socket.IO event to all connected clients using the provided view identifier.",
        parameters: [
          {
            name: "view",
            in: "path",
            required: true,
            description: "The next view name to broadcast to clients.",
            schema: {
              type: "string",
            },
          },
        ],
        responses: {
          200: {
            description: "The view change was broadcast successfully.",
          },
        },
      },
    },
    "/api/screen": {
      get: {
        tags: ["Screen"],
        operationId: "getScreen",
        summary: "The frames' screen: the state last asked for, and the schedule",
        responses: {
          200: {
            description: "The state the add-on last asked the frames for, and the hours the screen is on.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ScreenState" },
              },
            },
          },
        },
      },
    },
    "/api/screen/schedule": {
      put: {
        tags: ["Screen"],
        operationId: "setScreenSchedule",
        summary: "Save the hours the screen is on",
        description:
          "Saves the schedule and applies it at once: with it on, the screen goes on or off now according to the hours, and then at each `on` and `off` time of day (local time). Between those times a frame keeps whatever it was last told. The add-on keeps the schedule across restarts.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ScreenSchedule" },
            },
          },
        },
        responses: {
          200: {
            description: "The schedule was saved; the state and the schedule as they are now.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ScreenState" },
              },
            },
          },
          400: {
            description: "Not a schedule: `enabled` must be a boolean, `on` and `off` HH:MM and different.",
          },
        },
      },
    },
    "/api/screen/dark": {
      put: {
        tags: ["Screen"],
        operationId: "setScreenDarkHours",
        summary: "Save the dark hours, when the screen is at its darkest",
        description:
          "Saves the dark hours and applies them at once: with them on, the frames go to the lowest backlight now if it is inside them, else to the brightness set; then at `from` each day the frames go dark and at `to` the brightness set comes back (local time). A screen turned on inside them comes up dark. The add-on keeps them across restarts.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/DarkHours" },
            },
          },
        },
        responses: {
          200: {
            description: "The dark hours were saved; the screen as it is now.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ScreenState" },
              },
            },
          },
          400: {
            description: "Not dark hours: `enabled` must be a boolean, `from` and `to` HH:MM and different.",
          },
        },
      },
    },
    "/api/screen/auto": {
      put: {
        tags: ["Screen"],
        operationId: "setScreenAuto",
        summary: "Set the brightness from the room's light",
        description:
          "Whether the frames set their brightness from the tablet's light sensor (a frame reads it every ten seconds and reports the lux), and the range — `min` in the dark, `max` in a bright room (1000 lx and up), a log curve between — saved by the add-on and applied at once. The dark hours still win inside them, and a level set by hand (the slider, GET /api/screen/brightness/{level}) turns it off.",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/AutoBrightness" } } },
        },
        responses: {
          200: {
            description: "The screen's state with the setting saved.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/ScreenState" } } },
          },
          400: { description: "Not a setting: a level outside 0–255, or min not below max.", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
        },
      },
    },
    "/api/screen/brightness/{level}": {
      get: {
        tags: ["Screen"],
        operationId: "setScreenBrightness",
        summary: "Set the frames' screen brightness",
        description:
          "Emits a `brightness` Socket.IO event to all connected clients, and a frame running in the Frame14 app or in Fully Kiosk Browser sets its screen's brightness. The add-on keeps the level: it comes back when the dark hours end and goes with the screen whenever it is turned on outside them. For a Home Assistant `rest_command`, and the Settings page's slider.",
        parameters: [
          {
            name: "level",
            in: "path",
            required: true,
            description: "0 (the lowest backlight) to 255 (the brightest).",
            schema: { type: "integer", minimum: 0, maximum: 255 },
          },
        ],
        responses: {
          200: {
            description: "The level was set and kept; the screen as it is now.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ScreenState" },
              },
            },
          },
          400: {
            description: "The level was not a whole number from 0 to 255.",
          },
        },
      },
    },
    "/api/screen/{state}": {
      get: {
        tags: ["Screen"],
        operationId: "setScreen",
        summary: "Turn the frames' screen on or off",
        description:
          "Emits a `screen` Socket.IO event to all connected clients. A frame running in the Frame14 app or in Fully Kiosk Browser turns its screen on or off; a remote and any other browser ignore it. For a Home Assistant automation, in place of Fully's Remote Admin API.",
        parameters: [
          {
            name: "state",
            in: "path",
            required: true,
            description: "`on` or `off`.",
            schema: {
              type: "string",
              enum: ["on", "off"],
            },
          },
          {
            name: "why",
            in: "query",
            required: false,
            description:
              "What asked, for the add-on's log: up to 40 letters, digits, spaces and hyphens. Anything else is left out.",
            schema: { type: "string", example: "motion" },
          },
        ],
        responses: {
          200: {
            description: "The screen command was broadcast.",
          },
          400: {
            description: "The state was neither `on` nor `off`.",
          },
        },
      },
    },
  },
  components: {
    parameters: {
      MediaPlayerEntity: {
        name: "entity",
        in: "query",
        required: false,
        description:
          "One of the configured media players (media_player_entity or media_player_entities). Any other id is a 404; without it the marquee's player is meant.",
        schema: { type: "string", example: "media_player.living_room_tv" },
      },
      CameraEntity: {
        name: "entity",
        in: "query",
        required: false,
        description:
          "One of the configured cameras (camera_entity or camera_entities). Any other id is a 404; without it the doorbell camera (camera_entity) is meant.",
        schema: { type: "string", example: "camera.front_porch_high" },
      },
    },
    schemas: {
      ScreenSchedule: {
        type: "object",
        required: ["enabled", "on", "off"],
        properties: {
          enabled: { type: "boolean", example: true },
          on: {
            type: "string",
            pattern: "^([01]\\d|2[0-3]):[0-5]\\d$",
            example: "06:30",
            description: "When the screen turns on, HH:MM local time.",
          },
          off: {
            type: "string",
            pattern: "^([01]\\d|2[0-3]):[0-5]\\d$",
            example: "23:00",
            description: "When the screen turns off, HH:MM local time; earlier than `on` for hours across midnight.",
          },
        },
      },
      DarkHours: {
        type: "object",
        required: ["enabled", "from", "to"],
        properties: {
          enabled: { type: "boolean", example: true },
          from: {
            type: "string",
            pattern: "^([01]\\d|2[0-3]):[0-5]\\d$",
            example: "21:00",
            description: "When the screen goes to its darkest, HH:MM local time.",
          },
          to: {
            type: "string",
            pattern: "^([01]\\d|2[0-3]):[0-5]\\d$",
            example: "06:30",
            description: "When the brightness set comes back, HH:MM local time; earlier than `from` for hours across midnight.",
          },
        },
      },
      AutoBrightness: {
        type: "object",
        required: ["enabled", "min", "max"],
        properties: {
          enabled: { type: "boolean", example: true },
          min: { type: "integer", minimum: 0, maximum: 255, example: 25, description: "The level in the dark." },
          max: { type: "integer", minimum: 0, maximum: 255, example: 255, description: "The level in a bright room (1000 lx and up)." },
        },
      },
      ScreenState: {
        type: "object",
        required: ["state", "schedule", "brightness", "dark", "auto", "lux"],
        properties: {
          state: {
            type: "string",
            enum: ["on", "off"],
            description: "The state the add-on last asked the frames for.",
          },
          schedule: { $ref: "#/components/schemas/ScreenSchedule" },
          brightness: {
            type: "integer",
            nullable: true,
            minimum: 0,
            maximum: 255,
            description: "The level set, 0–255; null until one is set or a frame reports its own.",
          },
          dark: { $ref: "#/components/schemas/DarkHours" },
          auto: { $ref: "#/components/schemas/AutoBrightness" },
          lux: {
            type: "integer",
            nullable: true,
            example: 120,
            description: "The room's light as a frame last reported it (lux); null until one has.",
          },
        },
      },
      ApiStatus: {
        type: "object",
        required: ["ok", "message"],
        properties: {
          ok: {
            type: "boolean",
            example: true,
          },
          message: {
            type: "string",
            example: "API is running",
          },
        },
      },
      Account: {
        type: "object",
        required: ["enabled", "user", "people"],
        properties: {
          enabled: {
            type: "boolean",
            description: "Whether people are named at all: `cloudflare_access_team` names a Cloudflare Zero Trust team.",
          },
          user: {
            type: "object",
            nullable: true,
            description: "Who this caller is, when Cloudflare Access signed them in.",
            required: ["email"],
            properties: { email: { type: "string", example: "someone@example.com" } },
          },
          people: {
            type: "array",
            description: "Everyone signed in, for a caller who is: those with a page open now first, by email, then the rest, the latest seen first. A device not seen in thirty days is dropped. Empty for a caller Access didn't name.",
            items: {
              type: "object",
              required: ["email", "device", "online", "lastSeen"],
              properties: {
                email: { type: "string", example: "someone@example.com" },
                device: {
                  type: "string",
                  description: "The kind of device, as its page said of itself.",
                  enum: ["iPhone", "iPad", "Mac", "Windows PC", "Android phone", "Android tablet", "Chromebook", "Linux PC", "Frame", "Browser"],
                },
                alias: { type: "string", description: "What the row was called through `PUT /api/account/alias`; absent on a row with no alias.", example: "Office MacBook" },
                online: { type: "boolean", description: "A page of theirs is open on that device now." },
                lastSeen: { type: "string", format: "date-time", description: "When it arrived, or — once gone — when it left." },
              },
            },
          },
        },
      },
      StockDetail: {
        type: "object",
        required: ["symbol", "pending", "failed", "company", "metrics", "ratings", "news"],
        properties: {
          symbol: { type: "string", example: "AAPL" },
          pending: {
            type: "array",
            description: "The parts Finnhub is still being asked for.",
            items: { type: "string", enum: ["company", "metrics", "ratings", "news"] },
          },
          failed: {
            type: "array",
            description: "The parts Finnhub didn't answer for; asked again after a minute.",
            items: { type: "string", enum: ["company", "metrics", "ratings", "news"] },
          },
          company: {
            type: "object",
            nullable: true,
            description: "Null for a ticker Finnhub has no profile of, an ETF among them.",
            properties: {
              name: { type: "string", example: "Apple Inc" },
              industry: { type: "string", nullable: true, example: "Technology" },
              exchange: { type: "string", nullable: true, example: "Nasdaq" },
              marketValue: { type: "number", nullable: true, description: "In dollars.", example: 3982650400000 },
              logo: { type: "string", nullable: true, description: "On Finnhub's static host, https." },
            },
          },
          metrics: {
            type: "object",
            nullable: true,
            description: "Each null where Finnhub gives none.",
            properties: {
              week52High: { type: "number", nullable: true },
              week52Low: { type: "number", nullable: true },
              pe: { type: "number", nullable: true, description: "Price to earnings; null without earnings." },
              eps: { type: "number", nullable: true, description: "Earnings per share." },
              dividendYield: { type: "number", nullable: true, description: "A percentage; null without a dividend." },
              beta: { type: "number", nullable: true },
              averageVolume: { type: "number", nullable: true, description: "Shares a day." },
            },
          },
          ratings: {
            type: "object",
            nullable: true,
            description: "The analysts' ratings in the newest month Finnhub has.",
            properties: {
              period: { type: "string", example: "2026-11-01" },
              strongBuy: { type: "integer" },
              buy: { type: "integer" },
              hold: { type: "integer" },
              sell: { type: "integer" },
              strongSell: { type: "integer" },
            },
          },
          news: {
            type: "array",
            nullable: true,
            description: "The past week's headlines, newest first, six at most.",
            items: {
              type: "object",
              properties: {
                headline: { type: "string" },
                source: { type: "string", nullable: true },
                at: { type: "number", description: "When, in ms." },
                url: { type: "string", nullable: true, description: "The article, only if its address is https." },
              },
            },
          },
        },
      },
      Stocks: {
        type: "object",
        required: ["status", "error", "market", "quotes"],
        properties: {
          status: {
            type: "string",
            enum: ["connecting", "live", "delayed", "error"],
            description: "`live`: Finnhub's trades socket is open. `delayed`: it isn't, and the quotes are asked for every few seconds. `connecting`: neither has answered yet. `error`: Finnhub refused the key.",
          },
          error: { type: "string", nullable: true, description: "What Finnhub said when it refused the key; null otherwise." },
          market: {
            type: "object",
            description: "The US market, as Finnhub's market status says; null until it has answered.",
            properties: {
              session: { type: "string", nullable: true, description: "Finnhub's word for the session.", example: "regular" },
              isOpen: { type: "boolean", nullable: true },
              holiday: { type: "string", nullable: true, description: "The holiday's name on a day the market is shut for one." },
            },
          },
          quotes: {
            type: "array",
            description: "One a ticker, in `stock_tickers`' order.",
            items: {
              type: "object",
              required: ["symbol", "price", "previousClose", "open", "high", "low", "change", "changePercent", "at"],
              properties: {
                symbol: { type: "string", example: "SPY" },
                price: { type: "number", nullable: true, description: "The last trade's price in the regular session, else the quote's. Null for a ticker Finnhub doesn't know.", example: 672.15 },
                previousClose: { type: "number", nullable: true, example: 668.03 },
                open: { type: "number", nullable: true },
                high: { type: "number", nullable: true },
                low: { type: "number", nullable: true },
                change: { type: "number", nullable: true, description: "Against the previous close.", example: 4.12 },
                changePercent: { type: "number", nullable: true, example: 0.62 },
                at: { type: "number", nullable: true, description: "When the price was, in ms since the epoch." },
              },
            },
          },
        },
      },
      ConnectionInfo: {
        type: "object",
        required: ["client", "server", "homeAssistant"],
        properties: {
          client: {
            type: "object",
            properties: {
              address: { type: "string", nullable: true, example: "10.0.0.42" },
            },
          },
          server: {
            type: "object",
            properties: {
              hostname: { type: "string", example: "homeassistant" },
              addresses: { type: "array", items: { type: "string" }, example: ["10.0.0.10"] },
              version: { type: "string", example: "0.71.0" },
              uptimeSeconds: { type: "integer", example: 86400 },
            },
          },
          homeAssistant: {
            type: "object",
            properties: {
              host: { type: "string", example: "homeassistant:8123" },
              connected: { type: "boolean", example: true },
            },
          },
        },
      },
      SoftwareInfo: {
        type: "object",
        required: ["installed", "update"],
        properties: {
          installed: { type: "string", example: "0.113.0" },
          repoUrl: {
            type: "string",
            nullable: true,
            description: "The add-on's repository, where every version is a GitHub release tagged v<version>.",
            example: "https://github.com/thefreymaster/frame14",
          },
          update: {
            type: "object",
            nullable: true,
            properties: {
              entityId: { type: "string", example: "update.frame14_update" },
              installed: { type: "string", nullable: true, example: "0.113.0" },
              latest: { type: "string", nullable: true, example: "0.114.0" },
              available: { type: "boolean", example: true },
              releaseUrl: { type: "string", nullable: true, example: "https://github.com/thefreymaster/ha-oled-frame" },
              inProgress: { type: "boolean", example: false, description: "An install is under way (the entity's in_progress)." },
              releaseNotes: { type: "string", nullable: true, example: "- Added: a thing.\n- Fixed: another.", description: "The latest version's section of the add-on's CHANGELOG, while the store has a newer version." },
            },
          },
        },
      },
      ForecastPeriod: {
        type: "object",
        properties: {
          datetime: { type: "string", format: "date-time", example: "2026-04-26T15:00:00+00:00" },
          temperature: { type: "number", example: 68 },
          templow: { type: "number", nullable: true, example: 54 },
          condition: { type: "string", example: "partlycloudy" },
          precipitation: { type: "number", nullable: true, example: 0 },
          precipitationProbability: { type: "number", nullable: true, example: 20 },
          windSpeed: { type: "number", nullable: true, example: 10 },
          windBearing: { type: "number", nullable: true, example: 180 },
        },
      },
      WeatherResponse: {
        type: "object",
        properties: {
          state: { type: "string", example: "partlycloudy" },
          temperature: { type: "number", example: 68 },
          temperatureUnit: { type: "string", example: "°F" },
          humidity: { type: "number", example: 55 },
          windSpeed: { type: "number", example: 10 },
          windBearing: { type: "number", example: 180 },
          pressure: { type: "number", example: 30.1 },
          visibility: { type: "number", example: 10 },
          forecast: {
            type: "array",
            description: "Forecast periods from the entity's `forecast` attribute (up to 8).",
            items: { $ref: "#/components/schemas/ForecastPeriod" },
          },
          forecastDaily: {
            type: "array",
            description: "Hourly forecast from the weather.get_forecasts service (up to 8).",
            items: { $ref: "#/components/schemas/ForecastPeriod" },
          },
        },
      },
      CalendarEvent: {
        type: "object",
        properties: {
          summary: { type: "string", example: "Soccer practice" },
          start: { type: "string", nullable: true, example: "2026-10-25T17:30:00-04:00", description: "A date-time, or a date for an all-day event." },
          end: { type: "string", nullable: true, example: "2026-10-25T19:00:00-04:00", description: "For an all-day event, the day after its last." },
          allDay: { type: "boolean" },
          calendar: { type: "string", example: "Family", description: "The calendar's name." },
          calendarId: { type: "string", example: "calendar.family" },
        },
      },
      HomeWeatherResponse: {
        type: "object",
        properties: {
          state: { type: "string", example: "partlycloudy" },
          temperature: { type: "number", example: 68 },
          apparentTemperature: { type: "number", nullable: true, example: 66 },
          temperatureUnit: { type: "string", example: "°F" },
          humidity: { type: "number", example: 55 },
          windSpeed: { type: "number", nullable: true, example: 10.5 },
          windSpeedUnit: { type: "string", nullable: true, example: "mph" },
          windBearing: { type: "number", nullable: true, example: 275 },
          pressure: { type: "number", nullable: true, example: 29.75 },
          pressureUnit: { type: "string", nullable: true, example: "inHg" },
          visibility: { type: "number", nullable: true, example: 16.5 },
          visibilityUnit: { type: "string", nullable: true, example: "mi" },
          uvIndex: { type: "number", nullable: true, example: 3 },
          forecast: {
            type: "array",
            description: "Hourly forecast (up to 8 periods, from the current hour).",
            items: { $ref: "#/components/schemas/ForecastPeriod" },
          },
          forecastHours: {
            type: "array",
            description: "Hourly forecast (up to 24 periods, from the current hour), for the weather page.",
            items: { $ref: "#/components/schemas/ForecastPeriod" },
          },
          forecastDaily: {
            type: "array",
            description: "Daily forecast (up to 10 days, from today): temperature is the high, templow the low.",
            items: { $ref: "#/components/schemas/ForecastPeriod" },
          },
        },
      },
      Album: {
        type: "object",
        properties: {
          id: { type: "string" },
          albumName: { type: "string" },
        },
      },
      AlbumDetail: {
        type: "object",
        properties: {
          id: { type: "string" },
          albumName: { type: "string" },
          assets: {
            type: "array",
            items: {
              type: "object",
              properties: {
                id: { type: "string" },
              },
            },
          },
        },
      },
      EnergyResponse: {
        type: "object",
        properties: {
          production: { type: "number", example: 18.4 },
          productionUnit: { type: "string", example: "kWh" },
          consumption: { type: "number", example: 22.1 },
          consumptionUnit: { type: "string", example: "kWh" },
          currentProduction: { type: "number", example: 3200 },
          currentProductionUnit: { type: "string", example: "W" },
          currentConsumption: { type: "number", example: 1850 },
          currentConsumptionUnit: { type: "string", example: "W" },
        },
      },
      EnergyTodayPoint: {
        type: "object",
        properties: {
          time: { type: "string", format: "date-time", description: "The quarter hour's start." },
          production: { type: "number", nullable: true, example: 6240, description: "Mean solar production, W." },
          consumption: { type: "number", nullable: true, example: 1310, description: "Mean home consumption, W." },
        },
      },
      EnergyTodayResponse: {
        type: "object",
        properties: {
          start: { type: "string", format: "date-time", description: "Local midnight today." },
          end: { type: "string", format: "date-time", description: "Local midnight tomorrow." },
          points: {
            type: "array",
            description: "One per quarter hour with statistics, oldest first.",
            items: { $ref: "#/components/schemas/EnergyTodayPoint" },
          },
          selfConsumed: {
            type: "number",
            nullable: true,
            example: 6.2,
            description: "kWh of today's solar the house used itself (the smaller of production and consumption in each 5-minute slot). Null without statistics.",
          },
        },
      },
      Circuit: {
        type: "object",
        properties: {
          name: { type: "string", example: "Heat Pump 1" },
          watts: { type: "number", nullable: true, example: 712.2 },
          kwhToday: { type: "number", nullable: true, example: 4.3 },
        },
      },
      CircuitsResponse: {
        type: "object",
        properties: {
          totalWatts: { type: "number", nullable: true, example: 2181.3 },
          balanceWatts: { type: "number", nullable: true, example: 866.9 },
          circuits: {
            type: "array",
            items: { $ref: "#/components/schemas/Circuit" },
          },
        },
      },
      NivoPoint: {
        type: "object",
        properties: {
          x: { type: "string", format: "date", example: "2026-04-15" },
          y: { type: "number", nullable: true, example: 12.34 },
        },
      },
      NivoSeries: {
        type: "object",
        properties: {
          id: {
            type: "string",
            enum: ["production", "consumption", "runningProduction", "runningConsumption", "temperature"],
            example: "production",
          },
          data: {
            type: "array",
            items: { $ref: "#/components/schemas/NivoPoint" },
          },
        },
      },
      AssistConfigResponse: {
        type: "object",
        required: ["enabled"],
        properties: {
          enabled: { type: "boolean", example: true },
          error: {
            type: "string",
            enum: ["unknown_pipeline", "ha_unreachable"],
            description: "Present only when enabled is false.",
          },
          pipelineId: { type: "string", example: "01kpppasx45waqrbmh7syb8vhr" },
          name: { type: "string", example: "Jarvis" },
          language: { type: "string", example: "en" },
          sttEngine: { type: "string", example: "stt.faster_whisper" },
          ttsEngine: { type: "string", example: "tts.piper" },
          conversationEngine: { type: "string", example: "conversation.jarvis" },
          agentName: {
            type: "string",
            nullable: true,
            description: "The conversation agent's name in Home Assistant (its entity's friendly name), for the Chat page; null where the engine is no entity Home Assistant has a state for.",
            example: "Unsloth Qwen3.5 4b Gguf:q4 K M",
          },
          wakeWord: {
            type: "object",
            nullable: true,
            description: "The pipeline's wake word (0.184.0), what a device listening for it listens for: its engine, the word's id and how it is said (the engine's name for it, else made from the id). Null when the pipeline sets no wake word engine.",
            properties: {
              entity: { type: "string", example: "wake_word.openwakeword" },
              id: { type: "string", nullable: true, example: "hey_jarvis" },
              name: { type: "string", nullable: true, example: "Hey Jarvis" },
            },
          },
          usingPreferred: {
            type: "boolean",
            description: "True when assist_pipeline_id is blank and HA's preferred pipeline was used.",
          },
          speaker: {
            type: "string",
            nullable: true,
            description: "Optional media_player the reply is also played on.",
          },
          configuredId: {
            type: "string",
            description: "The unresolved option value, when it matches no pipeline.",
          },
          available: {
            type: "array",
            description: "Pipelines to choose from, when the configured id is unknown.",
            items: {
              type: "object",
              properties: {
                id: { type: "string" },
                name: { type: "string" },
              },
            },
          },
        },
      },
      ErrorResponse: {
        type: "object",
        required: ["error"],
        properties: {
          error: {
            type: "string",
            example: "Failed to fetch climate data from HA",
          },
        },
      },
    },
  },
};

export function renderSwaggerUiHtml({
  title = "Frame14 API Docs",
  specUrl = "/api/docs/openapi.json",
} = {}) {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
    <link rel="stylesheet" href="/api/docs/swagger-ui.css" />
    <style>
      html {
        box-sizing: border-box;
        overflow-y: scroll;
      }

      *,
      *::before,
      *::after {
        box-sizing: inherit;
      }

      body {
        margin: 0;
        background: #f3f5f8;
      }
    </style>
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/api/docs/swagger-ui-bundle.js"></script>
    <script src="/api/docs/swagger-ui-standalone-preset.js"></script>
    <script>
      window.ui = SwaggerUIBundle({
        url: ${JSON.stringify(specUrl)},
        dom_id: "#swagger-ui",
        deepLinking: true,
        docExpansion: "list",
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
      });
    </script>
  </body>
</html>`;
}
