# This image has no compiler, so better-sqlite3 must run from the files built
# into its package. See docs/decisions.md, 2026-12-28.
FROM node:26-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY plugin/package.json plugin/
RUN npm ci
COPY tsconfig.base.json ./
COPY shared/ shared/
COPY server/ server/
# shared/ is TS-source and gets bundled in; better-sqlite3 stays external.
RUN npm run build -w server

FROM node:26-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/server/dist/ ./dist/
# Never npm install here: it skips the lock file. See docs/decisions.md, 2026-12-28.
COPY --from=build /app/node_modules/better-sqlite3/ ./node_modules/better-sqlite3/
RUN useradd -r -u 10001 vaultsync && mkdir -p /data && chown vaultsync /data
USER vaultsync
ENV DATA_DIR=/data
EXPOSE 8080
CMD ["node", "dist/index.cjs"]
