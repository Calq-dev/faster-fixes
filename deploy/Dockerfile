# Self-hosted build of the web app. Build from the repo root:
#   docker build -f deploy/Dockerfile -t faster-fixes-web .
FROM node:22-bookworm-slim AS build

RUN corepack enable && corepack prepare pnpm@10.4.1 --activate \
 && apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /repo
COPY . .

RUN pnpm install --frozen-lockfile

# NEXT_PUBLIC_* values are inlined at build time.
ARG NEXT_PUBLIC_STORAGE_BASE_URL=""
ARG NEXT_PUBLIC_FF_API_ORIGIN=""
ENV NEXT_PUBLIC_IS_CLOUD=false \
    NEXT_PUBLIC_STORAGE_BASE_URL=$NEXT_PUBLIC_STORAGE_BASE_URL \
    NEXT_PUBLIC_FF_API_ORIGIN=$NEXT_PUBLIC_FF_API_ORIGIN \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production

# Build-time placeholders only; the real values come from the runtime environment.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" \
    BETTER_AUTH_SECRET="build-only-placeholder" \
    DATABASE_DRIVER=pg STORAGE_PROVIDER=s3 STORAGE_REGION=eu-central-1 MAIL_PROVIDER=ses \
    AWS_ACCESS_KEY_ID=build AWS_SECRET_ACCESS_KEY=build \
    LINEAR_TOKEN_ENCRYPTION_KEY=0000000000000000000000000000000000000000000000000000000000000000 \
    JIRA_TOKEN_ENCRYPTION_KEY=0000000000000000000000000000000000000000000000000000000000000000 \
    SLACK_TOKEN_ENCRYPTION_KEY=0000000000000000000000000000000000000000000000000000000000000000 \
    sh -c "pnpm --filter @workspace/db build \
      && pnpm --filter @fasterfixes/core --filter @fasterfixes/react build \
      && pnpm --filter @workspace/widget-embed build \
      && pnpm --filter web build"

# Reinstall only production dependencies for the runtime stage (a plain --prod install
# keeps the dev packages in node_modules/.pnpm). Build tooling such as tar
# (via @tailwindcss/oxide) and tmp (via @turbo/gen) is not needed to serve or migrate;
# prisma is a dependency of @workspace/db so the migrate service keeps its CLI; its
# schema engine is downloaded by a postinstall that the offline reinstall skips, so it
# is copied over from the full install.
RUN cp -a node_modules/.pnpm/@prisma+engines@*/node_modules/@prisma/engines /tmp/prisma-engines \
 && rm -rf node_modules apps/*/node_modules packages/*/node_modules \
 && CI=true pnpm install --prod --frozen-lockfile --offline \
 && cp -a /tmp/prisma-engines/. node_modules/.pnpm/@prisma+engines@*/node_modules/@prisma/engines/ \
 && rm -rf /tmp/prisma-engines \
 && mkdir -p /repo/apps/web/.source

# A separate stage, so the pruned packages are not left behind in a lower image layer.
FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

ENV NEXT_PUBLIC_IS_CLOUD=false \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production

COPY --from=build /repo /repo

# Run as the unprivileged node user. At runtime Next.js writes its image cache under
# .next and fumadocs regenerates .source, so both must belong to that user.
RUN chown -R node:node /repo/apps/web/.next /repo/apps/web/.source
USER node
WORKDIR /repo/apps/web

EXPOSE 3000
CMD ["node_modules/.bin/next", "start"]
