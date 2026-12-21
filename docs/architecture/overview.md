# Visão de serviços

O Brokia roda em produção como um stack do Docker Swarm atrás do Traefik, com o Cloudflare na
frente como proxy e DNS. A `api` e o `web` recebem tráfego da internet; `worker`, `scheduler`,
`db` e `redis` ficam isolados na rede interna.

```mermaid
flowchart LR
    user([Navegador]) -->|HTTPS| cf[Cloudflare<br/>proxy + DNS]
    cf -->|HTTPS :443| traefik[traefik<br/>TLS wildcard DNS-01]

    subgraph traefik_public [rede traefik_public — com internet]
        traefik
        api
        web
    end

    traefik -->|"/api/*, /health/"| api[api<br/>Fastify :3000]
    traefik -->|demais caminhos| web[web<br/>Next.js standalone :3000]
    web -->|SSR: API_INTERNAL_URL<br/>http://api:3000| api

    subgraph brokia_internal [rede brokia_internal — internal: true, sem internet]
        db[(db<br/>PostgreSQL)]
        redis[(redis<br/>BullMQ, cache, pub/sub)]
        worker[worker<br/>BullMQ processors]
        scheduler[scheduler<br/>Job Schedulers]
    end

    api --> db
    api --> redis
    worker --> db
    worker --> redis
    scheduler --> redis

    worker -->|HTTPS via rede brokia_egress| gemini[Google Gemini]
    worker -->|HTTPS via rede brokia_egress| resend[Resend]
    scheduler -.->|rede brokia_egress<br/>disponível| gemini
    api -->|HTTPS via traefik_public<br/>chat em streaming| gemini
    traefik -->|DNS-01| cfapi[API Cloudflare]
```

| Serviço     | Imagem                                              | Função                                  | Redes                               |
| ----------- | --------------------------------------------------- | --------------------------------------- | ----------------------------------- |
| `traefik`   | `traefik:v3.6`                                      | Proxy reverso, TLS, redirect http→https | `traefik_public`                    |
| `api`       | `ghcr.io/pycodebr/brokia-api` (comando `api`)       | API REST, Better Auth, SSE, Bull Board  | `traefik_public`, `brokia_internal` |
| `web`       | `ghcr.io/pycodebr/brokia-web`                       | Next.js standalone (landing + app)      | `traefik_public`, `brokia_internal` |
| `worker`    | `ghcr.io/pycodebr/brokia-api` (comando `worker`)    | Processa filas BullMQ                   | `brokia_internal`, `brokia_egress`  |
| `scheduler` | `ghcr.io/pycodebr/brokia-api` (comando `scheduler`) | Registra Job Schedulers                 | `brokia_internal`, `brokia_egress`  |
| `db`        | `postgres:18-alpine`                                | Banco relacional                        | `brokia_internal`                   |
| `redis`     | `redis:8-alpine`                                    | Filas, cache, pub/sub, rate limit       | `brokia_internal`                   |

::: info Saída para a internet da `api`
A `api` NÃO está em `brokia_egress`. Ela acessa a internet (Google Gemini no chat em streaming e
Resend, se necessário) porque está na rede `traefik_public`, que não é `internal`. Isso é
intencional: o chat precisa de streaming síncrono e não pode passar pelo worker.
:::

## Estrutura do repositório

| Pasta                | Conteúdo                                                                |
| -------------------- | ----------------------------------------------------------------------- |
| `api/`               | API Fastify, worker e scheduler (`@brokia/api`)                         |
| `web/`               | Frontend Next.js (`@brokia/web`), consome só a API REST                 |
| `web/design-system/` | Design system "Spectra", fonte única da verdade visual (não versionado) |
| `packages/shared`    | Contratos compartilhados: schemas Zod, enums, permissões, validadores   |
| `docs/`              | Esta documentação (VitePress)                                           |

## Ambiente local

```bash
cp .env.example .env        # preencha POSTGRES_PASSWORD, REDIS_PASSWORD e DATABASE_URL
pnpm install
docker compose up -d        # sobe db (PostgreSQL 18) e redis (Redis 8)
docker compose ps           # os dois serviços devem aparecer como healthy
```

Banco e Redis escutam apenas em `127.0.0.1`. As senhas vêm exclusivamente do `.env` local, que
não é versionado.
