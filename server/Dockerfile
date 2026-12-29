FROM node:22-alpine AS builder
WORKDIR /build

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src/core ./src/core
COPY src/shared ./src/shared
COPY server/src ./server/src
COPY server/vite.config.ts ./server/vite.config.ts

RUN npm run build:server

FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8787
ENV DATA_DIR=/data

COPY --from=builder /build/dist-server/leaderboardApi.mjs ./dist-server/leaderboardApi.mjs
COPY server/src/index.mjs ./src/index.mjs

VOLUME ["/data"]
EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8787/health || exit 1

CMD ["node", "src/index.mjs"]
