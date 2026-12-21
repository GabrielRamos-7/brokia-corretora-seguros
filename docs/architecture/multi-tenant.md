# Multi-tenant

O Brokia usa banco e schema compartilhados. Cada corretora é um tenant, e todo model de negócio
tem a coluna `brokerage_id`. A corretora é a própria `organization` do Better Auth (model
`Brokerage`).

## Regras invioláveis

- Toda leitura e escrita de dados de negócio é filtrada por `brokerageId`.
- Sem tenant definido, a operação **falha** (fail closed).
- O `brokerageId` vem **sempre** da sessão autenticada (`request.ctx`). Valores enviados em body,
  query ou header são ignorados; os schemas de entrada usam `.strict()` e rejeitam o campo.
- Registro de outro tenant ou fora do escopo de carteira responde `404`, nunca `403`, para não
  revelar que ele existe.

## Camadas de proteção

| #   | Camada                 | Implementação                                                                | Falha                                                   |
| --- | ---------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------- |
| 1   | Hook de contexto       | `core/hooks/auth-context.ts` monta `request.ctx` a partir da sessão          | `401`, `403 TENANT_REQUIRED`, `403 BROKERAGE_SUSPENDED` |
| 2   | Prisma com tenant      | `getTenantPrisma(ctx)` injeta `brokerageId` em leituras, escritas e criações | `TenantRequiredError` sem `brokerageId`                 |
| 3   | Prisma base            | `basePrisma`, só em usos de plataforma marcados com `// PLATFORM-SCOPE:`     | Revisão de código                                       |
| 4   | Autorização no serviço | `assertCan` + escopo de carteira + regra do registro                         | `403 FORBIDDEN` ou `404`                                |

O hook de contexto (camada 1) e a autorização (camada 4) chegam com o Better Auth, nas próximas
sprints. A extensão de tenant (camada 2) já está em `api/src/shared/db/tenant-prisma.ts`.

## Extensão de tenant (`getTenantPrisma`)

```ts
const db = getTenantPrisma(ctx); // lança TenantRequiredError se ctx.brokerageId estiver vazio
const insurers = await db.insurer.findMany(); // WHERE brokerage_id = ctx.brokerageId
await db.$transaction(async (tx) => {
  /* o tx herda a extensão */
});
```

| Operação                                                                 | O que a extensão faz                                        |
| ------------------------------------------------------------------------ | ----------------------------------------------------------- |
| `find*`, `count`, `aggregate`, `groupBy`, `update*`, `delete*`, `upsert` | acrescenta `brokerageId` ao `where`                         |
| `create`, `upsert` (parte `create`)                                      | preenche `brokerageId`; valor divergente lança erro         |
| `createMany`, `createManyAndReturn`                                      | preenche `brokerageId` em cada linha; divergente lança erro |
| `update`, `updateMany`, `upsert` com `brokerageId` no `data`             | lança "Alterar brokerageId é proibido."                     |
| Model que não é de tenant (`User`, `Brokerage`, `Member`...)             | lança erro: só o `basePrisma` acessa esses models           |

Cuidados:

- **Creates aninhados** (`data: { items: { create: [...] } }`) não passam pela extensão no model
  filho. O repositório DEVE preencher `brokerageId` explicitamente ou criar os filhos em chamadas
  separadas dentro da transação.
- **SQL bruto** é proibido no cliente com tenant, exceto em `dashboard.repository.ts` e
  `reports.repository.ts`, sempre com `brokerage_id = ${ctx.brokerageId}` explícito.
- O cliente estendido fica em cache LRU (200 corretoras) para não ser recriado a cada requisição.

## Exceções à coluna `brokerageId`

| Model                                        | Motivo                                                                                                                             |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `User`, `Session`, `Account`, `Verification` | Tabelas do Better Auth; um usuário pode pertencer a várias corretoras.                                                             |
| `Brokerage`                                  | É o próprio tenant.                                                                                                                |
| `Member`, `Invitation`                       | Têm `brokerageId`, mas são acessados só pelo Better Auth, pelos serviços de membros e pelo hook de contexto, com filtro explícito. |
| `AuditLog`                                   | `brokerageId` opcional: `null` só em ações de plataforma.                                                                          |

## Escopo de carteira

Dentro da corretora, `agent` e `producer` veem só a própria carteira:

| Papel                                          | Escopo                                    |
| ---------------------------------------------- | ----------------------------------------- |
| `owner`, `admin`, `manager`, `staff`, `system` | tudo da corretora                         |
| `agent` com vínculo                            | registros do agente e dos produtores dele |
| `producer` com vínculo                         | registros do próprio produtor             |
| `agent`/`producer` sem vínculo                 | nada                                      |

## Jobs

Todo job do BullMQ carrega `brokerageId` e `userId` (ou `actor: 'system'`) no payload. O worker
reconstrói o contexto com as mesmas verificações do hook antes de chamar qualquer serviço; se o
usuário perdeu o acesso, o job falha sem nova tentativa.

## Números sequenciais

`nextSequenceNumber(tx, brokerageId, 'PRP' | 'SIN')` gera `PRP-2026-000001` (propostas) e
`SIN-2026-000001` (sinistros), por corretora e por ano, dentro da transação que cria o registro.
A linha da sequência é garantida com `INSERT ... ON CONFLICT DO NOTHING` e incrementada com um
`UPDATE` atômico, então chamadas simultâneas nunca repetem números.
