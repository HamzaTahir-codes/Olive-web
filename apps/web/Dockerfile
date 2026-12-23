# syntax=docker/dockerfile:1.7
# Olivia Market web (Next.js 15 standalone). Build context = REPO ROOT:
#   docker build -f apps/web/Dockerfile -t olivia-web \
#     --build-arg NEXT_PUBLIC_API_URL=/api/v1 \
#     --build-arg NEXT_PUBLIC_SITE_URL=https://olivia.market .
# Runtime env (read on the server at request time, NOT baked in):
#   API_INTERNAL_URL=http://api:4000/api/v1   HOSTNAME=0.0.0.0   PORT=3000   KEEP_ALIVE_TIMEOUT=65000

ARG NODE_IMAGE=node:22-alpine

FROM ${NODE_IMAGE} AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ---- deps: only the manifests needed to resolve the @olivia/web workspace (cache-friendly) ----
FROM base AS deps
COPY package.json package-lock.json ./
COPY packages/design-tokens/package.json ./packages/design-tokens/package.json
COPY apps/web/package.json ./apps/web/package.json
# The lockfile references every workspace; the api manifest keeps `npm ci` consistent (its deps are NOT installed).
COPY apps/api/package.json ./apps/api/package.json
RUN --mount=type=cache,target=/root/.npm \
    npm ci --workspace @olivia/web --include-workspace-root --no-audit --no-fund --ignore-scripts

# ---- build ----
FROM deps AS build
COPY packages/design-tokens ./packages/design-tokens
COPY apps/web ./apps/web
# Never ship a host dev/build dir that slipped into the context.
RUN rm -rf apps/web/.next apps/web/.next-build

# NEXT_PUBLIC_* are inlined into the client bundle at build time.
ARG NEXT_PUBLIC_API_URL=/api/v1
ARG NEXT_PUBLIC_SITE_URL=http://localhost
ARG NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
ARG NEXT_PUBLIC_S3_PUBLIC_URL=http://localhost:9000/olivia
ARG NEXT_PUBLIC_CDN_URL=
# Only used while prerendering ISR pages during the build; pages degrade gracefully if unreachable
# and are regenerated at runtime against the runtime API_INTERNAL_URL.
ARG BUILD_API_INTERNAL_URL=http://api:4000/api/v1
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL} \
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=${NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY} \
    NEXT_PUBLIC_S3_PUBLIC_URL=${NEXT_PUBLIC_S3_PUBLIC_URL} \
    NEXT_PUBLIC_CDN_URL=${NEXT_PUBLIC_CDN_URL} \
    NODE_ENV=production
RUN API_INTERNAL_URL=${BUILD_API_INTERNAL_URL} npm run build -w @olivia/web

# ---- runtime: standalone server, non-root ----
FROM ${NODE_IMAGE} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    KEEP_ALIVE_TIMEOUT=65000 \
    API_INTERNAL_URL=http://api:4000/api/v1

RUN addgroup -g 1001 -S nodejs && adduser -S -u 1001 -G nodejs nextjs

# outputFileTracingRoot = repo root → server lives at apps/web/server.js inside the standalone tree.
COPY --from=build --chown=1001:1001 /app/apps/web/.next/standalone ./
COPY --from=build --chown=1001:1001 /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=1001:1001 /app/apps/web/public ./apps/web/public
# Boot wrapper: starts server.js, then revalidates ISR pages prerendered without the API.
COPY --from=build --chown=1001:1001 /app/apps/web/start.cjs ./apps/web/start.cjs
# Writable ISR / image-optimizer cache owned by the runtime user.
RUN mkdir -p apps/web/.next/cache && chown -R 1001:1001 apps/web/.next

USER 1001
EXPOSE 3000

HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "apps/web/start.cjs"]
