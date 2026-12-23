FROM node:22-alpine AS base
RUN apk add --no-cache python3 make g++ sqlite openssl ca-certificates tzdata dumb-init
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:22-alpine AS web-builder
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build && npm prune --omit=dev && npm cache clean --force

FROM base AS runner
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 appuser
COPY --from=deps /app/node_modules ./node_modules
COPY --chown=appuser:nodejs . .
COPY --from=web-builder --chown=appuser:nodejs /app/web/node_modules ./web/node_modules
COPY --from=web-builder --chown=appuser:nodejs /app/web/.next ./web/.next
COPY --from=web-builder --chown=appuser:nodejs /app/web/public ./web/public
COPY --from=web-builder --chown=appuser:nodejs /app/web/package.json ./web/package.json
RUN mkdir -p data uploads backups logs exports storage \
    && chown -R appuser:nodejs data uploads backups logs exports storage \
    && chmod +x scripts/start-render.sh
USER appuser
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD ["sh","-c","node -e \"require('http').get('http://127.0.0.1:'+(process.env.PORT||3001)+'/api/health',r=>r.statusCode===200?process.exit(0):process.exit(1)).on('error',()=>process.exit(1))\""]
ENTRYPOINT ["/usr/bin/dumb-init","--"]
CMD ["sh","scripts/start-render.sh"]
