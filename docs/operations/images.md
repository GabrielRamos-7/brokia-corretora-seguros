# Imagens Docker

Duas imagens são construídas pelo projeto. Os dockerfiles ficam em `docker/` e o contexto de build
é sempre a raiz do repositório.

| Imagem       | Dockerfile              | Serviços do stack | Comando                                |
| ------------ | ----------------------- | ----------------- | -------------------------------------- |
| `brokia-api` | `docker/api.Dockerfile` | `api` e `worker`  | `api` (padrão) ou `worker`             |
| `brokia-web` | `docker/web.Dockerfile` | `web`             | `node web/server.js` (Next standalone) |

`traefik`, `postgres` e `redis` usam imagens oficiais (`traefik:v3.6`, `postgres:18-alpine` e
`redis:8-alpine`).

## Como construir

```bash
docker build -f docker/api.Dockerfile -t brokia-api:local .
docker build -f docker/web.Dockerfile -t brokia-web:local .
```

> **Não construa a partir de uma pasta do OneDrive.** Com "Arquivos Sob Demanda" ligado, os arquivos
> são pontos de reanálise (`ReparsePoint`) e o BuildKit falha com `invalid file request`. Use um
> clone fora do OneDrive (como o servidor de deploy e o CI) ou copie o projeto antes de construir.

## Medidas

Medidas de 23/12/2026, `linux/amd64`, base `node:24-slim` (Debian 12):

| Imagem       | Em disco (descompactada) | Compactada (o que vai ao registro) |
| ------------ | ------------------------ | ---------------------------------- |
| `brokia-api` | 1,05 GB                  | 222 MB                             |
| `brokia-web` | 407 MB                   | 97 MB                              |

- A base `node:24-slim` ocupa cerca de 350 MB em disco; o código da API (`/app`) tem 540 MB e o
  standalone do web, 57 MB.
- Os 540 MB da API são, em sua maior parte, dependências de produção. As maiores são o Prisma
  (cliente e CLI, que o entrypoint usa em `migrate deploy`) e o LangChain.
- **Usuário:** `docker run --rm --entrypoint id <imagem>` devolve `uid=1000(node)` nas duas imagens.
  O PID 1 é o `tini`.

## Decisões e diferenças em relação ao PRD

- **`DATABASE_URL` fictícia no `prisma generate`.** A `prisma.config.ts` exige a variável até para
  gerar o cliente, que não conecta ao banco. O dockerfile passa um valor fictício só nesse comando;
  ele não fica na imagem final.
- **`next` removido da imagem da API (-310 MB, de 1,47 GB para 1,05 GB).** O `better-auth` declara
  `next` como _peer_ opcional e o `pnpm deploy` o resolve a partir do workspace, porque o `web` usa
  Next. A API não carrega a integração com Next. O último passo do estágio de build apaga
  `node_modules/.pnpm/next@*` e `@next+*`. Para resolver na origem seria preciso mexer na resolução
  de _peers_ do `pnpm-lock.yaml` do projeto inteiro, então ficou como corte no dockerfile.
- **`web/public/.gitkeep`.** A pasta `web/public` está vazia, e o Git não versiona pastas vazias;
  num clone limpo o `COPY /repo/web/public` do dockerfile web falharia.
- **`.dockerignore` com `**/.storage`.** O `.storage` da API (relatórios gerados em desenvolvimento)
  também fica fora do contexto, não só o da raiz.
- **`.gitattributes` (`*.sh eol=lf`).** O `entrypoint.sh` roda em Linux e quebra com fim de linha
  CRLF, que o Git no Windows pode criar.

## Entrypoint e healthchecks

- `docker/entrypoints/entrypoint.sh`: espera PostgreSQL e Redis (120 s, saída 1 para o Swarm tentar
  de novo), roda `prisma migrate deploy` **só no papel `api`** (o `worker` não migra) e termina com
  `exec`, para o processo receber os sinais do `tini`.
- `docker/healthcheck/http.mjs`: `GET` com prazo de 4 s; sai 0 em 2xx e 1 no resto. Usado pela `api`
  (`/health/`) e pelo `web` (`/healthz`). O `worker` usa
  `dist/core/config/cli/redis-health.js` (`PING` autenticado).
