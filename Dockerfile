FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package*.json ./
RUN npm ci

FROM deps AS builder
COPY . .
ENV NODE_OPTIONS="--max-old-space-size=4096"
RUN npx prisma generate
RUN npm run build

FROM mcr.microsoft.com/playwright:v1.61.0-noble AS runner
LABEL cn.ittx.blog.project="blog-nuxt" cn.ittx.blog.file-visibility="1"
WORKDIR /app
COPY --from=builder /usr/local/bin/node /usr/local/bin/node
ENV NODE_ENV=production
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
# Keep the migration CLI on the same version and dependency overrides as the builder.
COPY package*.json /opt/migrations/
RUN cd /opt/migrations \
  && node -e "const {overrides}=require('./package.json');const {version}=require('./package-lock.json').packages['node_modules/prisma'];require('fs').writeFileSync('package.json', JSON.stringify({private:true,dependencies:{prisma:version},overrides}))" \
  && npm ci --no-audit --no-fund \
  && npm cache clean --force
ENV PATH="/usr/lib/postgresql/16/bin:/opt/migrations/node_modules/.bin:${PATH}"
RUN apt-get update \
  && apt-get install -y --no-install-recommends fonts-noto-cjk postgresql-client-16 \
  && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
COPY scripts/ai-retention.mjs scripts/deploy-backup.mjs ./scripts/
COPY --from=builder /app/.output ./.output
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/node_modules/playwright ./node_modules/playwright
COPY --from=builder /app/node_modules/playwright-core ./node_modules/playwright-core
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
