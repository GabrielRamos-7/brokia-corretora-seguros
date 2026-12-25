#!/usr/bin/env bash
# scripts/deploy.sh — deploy do stack no Docker Swarm (VPS de nó único).
# Rode na VPS, a partir do clone do repositório (o .env de produção fica na raiz do clone).
#
#   scripts/deploy.sh            deploy da tag do commit atual (imagens já publicadas no GHCR)
#   scripts/deploy.sh <tag>      deploy de uma tag já publicada (também serve de rollback)
#   scripts/deploy.sh --build    redeploy rápido: constrói as imagens do commit atual na VPS,
#                                publica no GHCR e faz o deploy
#
# Redeploy rápido depois de um push na main:  git pull --ff-only && scripts/deploy.sh --build
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
ENV_FILE="$ROOT/.env"
HISTORY_FILE="$ROOT/.deploys.log"

die() { echo "✖ $*" >&2; exit 1; }
info() { echo "→ $*"; }

# Lê CHAVE=valor do .env sem executar nada: valores como "Brokia <no-reply@...>" quebram um
# `source`. A última ocorrência vence; o \r de arquivos salvos no Windows é removido.
env_get() {
  local line
  line="$(grep -E "^$1=" "$ENV_FILE" | tail -n 1 | tr -d '\r')" || true
  printf '%s' "${line#*=}"
}

BUILD=false
TAG=""
for arg in "$@"; do
  case "$arg" in
    --build) BUILD=true ;;
    -h | --help) sed -n '2,10p' "$0"; exit 0 ;;
    -*) die "Opção desconhecida: $arg" ;;
    *) [ -z "$TAG" ] || die "Passe no máximo uma tag"; TAG="$arg" ;;
  esac
done
if $BUILD && [ -n "$TAG" ]; then die "--build usa o commit atual; não passe uma tag"; fi

# --- Verificações ---------------------------------------------------------------------------
[ -f "$ENV_FILE" ] || die ".env não encontrado em $ROOT"
command -v docker >/dev/null || die "docker não está instalado"
[ "$(docker info --format '{{.Swarm.LocalNodeState}}')" = active ] \
  || die "Swarm inativo: rode 'docker swarm init' antes"

# Variáveis ${...} do docker/stack.yml
for key in DOMAIN ACME_EMAIL GHCR_OWNER POSTGRES_USER POSTGRES_DB; do
  value="$(env_get "$key")"
  [ -n "$value" ] || die "$key está vazio no .env"
  export "$key=$value"
done
STACK_NAME="$(env_get STACK_NAME)"
STACK_NAME="${STACK_NAME:-brokia}"

[ "$(env_get NODE_ENV)" = production ] || die "NODE_ENV deve ser production no .env da VPS"
[ -z "$(env_get DATABASE_URL)" ] \
  || die "DATABASE_URL deve ficar vazio no .env da VPS (a API monta a URL com POSTGRES_* e o secret)"
# O .env inteiro vai para os contêineres (inclusive o web): secrets só por Docker Secret.
for key in POSTGRES_PASSWORD REDIS_PASSWORD BETTER_AUTH_SECRET GOOGLE_API_KEY RESEND_API_KEY \
  CLOUDFLARE_DNS_API_TOKEN SEED_USER_PASSWORD; do
  [ -z "$(env_get "$key")" ] || die "$key tem valor no .env; em produção ele vem de Docker Secret"
done

SECRETS=(CLOUDFLARE_DNS_API_TOKEN POSTGRES_PASSWORD REDIS_PASSWORD BETTER_AUTH_SECRET GOOGLE_API_KEY
  RESEND_API_KEY)
missing=()
for secret in "${SECRETS[@]}"; do
  docker secret inspect "$secret" >/dev/null 2>&1 || missing+=("$secret")
done
[ ${#missing[@]} -eq 0 ] || die "Docker Secrets ausentes: ${missing[*]}
  Crie cada um com: printf '%s' 'VALOR' | docker secret create NOME -"

# Redes externas do stack (idempotente)
ensure_network() {
  local name="$1"
  shift
  if ! docker network inspect "$name" >/dev/null 2>&1; then
    info "Criando a rede $name"
    docker network create --driver overlay "$@" "$name" >/dev/null
  fi
}
ensure_network traefik_public --subnet 10.200.0.0/24 # TRUST_PROXY=10.200.0.0/24
ensure_network brokia_egress

# --- Imagens --------------------------------------------------------------------------------
if $BUILD; then
  [ -z "$(git status --porcelain --untracked-files=no)" ] \
    || die "Há alterações não commitadas; o --build só publica commits"
  TAG="$(git rev-parse --short HEAD)"
  for app in api web; do
    image="ghcr.io/$GHCR_OWNER/brokia-$app:$TAG"
    info "Construindo $image"
    docker build -f "docker/$app.Dockerfile" -t "$image" .
    docker push "$image"
  done
fi
TAG="${TAG:-$(git rev-parse --short HEAD)}"
export IMAGE_TAG="$TAG"

# Falha cedo se a tag não existe no registro (e deixa as imagens em cache para o deploy).
for app in api web; do
  docker pull -q "ghcr.io/$GHCR_OWNER/brokia-$app:$IMAGE_TAG" >/dev/null \
    || die "Imagem ghcr.io/$GHCR_OWNER/brokia-$app:$IMAGE_TAG indisponível (tag publicada? 'docker login ghcr.io' feito?)"
done

# --- Deploy ---------------------------------------------------------------------------------
info "Deploy do stack $STACK_NAME com a tag $IMAGE_TAG"
docker stack deploy -c docker/stack.yml --with-registry-auth --prune --detach=false "$STACK_NAME"
echo "$(date -Is) $IMAGE_TAG" >>"$HISTORY_FILE"

docker stack services "$STACK_NAME"

# Teste direto no Traefik local (-k: o certificado pode ainda estar sendo emitido).
for path in /health/ /healthz; do
  if curl -fsSk --max-time 10 --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN$path" >/dev/null; then
    info "$path OK"
  else
    echo "⚠ $path não respondeu ainda; veja: docker service logs ${STACK_NAME}_api" >&2
  fi
done
info "Pronto. Rollback: scripts/deploy.sh <tag anterior> (histórico em .deploys.log)"
