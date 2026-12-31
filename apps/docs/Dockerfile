# syntax=docker/dockerfile:1.7
# Build context is the MONOREPO ROOT (see docker-compose.yml / build context).
# The committed apps/docs/public/openapi.json is the deployed spec; it is kept
# fresh by `npm run docs:api` + the CI drift check, so no backend source is
# needed in this image.

FROM node:20.11.0-alpine AS base

# ---- pruner: produce a focused workspace subset for @vms/docs ----
FROM base AS pruner
WORKDIR /app
COPY . .
RUN npx --yes turbo@2 prune @vms/docs --docker

# ---- deps: install dependencies from the pruned lockfile ----
FROM base AS deps
WORKDIR /app
COPY --from=pruner /app/out/json/ ./
RUN npm ci --ignore-scripts

# ---- builder: produce the Next.js standalone output ----
FROM base AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/ ./
COPY --from=pruner /app/out/full/ ./
RUN npx turbo run build --filter=@vms/docs

# ---- runner: minimal runtime image ----
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=4100
ENV HOSTNAME=0.0.0.0

RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs

COPY --from=builder --chown=nextjs:nodejs /app/apps/docs/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/docs/public ./apps/docs/public
COPY --from=builder --chown=nextjs:nodejs /app/apps/docs/.next/static ./apps/docs/.next/static

USER nextjs
EXPOSE 4100
CMD ["node", "apps/docs/server.js"]
