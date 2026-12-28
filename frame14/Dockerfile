FROM node:24.24.0-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
ENV NODE_OPTIONS="--max-old-space-size=1024"
RUN npm run build

FROM node:24.24.0-alpine
LABEL \
    io.hass.name="Frame14" \
    io.hass.description="A wall-frame dashboard for Home Assistant" \
    io.hass.type="addon" \
    io.hass.arch="aarch64|amd64"

WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY --from=builder /app/dist ./dist
COPY index.js config.js entities.js openapi.js ha-socket.js ha-areas.js ha-proxy.js printer-entities.js screen.js theme.js push.js seen.js photos.js unraid.js vacuum-rooms.js origin-guard.js access.js people.js tablet.js stocks.js weather-alerts.js healthcheck.js frame14.json config.yaml ./
COPY routes ./routes

# Home Assistant's Watchdog restarts a container that Docker calls unhealthy,
# so the image says how it is itself. A `watchdog:` URL in config.yaml can't do
# it: it names the ingress port, which another program on the host's network
# may hold, and it can't name the dashboard's own port, which is an option.
# Docker 25 and newer checks every five seconds during the start period, so the
# add-on counts as started quickly. --start-interval is left out on purpose: an
# older Docker doesn't know the flag, and every install builds this image
# itself.
HEALTHCHECK --interval=60s --timeout=10s --start-period=60s --retries=3 \
    CMD ["node", "healthcheck.js"]

CMD ["node", "index.js"]
