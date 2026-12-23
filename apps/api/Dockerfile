# syntax=docker/dockerfile:1.7
# Olivia Market API image. Build context = REPO ROOT:
#   docker build -f apps/api/Dockerfile -t olivia-api .
# Entrypoints (same image):
#   api     : node dist/server.js            (default CMD)
#   worker  : node dist/worker.js
#   migrate : npx prisma migrate deploy      (uses DIRECT_URL)
#   seed    : npm run db:seed                (idempotent)

ARG NODE_IMAGE=node:22-alpine

FROM ${NODE_IMAGE} AS base
RUN apk add --no-cache openssl libc6-compat
WORKDIR /app

# ---- workspace manifests only (keeps the npm ci layer cached when only source changes) ----
FROM base AS manifests
COPY . /tmp/src
RUN cd /tmp/src \
 && find . -name package.json -not -path "*/node_modules/*" | while read -r f; do \
      mkdir -p "/app/$(dirname "$f")" && cp "$f" "/app/$f"; \
    done \
 && cp package-lock.json /app/

# ---- full deps (dev included) for building ----
FROM base AS deps
COPY --from=manifests /app/ ./
COPY apps/api/prisma ./apps/api/prisma
RUN --mount=type=cache,target=/root/.npm \
    npm ci -w @olivia/api --include-workspace-root=false --no-audit --no-fund

# ---- compile TypeScript ----
FROM deps AS build
COPY apps/api ./apps/api
RUN npm run prisma:generate -w @olivia/api && npm run build -w @olivia/api

# ---- production deps only (prisma CLI is a runtime dependency for migrate deploy) ----
FROM base AS prod-deps
COPY --from=manifests /app/ ./
COPY apps/api/prisma ./apps/api/prisma
RUN --mount=type=cache,target=/root/.npm \
    npm ci -w @olivia/api --include-workspace-root=false --omit=dev --no-audit --no-fund \
 && npx -w @olivia/api prisma generate

# ---- runtime ----
FROM ${NODE_IMAGE} AS runtime
RUN apk add --no-cache openssl libc6-compat tini
ENV NODE_ENV=production \
    PORT=4000 \
    HOST=0.0.0.0 \
    HOME=/tmp \
    NPM_CONFIG_CACHE=/tmp/.npm \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    PRISMA_HIDE_UPDATE_MESSAGE=1
WORKDIR /app/apps/api

COPY --from=prod-deps --chown=1000:1000 /app/node_modules /app/node_modules
COPY --from=manifests --chown=1000:1000 /app/package.json /app/package.json
COPY --from=build --chown=1000:1000 /app/apps/api/package.json ./package.json
COPY --from=build --chown=1000:1000 /app/apps/api/prisma ./prisma
COPY --from=build --chown=1000:1000 /app/apps/api/scripts ./scripts
COPY --from=build --chown=1000:1000 /app/apps/api/dist ./dist

# Numeric non-root user (k8s runAsNonRoot). Root FS may be read-only: only /tmp is written (HOME, npm cache).
USER 1000:1000
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health/live" >/dev/null || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/server.js"]
