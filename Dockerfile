FROM node:24-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/collaboration/package.json apps/collaboration/
COPY packages/database/package.json packages/database/
COPY packages/shared/package.json packages/shared/
RUN npm ci
COPY . .
ARG VITE_GITHUB_URL
RUN npm run db:generate && npm run build

FROM build AS runtime-deps
RUN npm prune --omit=dev --ignore-scripts

FROM node:24-bookworm-slim AS server
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=runtime-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json /app/.npmrc ./
COPY --from=build /app/scripts/check-db-role.mjs ./scripts/
COPY --from=build /app/packages ./packages
COPY --from=build /app/apps/api/package.json ./apps/api/
COPY --from=build /app/apps/collaboration/package.json ./apps/collaboration/
COPY --from=build /app/apps/web/package.json ./apps/web/
USER node
EXPOSE 4000 1234
CMD ["node","dist/apps/api/src/server.js"]

FROM caddy:2-alpine AS web
COPY --from=build /app/apps/web/dist /srv
COPY Caddyfile /etc/caddy/Caddyfile
EXPOSE 80 443
