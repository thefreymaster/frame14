FROM node:24.7.0-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
ENV NODE_OPTIONS="--max-old-space-size=1024"
RUN npm run build

FROM node:24.7.0-alpine
LABEL \
    io.hass.name="Frame14" \
    io.hass.description="A wall-frame dashboard for Home Assistant" \
    io.hass.type="addon" \
    io.hass.arch="aarch64|amd64|armhf|armv7"

WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY --from=builder /app/dist ./dist
COPY index.js config.js entities.js openapi.js ha-socket.js ha-areas.js ha-proxy.js printer-entities.js screen.js theme.js push.js seen.js photos.js unraid.js vacuum-rooms.js origin-guard.js access.js people.js stocks.js frame14.json config.yaml ./
COPY routes ./routes

CMD ["node", "index.js"]
