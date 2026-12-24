# syntax=docker/dockerfile:1.7
# docker/api.Dockerfile — usada pelos serviços api e worker (PRD, seção 15.2).
# Contexto de build: raiz do repositório.
ARG NODE_VERSION=24
FROM node:${NODE_VERSION}-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json .npmrc ./
COPY api/package.json api/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @brokia/api... --filter @brokia/shared
COPY packages/shared packages/shared
COPY api api
# `prisma generate` não conecta ao banco, mas a prisma.config.ts exige DATABASE_URL: valor fictício
# só neste comando (não fica na imagem final).
RUN pnpm --filter @brokia/shared build \
 && DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm --filter @brokia/api exec prisma generate \
 && pnpm --filter @brokia/api build \
 && pnpm --filter @brokia/api deploy --prod /prod/api \
 && find /prod/api/node_modules/.pnpm -maxdepth 1 \( -name 'next@*' -o -name '@next+*' \) -exec rm -rf {} +
# Último passo: o better-auth declara `next` como peer opcional e o pnpm o resolve a partir do
# workspace (o web usa Next). A API não usa a integração com Next, então ~310 MB saem da imagem.

FROM node:${NODE_VERSION}-slim AS runtime
RUN apt-get update \
 && apt-get install -y --no-install-recommends tini ca-certificates openssl \
 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /prod/api ./
COPY --chown=node:node docker/entrypoints/entrypoint.sh /app/docker/entrypoints/entrypoint.sh
COPY --chown=node:node docker/healthcheck/http.mjs /app/docker/healthcheck/http.mjs
RUN chmod +x /app/docker/entrypoints/entrypoint.sh \
 && mkdir -p /app/media && chown node:node /app/media
USER node
EXPOSE 3000
ENTRYPOINT ["/usr/bin/tini", "--", "/app/docker/entrypoints/entrypoint.sh"]
CMD ["api"]
