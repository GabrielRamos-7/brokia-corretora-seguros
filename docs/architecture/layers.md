# Camadas da API

A API (`api/`) separa HTTP, domínio e dados. A regra de negócio vive **só** na camada de serviço,
que não conhece o Fastify. Rotas, frontend e componentes React nunca contêm regra de negócio.

```mermaid
flowchart TB
    subgraph HTTP [Camada HTTP — depende do Fastify]
        hooks[core/hooks<br/>requestId, host, auth, tenant]
        routes["modules/modulo/modulo.routes.ts<br/>validação Zod + chamada de 1 serviço"]
        eh[core/error-handler.ts]
    end
    subgraph Domain [Camada de domínio — SEM Fastify]
        service["modules/modulo/modulo.service.ts<br/>regras, autorização fina, transações"]
        shared[shared/<br/>errors, money, date, audit, email, storage, notifications]
    end
    subgraph Data [Camada de dados]
        repo["modules/modulo/modulo.repository.ts<br/>Prisma escopado por brokerageId"]
        prisma[shared/db<br/>basePrisma + getTenantPrisma]
    end
    hooks --> routes --> service --> repo --> prisma
    service --> shared
    worker[jobs/worker.ts] --> service
    aitools[modules/ai/tools] --> service
    seed[prisma/seed.ts] --> service
    routes -. erros de domínio .-> eh
```

## O que cada camada pode importar

| Camada     | Arquivo                          | Pode importar                                               | NUNCA importa                              |
| ---------- | -------------------------------- | ----------------------------------------------------------- | ------------------------------------------ |
| routes     | `<module>.routes.ts`             | Fastify, schemas, service do próprio módulo, `core/context` | repository, Prisma                         |
| schemas    | `<module>.schemas.ts` (opcional) | Zod, `@brokia/shared`                                       | Fastify, Prisma                            |
| service    | `<module>.service.ts`            | repository, outros services, `shared/*`, `@brokia/shared`   | Fastify, `request`, `reply`, Prisma direto |
| repository | `<module>.repository.ts`         | Tipos do Prisma, `shared/db`                                | Fastify, services                          |

1. **routes** — autentica (hook padrão), valida `params`, `query` e `body` com Zod, chama **uma**
   função de serviço, serializa com o schema de saída e define o status. Sem regra, query ou cálculo.
2. **schemas** — contratos públicos ficam em `packages/shared/src/contracts/<module>.ts`, e rotas e
   serviços importam direto de `@brokia/shared`. O `<module>.schemas.ts` só existe para schemas
   locais de rota (querystring com paginação, `params`) e nunca reexporta contratos. Schemas de
   entrada usam `.strict()` e NUNCA declaram `brokerageId`.
3. **service** — funções com `ctx: RequestContext` como primeiro parâmetro. Fazem `assertCan`,
   aplicam o escopo de carteira, lançam erros de domínio, usam transação ao alterar mais de uma
   tabela e gravam auditoria em toda mutação.
4. **repository** — recebem `db` (cliente com tenant ou `tx`) e o escopo, e montam o `where`.

## Fluxo de referência

`POST /api/v1/proposals/:id/policy` (gerar apólice a partir da proposta). Todo módulo segue este
desenho: a rota só traduz HTTP; o serviço decide; o repositório consulta.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário (web)
    participant H as Hooks globais
    participant R as policies.routes.ts
    participant S as policies.service.ts
    participant PR as proposals.repository.ts
    participant PoR as policies.repository.ts
    participant EH as error-handler.ts

    U->>H: POST /api/v1/proposals/{id}/policy
    H->>H: sessão → Member ativo → RequestContext
    H->>R: request + ctx
    R->>R: valida params e body (Zod)
    R->>S: createFromProposal(ctx, input)
    S->>S: assertCan(ctx, 'policy', 'create')
    S->>PR: findById(tx, proposalId, scope)
    alt proposta inexistente no tenant
        S-->>EH: NotFoundError
        EH-->>U: 404 NOT_FOUND
    else já convertida
        S->>PoR: findByProposalId(tx, proposalId)
        S-->>R: { policy, created: false }
        R-->>U: 200 OK (idempotente)
    else aprovada
        S->>PoR: createPolicy / itens / parcelas
        S->>PR: markConverted (updateMany WHERE status = APPROVED)
        S-->>R: { policy, created: true }
        R-->>U: 201 Created
    end
```

## Erros

Toda resposta de erro tem o formato `{ "error": { "code", "message", "details" } }`, com mensagem em
português. Os serviços lançam as classes de `shared/errors/domain-errors.ts`; o
`core/error-handler.ts` converte também:

| Origem                                | Resposta                                                                            |
| ------------------------------------- | ----------------------------------------------------------------------------------- |
| Validação Zod da rota                 | `400 VALIDATION_ERROR` com `details: [{ path, message }]` (inglês)                  |
| Header `Host` fora de `ALLOWED_HOSTS` | `400 INVALID_HOST`                                                                  |
| Prisma `P2002` (único violado)        | `409 CONFLICT`                                                                      |
| Prisma `P2025` (registro inexistente) | `404 NOT_FOUND`                                                                     |
| Rate limit                            | `429 RATE_LIMITED`                                                                  |
| Rota inexistente                      | `404 NOT_FOUND` ("Route not found.")                                                |
| Qualquer outro erro                   | `500 INTERNAL_ERROR`, sem stack nem detalhe interno; o erro completo vai para o log |

## Ordem de inicialização (`core/app.ts`)

1. Validação e serialização Zod (`fastify-type-provider-zod`) e mensagens do Zod em inglês (`z.locales.en()`); o web traduz (ver [Erros e idioma](/api/errors)).
2. Error handler e handler de rota inexistente.
3. Hooks `onRequest`: contexto de log (AsyncLocalStorage) → `X-Request-Id` → validação de `Host`.
4. Segurança: helmet (CSP `default-src 'none'`), CORS com curingas e rate limit (Redis, 300/min,
   por usuário ou IP, no `preHandler`).
5. OpenAPI + Scalar em `/api/docs` (desligável por `API_DOCS_ENABLED`).
6. Rotas: `GET /health/` (sem banco, sem autenticação, sem rate limit) e o prefixo `/api/v1`.

## Utilitários compartilhados

| Arquivo                         | Uso                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------- |
| `shared/money/money.ts`         | `money`, `percentOf`, `sumMoney`, `splitInstallments`, `toApi` (decimal.js, meio para cima) |
| `shared/date/date.ts`           | `parseDateOnly`, `formatDateOnly`, `todayInSaoPaulo`, `addDays`, `addMonths`                |
| `shared/http/pagination.ts`     | `paginationQuerySchema`, `toSkipTake`, `buildPage`, `sortQuerySchema`                       |
| `shared/http/params.ts`         | `idParamsSchema`, `ownerParamsSchema`                                                       |
| `shared/sequences/sequences.ts` | `nextSequenceNumber(tx, brokerageId, 'PRP' \| 'SIN')`                                       |

## Configuração

`core/config/env.ts` é o **único** leitor de `process.env` na API. Ele valida tudo com Zod ao
subir, aceita `NOME_FILE` (Docker Secrets) para os segredos, monta `DATABASE_URL` a partir de
`POSTGRES_*` quando ela não existe e aplica as regras de produção (https, `TRUST_PROXY`, Resend e
chave do Gemini obrigatórios). Com configuração inválida, o processo sai com código 1 e lista os
problemas em português.
