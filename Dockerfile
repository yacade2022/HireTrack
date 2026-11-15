# syntax=docker/dockerfile:1
# Multi-stage build: dependencies and build tools never reach the final image,
# which only contains Next.js' standalone server (~150 MB instead of >1 GB).

ARG NODE_VERSION=22-alpine

# ── 1. Dependencies (cached as long as the lockfile and schema don't change) ───
FROM node:${NODE_VERSION} AS deps
WORKDIR /app
# Husky hooks are for developers' machines only.
ENV HUSKY=0
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# postinstall runs `prisma generate`, hence the schema copied above.
RUN npm ci

# ── 2. Build ───────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION} AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Runtime secrets are not available (and must not be baked in) at build time.
ENV SKIP_ENV_VALIDATION=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate && npm run build

# ── 3. Migrations (one-off job used by docker-compose / release step) ──────────
FROM node:${NODE_VERSION} AS migrator
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json prisma.config.ts ./
COPY prisma ./prisma
CMD ["npx", "prisma", "migrate", "deploy"]

# ── 4. Runtime ─────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION} AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# Never run as root inside the container.
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
