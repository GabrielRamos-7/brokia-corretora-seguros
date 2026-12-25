# Deploy, redeploy e backup

Guia de implantação na VPS (Docker Swarm de nó único, Cloudflare na frente). O stack está descrito
em [Infraestrutura](./infrastructure) e as imagens em [Imagens Docker](./images). Dois scripts fazem
o trabalho:

| Script              | O que faz                                                                     |
| ------------------- | ----------------------------------------------------------------------------- |
| `scripts/deploy.sh` | Verifica `.env`, secrets e redes, (opcionalmente) constrói e publica, e sobe  |
| `scripts/backup.sh` | `pg_dump` do banco + `tar` dos anexos em `BACKUP_DIR`, com retenção em dias   |

## 1. Cloudflare

1. Domínio no Cloudflare, registros `A` de `@` e `www` para o IP da VPS, **com proxy** (nuvem
   laranja).
2. SSL/TLS em **Full (strict)**.
3. Token de API com permissão _Zone → DNS → Edit_ só na zona do domínio (o Traefik usa no DNS-01
   para o certificado wildcard).

## 2. Preparar a VPS (uma vez)

Docker instalado, firewall liberando só 22, 80 e 443.

```bash
docker swarm init
git clone https://github.com/GabrielRamos-7/brokia-corretora-seguros.git /opt/brokia
cd /opt/brokia
echo "$GHCR_PAT" | docker login ghcr.io -u gabrielramos-7 --password-stdin  # PAT com write:packages

# Docker Secrets (printf não deixa \n no fim do valor)
printf '%s' 'SENHA_DO_BANCO'      | docker secret create POSTGRES_PASSWORD -
printf '%s' 'SENHA_DO_REDIS'      | docker secret create REDIS_PASSWORD -
openssl rand -base64 48 | tr -d '\n' | docker secret create BETTER_AUTH_SECRET -
printf '%s' 'CHAVE_GEMINI'        | docker secret create GOOGLE_API_KEY -
printf '%s' 'CHAVE_RESEND'        | docker secret create RESEND_API_KEY -
printf '%s' 'TOKEN_CLOUDFLARE'    | docker secret create CLOUDFLARE_DNS_API_TOKEN -
```

As redes `traefik_public` (sub-rede `10.200.0.0/24`) e `brokia_egress` são criadas pelo
`deploy.sh` se não existirem.

## 3. `.env` de produção

Fica na raiz do clone (`/opt/brokia/.env`); o `stack.yml` o lê com `env_file: ../.env`. Parta do
`.env.example` e mude:

```ini
NODE_ENV=production
PORT=3000
APP_URL=https://DOMINIO
BETTER_AUTH_URL=https://DOMINIO
BETTER_AUTH_TRUSTED_ORIGINS=https://DOMINIO
CORS_ORIGINS=https://DOMINIO
ALLOWED_HOSTS=DOMINIO,localhost,127.0.0.1,api
TRUST_PROXY=10.200.0.0/24
POSTGRES_HOST=db
REDIS_HOST=redis
EMAIL_TRANSPORT=resend
EMAIL_FROM=Brokia <no-reply@DOMINIO>
API_INTERNAL_URL=http://api:3000
DOMAIN=DOMINIO
ACME_EMAIL=...
GHCR_OWNER=gabrielramos-7
```

Regras (o `deploy.sh` recusa o deploy se alguma falhar):

