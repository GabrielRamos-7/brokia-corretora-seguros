# Infraestrutura (Docker Swarm)

O stack de produção é `docker/stack.yml`, para uma VPS de nó único. As variáveis `${...}` do arquivo
(`DOMAIN`, `ACME_EMAIL`, `GHCR_OWNER`, `IMAGE_TAG`, `POSTGRES_USER`, `POSTGRES_DB`) vêm do ambiente
exportado pelo script de deploy. O guia de implantação está na seção 16 do PRD; as imagens, em
[Imagens Docker](./images).

```bash
docker stack deploy -c docker/stack.yml --with-registry-auth brokia
```

> **Pendente de definição:** o domínio de produção e a configuração do Cloudflare ainda não estão
> decididos. Nada em `docker/` tem o domínio escrito: tudo usa `${DOMAIN}`. O `.env.example` traz
> `brokia.digital` apenas como valor de exemplo.

## Serviços

| Serviço   | Imagem                            | Réplicas | Healthcheck                         | Prazo de parada |
| --------- | --------------------------------- | -------- | ----------------------------------- | --------------- |
| `traefik` | `traefik:v3.6`                    | 1        | `traefik healthcheck --ping`        | 30 s            |
| `api`     | `ghcr.io/<dono>/brokia-api:<tag>` | 1        | `GET /health/` (início: 120 s)      | 30 s            |
| `web`     | `ghcr.io/<dono>/brokia-web:<tag>` | 1        | `GET /healthz` (início: 40 s)       | 20 s            |
| `worker`  | `ghcr.io/<dono>/brokia-api:<tag>` | 1        | `PING` no Redis (`redis-health.js`) | 60 s            |
| `db`      | `postgres:18-alpine`              | 1        | `pg_isready`                        | 60 s            |
| `redis`   | `redis:8-alpine`                  | 1        | `redis-cli ping`                    | 30 s            |

- **Política de reinício:** `on-failure`, espera de 10 s, até 10 tentativas em 120 s. Uma saída com
  código 0 (parada limpa, como num `docker stop`) **não** reinicia a tarefa; o Swarm só repõe o que
  falha.
- **Atualização:** `api` e `web` usam `start-first` (a nova sobe antes de a antiga parar) com
  `failure_action: rollback`; `worker` e `traefik` usam `stop-first`, para nunca haver dois workers
  consumindo as filas.
- **Recursos:** cada serviço tem `limits` e `reservations` (por exemplo, `api` 1 CPU e 768 MB;
  `db` 1,5 CPU e 2 GB).
- **Colocação:** tudo no nó manager, porque os volumes são locais.

## Redes

| Rede              | Tipo                                | Internet | Serviços                | Criada por                                        |
| ----------------- | ----------------------------------- | -------- | ----------------------- | ------------------------------------------------- |
| `traefik_public`  | overlay, `external`                 | Sim      | `traefik`, `api`, `web` | `docker network create`, sub-rede `10.200.0.0/24` |
| `brokia_internal` | overlay, `internal: true`           | **Não**  | os seis serviços        | o próprio stack (nome fixo, sem prefixo)          |
| `brokia_egress`   | overlay, `external`, sem `internal` | Sim      | `worker`                | `docker network create`                           |

- `db` e `redis` ficam **só** em `brokia_internal` e não publicam portas.
- O `worker` nunca entra em `traefik_public`: ele sai à internet pela `brokia_egress` (Resend e
  Gemini) e não recebe tráfego do Traefik.
- A `api` sai à internet pela `traefik_public` (chat em streaming com o Gemini).
- `TRUST_PROXY=10.200.0.0/24` é a sub-rede da `traefik_public`.

## Volumes

