#!/usr/bin/env bash
# scripts/backup.sh — backup do PostgreSQL e dos anexos (volume media) do stack.
# Rode na VPS, a partir do clone do repositório (lê o .env da raiz).
#
#   scripts/backup.sh
#
# Cron sugerido (todo dia às 03:00):
#   0 3 * * * /opt/brokia/scripts/backup.sh >> /var/log/brokia-backup.log 2>&1
#
# Gera em BACKUP_DIR: <stack>-db-<data>.dump (pg_dump -Fc) e <stack>-media-<data>.tar.gz, e apaga
# os arquivos com mais de BACKUP_RETENTION_DAYS dias. Copie BACKUP_DIR para fora da VPS.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/.env"

die() { echo "✖ $*" >&2; exit 1; }
info() { echo "→ $(date -Is) $*"; }

# Mesmo leitor do deploy.sh: não executa o .env.
env_get() {
  local line
  line="$(grep -E "^$1=" "$ENV_FILE" | tail -n 1 | tr -d '\r')" || true
  printf '%s' "${line#*=}"
}

[ -f "$ENV_FILE" ] || die ".env não encontrado em $ROOT"
STACK_NAME="$(env_get STACK_NAME)"
STACK_NAME="${STACK_NAME:-brokia}"
BACKUP_DIR="$(env_get BACKUP_DIR)"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/brokia}"
RETENTION="$(env_get BACKUP_RETENTION_DAYS)"
RETENTION="${RETENTION:-14}"
POSTGRES_USER="$(env_get POSTGRES_USER)"
POSTGRES_DB="$(env_get POSTGRES_DB)"
[ -n "$POSTGRES_USER" ] && [ -n "$POSTGRES_DB" ] || die "POSTGRES_USER e POSTGRES_DB são obrigatórios no .env"
[[ "$RETENTION" =~ ^[0-9]+$ ]] || die "BACKUP_RETENTION_DAYS deve ser um número de dias"

DB_CONTAINER="$(docker ps -q --filter "label=com.docker.swarm.service.name=${STACK_NAME}_db" | head -n 1)"
[ -n "$DB_CONTAINER" ] || die "Contêiner do serviço ${STACK_NAME}_db não está rodando"

umask 077
mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
DB_FILE="$BACKUP_DIR/$STACK_NAME-db-$STAMP.dump"
MEDIA_FILE="$BACKUP_DIR/$STACK_NAME-media-$STAMP.tar.gz"
trap 'rm -f "$DB_FILE.part" "$MEDIA_FILE.part"' EXIT

# --- PostgreSQL -----------------------------------------------------------------------------
info "Dump do banco $POSTGRES_DB"
docker exec "$DB_CONTAINER" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc --no-owner >"$DB_FILE.part"
docker exec -i "$DB_CONTAINER" pg_restore --list <"$DB_FILE.part" >/dev/null \
  || die "O dump gerado não é legível pelo pg_restore"
mv "$DB_FILE.part" "$DB_FILE"

# --- Anexos ---------------------------------------------------------------------------------
# reports/ fica de fora: são exportações temporárias (REPORT_EXPORT_TTL_DAYS) e podem ser geradas de novo.
info "Arquivos do volume ${STACK_NAME}_media"
docker run --rm -v "${STACK_NAME}_media:/media:ro" alpine:3 \
  tar -czf - -C /media --exclude=./reports . >"$MEDIA_FILE.part"
mv "$MEDIA_FILE.part" "$MEDIA_FILE"

# --- Retenção -------------------------------------------------------------------------------
find "$BACKUP_DIR" -maxdepth 1 -type f -name "$STACK_NAME-*" -mtime +"$RETENTION" -print -delete \
  | sed 's/^/  removido: /'

info "Backup concluído:"
ls -lh "$DB_FILE" "$MEDIA_FILE" | awk '{print "  " $5 "  " $NF}'