- **Nenhum secret com valor no `.env`.** O arquivo inteiro vai para os contêineres, inclusive o
  `web`. `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `BETTER_AUTH_SECRET`, `GOOGLE_API_KEY`,
  `RESEND_API_KEY`, `CLOUDFLARE_DNS_API_TOKEN` e `SEED_USER_PASSWORD` ficam vazios.
- **`DATABASE_URL` vazio.** A API monta a URL com `POSTGRES_*` e o secret; uma URL de
  desenvolvimento aqui apontaria para `localhost`.
- A própria API ainda exige em produção: URLs `https`, `TRUST_PROXY`, `EMAIL_TRANSPORT=resend` e as
  chaves do Resend e do Gemini (`api/src/core/config/env.ts`).

## 4. Primeiro deploy

```bash
cd /opt/brokia
scripts/deploy.sh --build
```

O `--build` constrói as duas imagens com a tag do commit atual (`git rev-parse --short HEAD`),
publica no GHCR e faz `docker stack deploy --detach=false`, que espera os serviços convergirem. As
migrations rodam sozinhas no entrypoint da `api`. No fim o script testa `/health/` e `/healthz` no
Traefik local.

Depois, crie o primeiro superadmin (a senha é pedida no terminal):

```bash
docker exec -it "$(docker ps -qf name=brokia_api | head -n1)" \
  node dist/scripts/create-superadmin.js --email voce@exemplo.com --name "Seu Nome"
```

## 5. Redeploy rápido

Depois de um push na `main`:

```bash
cd /opt/brokia && git pull --ff-only && scripts/deploy.sh --build
```

`api` e `web` atualizam com `start-first` (a nova réplica sobe antes de a antiga parar) e voltam
sozinhas para a versão anterior se o healthcheck falhar (`failure_action: rollback`).

Sem `--build`, o script faz o deploy de uma tag já publicada:

```bash
scripts/deploy.sh            # tag do commit atual
scripts/deploy.sh a1b2c3d    # tag específica (rollback manual)
```

Cada deploy é anotado em `.deploys.log` (data e tag), para saber para qual tag voltar.

::: warning Migrations e rollback
Voltar para uma tag anterior **não desfaz migrations**. Se a versão nova mudou o schema de forma
incompatível, restaure o backup feito antes do deploy.
:::

## 6. Backup

```bash
scripts/backup.sh
```

Grava em `BACKUP_DIR` (padrão `/var/backups/brokia`):

- `brokia-db-AAAAMMDD-HHMMSS.dump`: `pg_dump -Fc`, conferido com `pg_restore --list`.
- `brokia-media-AAAAMMDD-HHMMSS.tar.gz`: o volume `brokia_media` sem `reports/` (exportações
  temporárias).

Arquivos com mais de `BACKUP_RETENTION_DAYS` dias (padrão 14) são apagados. Agende no cron do root:

```cron
0 3 * * * /opt/brokia/scripts/backup.sh >> /var/log/brokia-backup.log 2>&1
```

O backup fica **na própria VPS**: copie `BACKUP_DIR` para outro lugar (rclone, S3, outro servidor),
ou perder a VPS leva o backup junto. Rode também um backup manual antes de cada deploy com
migrations.

### Restaurar

```bash
docker service scale brokia_api=0 brokia_worker=0     # ninguém escrevendo no banco
DB=$(docker ps -qf name=brokia_db | head -n1)
docker exec -i "$DB" pg_restore -U brokia -d brokia --clean --if-exists --no-owner \
  < /var/backups/brokia/brokia-db-AAAAMMDD-HHMMSS.dump
docker run --rm -i -v brokia_media:/media alpine:3 tar -xzf - -C /media \
  < /var/backups/brokia/brokia-media-AAAAMMDD-HHMMSS.tar.gz
docker run --rm -v brokia_media:/media alpine:3 chown -R 1000:1000 /media
docker service scale brokia_api=1 brokia_worker=1
```

## Problemas comuns

| Sintoma                                    | Onde olhar                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------ |
| `api` reiniciando                          | `docker service logs brokia_api` — "Configuração inválida" aponta a variável   |
| Certificado padrão do Traefik / erro TLS   | `docker service logs brokia_traefik` — token do Cloudflare ou permissão errada |
| 404 do Traefik                             | `DOMAIN` no `.env` diferente do host acessado                                  |
| `deploy.sh`: imagem indisponível           | tag não publicada ou falta `docker login ghcr.io`                              |
| Build falha com `invalid file request`     | build a partir de pasta do OneDrive; use outro clone                           |
