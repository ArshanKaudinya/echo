# syntax=docker/dockerfile:1
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build && npm run build:migrate

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    AUDIO_STORAGE_DIR=/data/audio
RUN addgroup -S echo && adduser -S echo -G echo && mkdir -p /data/audio /data/secrets && chown echo:echo /data/audio /data/secrets
COPY --from=build --chown=echo:echo /app/.next/standalone ./
COPY --from=build --chown=echo:echo /app/.next/static ./.next/static
COPY --from=build --chown=echo:echo /app/public ./public
COPY --from=build --chown=echo:echo /app/drizzle ./drizzle
COPY --from=build --chown=echo:echo /app/dist/migrate.cjs ./migrate.cjs
COPY --chown=echo:echo docker-entrypoint.sh ./docker-entrypoint.sh
USER echo
EXPOSE 3000
ENTRYPOINT ["sh", "./docker-entrypoint.sh"]
