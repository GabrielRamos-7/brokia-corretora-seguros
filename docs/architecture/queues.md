# Filas e jobs

Tudo o que é lento ou depende de serviço externo roda em segundo plano, no **worker**, com BullMQ
sobre Redis. A API responde `202 Accepted` e o usuário é notificado ao final. E-mails são sempre
assíncronos.

```mermaid
flowchart LR
    api[api<br/>serviços] -->|enqueue / enqueueEmail| redis[(Redis<br/>prefixo brokia)]
    redis --> worker[worker<br/>1 Worker por fila]
    worker -->|no boot: upsertJobScheduler| redis
    worker -->|email.send| resend[Resend]
    worker -->|maintenance.fanout| filhos[1 job filho por corretora ativa]
    filhos --> redis
    worker --> db[(PostgreSQL)]
```

## Processos

| Processo | Arquivo                  | Comando (dev)     | O que faz                                                                                                                                                                                                                                                   |
| -------- | ------------------------ | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| worker   | `api/src/jobs/worker.ts` | `pnpm dev:worker` | Um `Worker` por fila; logs por job; encerra em até 55 s aguardando jobs ativos. Ao iniciar, registra os jobs periódicos (`api/src/jobs/schedulers.ts`): upsert idempotente e remoção dos que saíram da lista. Se o registro falhar, o processo sai com erro |

Não há processo separado de scheduler: várias réplicas do worker podem registrar ao mesmo tempo sem duplicar nada.

## Filas

| Fila          | Concorrência | Jobs                                      |
| ------------- | ------------ | ----------------------------------------- |
| `email`       | 5            | `email.send`                              |
| `ai`          | 2            | `ai.summary`                              |
| `reports`     | 2            | `reports.export`                          |
| `maintenance` | 1            | `maintenance.fanout` e os jobs periódicos |

Retenção: completos por 24 h (máximo 1000), falhos por 7 dias. Prefixo das chaves no Redis:
`brokia`. O Redis DEVE usar `maxmemory-policy noeviction`.

## Jobs sob demanda

| Job              | Tentativas                      | Idempotência                                                       |
| ---------------- | ------------------------------- | ------------------------------------------------------------------ |
| `email.send`     | 5, exponencial a partir de 30 s | `jobId = email-<idempotencyKey>` + chave de idempotência do Resend |
| `ai.summary`     | 2, fixo de 60 s                 | Trava por status no registro + `jobId` único                       |
| `reports.export` | 2, fixo de 30 s                 | `jobId = report-<exportId>`                                        |

O BullMQ recusa `:` em ids customizados; `buildJobId` troca `:` por `_` (ex.: a chave
`verify-email:<userId>` vira o job `email-verify-email_<userId>`).

## Jobs periódicos

Todos usam a fila `maintenance`, com `tz: America/Sao_Paulo`. Os jobs com filho rodam um job "pai"
(`maintenance.fanout`) que lista as corretoras `ACTIVE` e enfileira um filho por corretora com
`{ brokerageId, userId: null, actor: 'system' }`.

| Scheduler              | Cron           | Job filho                   |
| ---------------------- | -------------- | --------------------------- |
| `policies-expire`      | `15 0 * * *`   | `policies.expire`           |
| `proposals-expire`     | `20 0 * * *`   | `proposals.expire`          |
| `installments-overdue` | `30 0 * * *`   | `installments.mark-overdue` |
| `renewals-scan`        | `0 6 * * *`    | `renewals.scan`             |
| `sessions-cleanup`     | `0 3 * * *`    | (sem filho)                 |
| `maintenance-cleanup`  | `30 3 * * *`   | (sem filho)                 |
| `ai-stale-unlock`      | `*/10 * * * *` | (sem filho)                 |

Executar qualquer job periódico duas vezes nunca duplica registros: as escritas usam `updateMany`
condicional, `unique` ou `dedupeKey`.

Os quatro jobs filhos (`processors/maintenance.ts`, desde a Sprint 11) chamam os serviços com
`systemContext(brokerageId)`: `policiesService.expireDue`, `proposalsService.expireDue`,
`installmentsService.markOverdueAndNotify` e `renewalsService.runScan`. As notificações são gravadas
na transação do job e publicadas depois do commit. As regras estão em
[Pós-venda](../domain/post-sale#jobs-periodicos). Desde a Sprint 17, `maintenance.cleanup`
(`processors/cleanup.ts`) apaga exportações vencidas, arquivos de anexos excluídos há 30+ dias,
temporários com mais de 24 h e notificações lidas há mais de 90 dias, e `reports.export`
(`processors/reports.ts`) gera as exportações de relatórios (ver
[Dashboard e relatórios](../domain/dashboard-reports)). Desde a Sprint 19, `ai.summary`
(`processors/ai.ts`) gera os resumos com IA e `ai.stale-unlock` marca como FAILED os resumos
parados há mais de 15 minutos sem job na fila (ver [IA: resumos e chat](./ai)). Desde a Sprint 21,
`sessions.cleanup` (`processors/cleanup.ts`) apaga sessões vencidas e verificações expiradas (ver
[Administração da plataforma](../operations/admin#filas-e-manutencao)).

## Contexto e falhas

- Todo payload tem `brokerageId` e `userId` (`null` só em jobs de sistema). O processor chama
  `buildJobContext` antes de qualquer serviço: jobs de usuário repetem as verificações do hook HTTP
  (usuário existe e não está bloqueado, é membro, corretora não suspensa).
- Erros de regra (registro excluído, permissão perdida, e-mail rejeitado com 4xx pelo Resend,
  template com dados inválidos) lançam `UnrecoverableError`: o job falha sem novas tentativas.
- Erros temporários (rede, 5xx, 429 do Resend) são relançados e o BullMQ tenta de novo com backoff.
- Cada execução gera logs JSON com `jobId`, fila, nome, tentativa e duração; falhas indicam se
  foram definitivas.

## E-mail

```ts
await enqueueEmail({
  brokerageId,
  userId,
  template: 'invitation',
  to: invitation.email,
  data: { inviterName, brokerageName, roleLabel, url, expiresAt },
  idempotencyKey: `invitation:${invitation.id}:${sendCount}`,
});
```

| Template           | Dados                                                                 |
| ------------------ | --------------------------------------------------------------------- |
| `verify-email`     | `name`, `url`                                                         |
| `reset-password`   | `name`, `url`                                                         |
| `invitation`       | `inviterName`, `brokerageName`, `roleLabel`, `url`, `expiresAt`       |
| `renewal-assigned` | `name`, `clientName`, `policyNumber`, `insurerName`, `dueDate`, `url` |

Os templates (`api/src/shared/email/templates/`) usam tabelas e estilos inline com os tokens do
design system, escapam todo dado de entrada e têm versão em texto. Os botões só aceitam links
`http(s)`.

| `EMAIL_TRANSPORT` | Comportamento                                                                               |
| ----------------- | ------------------------------------------------------------------------------------------- |
| `log`             | Desenvolvimento: o worker imprime assunto e texto no log. Proibido em produção.             |
| `resend`          | Envio pelo Resend com `EMAIL_FROM`; o domínio do remetente DEVE estar verificado no Resend. |

Teste manual: `pnpm --filter @brokia/api email:test -- voce@exemplo.com [template]`.

## Bull Board

`/api/admin/queues` (em desenvolvimento, `http://localhost:3333/api/admin/queues`) mostra filas,
jobs e falhas. Exige sessão de superadmin em todos os ambientes: sem sessão `401`, outros usuários
`403` (ver [Autenticação e permissões](./auth.md)).