| Volume (nome real)   | Montado em            | Serviços        | Conteúdo                    |
| -------------------- | --------------------- | --------------- | --------------------------- |
| `brokia_postgresql`  | `/var/lib/postgresql` | `db`            | Dados do PostgreSQL         |
| `brokia_redis`       | `/data`               | `redis`         | AOF do Redis (filas)        |
| `brokia_media`       | `/app/media`          | `api`, `worker` | `attachments/` e `reports/` |
| `brokia_letsencrypt` | `/letsencrypt`        | `traefik`       | `acme.json` (certificados)  |

## Roteamento (Traefik)

| Regra                                                     | Destino                            | Prioridade |
| --------------------------------------------------------- | ---------------------------------- | ---------- |
| `Host(DOMAIN) && (PathPrefix(/api/) \|\| Path(/health/))` | `api:3000`                         | 100        |
| `Host(DOMAIN)` (o resto, inclusive `/healthz`)            | `web:3000`                         | 1          |
| `Host(www.DOMAIN)`                                        | redirecionamento 301 para `DOMAIN` | —          |
| porta 80                                                  | redirecionamento para `https`      | —          |
| outros hosts                                              | 404 do Traefik                     | —          |

`/health/` está sob a regra da `api`; `/healthz` não começa com `/api`, então cai no `web`;
`/api/admin/queues` (Bull Board) cai na `api`. Os `healthcheck` dos próprios serviços no Traefik
(`loadbalancer.healthcheck`) tiram do balanceamento uma réplica que não responde.

### Certificado e IPs do Cloudflare

- Um único resolver ACME (`cloudflare`) com desafio DNS-01, para o certificado wildcard
  (`DOMAIN` e `*.DOMAIN`). Nunca misture `tlschallenge` e `dnschallenge` no mesmo resolver.
- `forwardedHeaders.trustedIPs` (entrypoints `web` e `websecure`) lista as faixas do Cloudflare, que
  também estão em `docker/traefik/cloudflare-ips.txt`, com a data da conferência (23/12/2026: iguais
  às do PRD). Confira em <https://www.cloudflare.com/ips/> a cada deploy importante e atualize o
  arquivo **e** as duas linhas do `stack.yml`.

## Ordem de subida

Não há `depends_on` no Swarm. A ordem vem de três mecanismos:

1. **`wait-for-deps` no entrypoint:** `api` e `worker` esperam PostgreSQL e Redis aceitarem
   conexões (120 s) e, se o prazo acabar, saem com 1.
2. **Política de reinício:** a saída com 1 é tentada de novo a cada 10 s, sem _crash-loop_ rápido.
3. **`start_period` dos healthchecks:** os 120 s da `api` cobrem a espera e as migrations.

## Teste local no Swarm

Feito em 23/12/2026 num Swarm de um nó (`docker swarm init`) com stack de teste `s23test`, derivado
do `docker/stack.yml` apenas com: um `env_file` de teste, as portas 8088 e 8443 no lugar de 80 e 443
e sem o resolver ACME (certificado padrão do Traefik), domínio `localhost`.

Resultado:

- Os seis serviços chegaram a `healthy`.
- Na primeira subida o `db` falhou uma vez: no `initdb` o servidor temporário não concluiu o
  _checkpoint_ de desligamento em 60 s (disco da VM do Docker Desktop disputado pelos seis contêineres
  iniciando juntos) e o `pg_ctl` desistiu. O Swarm reiniciou o `db`, o PostgreSQL recuperou o
  diretório sem perdas e `api` e `worker` esperaram o banco sem nenhuma reinicialização.
- `GET /health/` e `GET /healthz` responderam 200 pelo Traefik; `/`, `/login`, `/signup` e
  `/api/v1/plans` também; `www.localhost` redirecionou (301) e outro host devolveu 404.
- `db` e `redis` sem acesso à internet; `api`, `web` e `worker` com acesso pelas redes previstas.
- `docker stop` em `worker` e `api`: código 0, com `encerrando o worker`/`encerrando a API` nos
  logs, em 1 a 10 s (o tempo da API varia com conexões _keep-alive_ abertas).
