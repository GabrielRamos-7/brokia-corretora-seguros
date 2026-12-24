#!/bin/sh
# docker/entrypoint.sh — ponto de entrada das imagens da api e do worker (PRD, seção 15.2).
# Uso: entrypoint.sh api|worker
set -eu
ROLE="${1:-api}"

# Aguarda PostgreSQL e Redis (timeout de 120 s; sai com 1 para o Swarm tentar de novo com delay)
node /app/dist/core/config/cli/wait-for-deps.js

case "$ROLE" in
  api)
    DATABASE_URL="$(node /app/dist/core/config/cli/print-database-url.js)"
    export DATABASE_URL
    # migrate deploy usa advisory lock do PostgreSQL: seguro com várias réplicas
    ./node_modules/.bin/prisma migrate deploy --config ./prisma.config.ts
    exec node /app/dist/server.js
    ;;
  worker)
    exec node /app/dist/jobs/worker.js
    ;;
  *)
    echo "Papel desconhecido: $ROLE (use api ou worker)" >&2
    exit 64
    ;;
esac
