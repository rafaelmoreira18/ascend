# syntax=docker/dockerfile:1

# Image of the Ascend API. The build context is the REPOSITORY ROOT (npm workspaces):
#
#   docker build -f apps/api/Dockerfile -t ascend-api .
#
# The same image serves the API and runs migrations:
#
#   docker run ascend-api                                        # node dist/main
#   docker run ascend-api node dist/database/cli.js migrate      # as ascend_owner
#
# The root .dockerignore is an allowlist; a new workspace the API depends on must be added there and to
# the manifest list below.

ARG NODE_VERSION=24
ARG DEBIAN_RELEASE=trixie

# ---- base: toolchain shared by the two install stages ---------------------------------------------------
FROM node:${NODE_VERSION}-${DEBIAN_RELEASE}-slim AS base
ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false
WORKDIR /repo

# Manifests only, so the dependency layers are reused until a package.json or the lockfile changes.
# npm needs every workspace manifest to agree with the lockfile, including the ones it will not install.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/domain/package.json packages/domain/
COPY packages/contracts/package.json packages/contracts/
COPY infra/package.json infra/

# ---- build: all dependencies, compile the shared rules and the API ---------------------------------------
FROM base AS build
# The API's own dependencies plus the root ones (TypeScript, which also compiles @ascend/domain).
RUN --mount=type=cache,target=/root/.npm \
    npm ci --workspace @ascend/api --include-workspace-root
COPY tsconfig.base.json ./
COPY packages/domain/ packages/domain/
COPY apps/api/ apps/api/
# The API's build script compiles @ascend/domain first (CommonJS and ESM), then runs `nest build`.
RUN npm run build --workspace @ascend/api

# ---- deps: production dependencies only ------------------------------------------------------------------
FROM base AS deps
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --workspace @ascend/api \
    # npm may or may not nest packages under the workspace; the runtime stage copies both folders.
    && mkdir -p apps/api/node_modules

# ---- runtime: no shell, no package manager, unprivileged user --------------------------------------------
FROM gcr.io/distroless/nodejs${NODE_VERSION}-debian13:nonroot AS runtime

# Certificate authorities of RDS, so the PostgreSQL connection can be verified (sslmode=verify-full).
ADD --chmod=444 https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /etc/ssl/certs/rds-global-bundle.pem

ENV NODE_ENV=production \
    API_PORT=3200 \
    PATH=/nodejs/bin:/usr/local/bin:/usr/bin:/bin \
    NODE_EXTRA_CA_CERTS=/etc/ssl/certs/rds-global-bundle.pem \
    # Assembles DATABASE_URL and friends from the parts ECS injects; see the file for the contract.
    NODE_OPTIONS=--require=/app/runtime-env.cjs

COPY infra/docker/runtime-env.cjs infra/docker/healthcheck.cjs /app/
COPY --from=deps /repo/node_modules /app/node_modules
COPY --from=deps /repo/apps/api/node_modules /app/apps/api/node_modules
# node_modules/@ascend/domain is a link into packages/domain, which only needs its manifest and dist.
COPY --from=build /repo/packages/domain/package.json /app/packages/domain/package.json
COPY --from=build /repo/packages/domain/dist /app/packages/domain/dist
COPY --from=build /repo/apps/api/package.json /app/apps/api/package.json
COPY --from=build /repo/apps/api/dist /app/apps/api/dist

WORKDIR /app/apps/api
USER nonroot
EXPOSE 3200

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 CMD ["node", "/app/healthcheck.cjs"]

# The base image's entrypoint is the node binary; clearing it lets one image run both commands above.
ENTRYPOINT []
CMD ["node", "dist/main"]
