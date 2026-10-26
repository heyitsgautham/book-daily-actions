# Image for the DailyPage web server (server.js + public/).
# The Android apps under capacitor-app/ and kotlin-app/ are built separately.
FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

COPY server.js ./
COPY src ./src
COPY public ./public

# The shelf and temporary uploads live here. Mount a volume on /app/data to keep books.
RUN mkdir -p data uploads && chown -R node:node data uploads
USER node

ENV PORT=5174 \
    DATA_DIR=/app/data \
    UPLOAD_DIR=/app/uploads
EXPOSE 5174

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" > /dev/null || exit 1

CMD ["node", "server.js"]
