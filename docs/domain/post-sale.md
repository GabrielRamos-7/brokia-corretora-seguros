# Pós-venda: endossos, sinistros e renovações

O que acontece com a apólice depois de emitida (PRD, seções 8.9, 8.10, 8.11, 9.10, 9.11, 9.12 e
10.3): alterações pedidas à seguradora (endossos), sinistros de um item coberto e a renovação perto
do vencimento, além dos jobs diários de vigência.

| Módulo        | Pasta                           | Contratos (`packages/shared/src/contracts/`) |
| ------------- | ------------------------------- | -------------------------------------------- |
| Endossos      | `api/src/modules/endorsements`  | `endorsements.ts`                            |
| Sinistros     | `api/src/modules/claims`        | `claims.ts`                                  |
| Renovações    | `api/src/modules/renewals`      | `renewals.ts`                                |
| Destinatários | `api/src/modules/notifications` | — (`recipients.ts`)                          |
| Jobs          | `api/src/jobs/processors`       | — (`maintenance.ts`)                         |

## Permissões

| Ação                                             | Quem                                 |
| ------------------------------------------------ | ------------------------------------ |
| Ler endossos, sinistros e renovações             | Todos (agente e produtor com escopo) |
| Criar, editar, mudar status e emitir endosso     | Owner, admin, manager, staff         |
| Abrir sinistro e adicionar nota                  | Todos (com escopo)                   |
| Editar sinistro e mudar status                   | Owner, admin, manager, staff         |
| Criar renovação manual, atribuir, marcar perdida | Owner, admin, manager, staff         |
| Iniciar a proposta de renovação                  | Todos (com escopo)                   |

O escopo de carteira dos três módulos é o da apólice (do endosso, do sinistro ou a anterior da
renovação): agente vê as apólices em que é o agente ou cujo produtor é dele; produtor vê as suas.
Fora do escopo → `404`.

## Endossos

| Regra           | Implementação                                                                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apólice         | Só `ACTIVE` → senão `409`                                                                                                                             |
| Número interno  | `max(number) + 1` por apólice; criação simultânea na mesma apólice → `409` (UNIQUE `policyId + number`)                                               |
| `effectiveDate` | Dentro da vigência → senão `422`                                                                                                                      |
| `premiumDelta`  | Prêmio líquido com sinal. `> 0` exige `installmentsCount` (1–12) e `firstDueDate`; `≤ 0` ignora os dois (gravados como `null`)                        |
| Restituição     | `                                                                                                                                                     | premiumDelta | ≤`prêmio líquido pago da apólice menos as restituições já emitidas por outros endossos → senão`422` |
| IOF e total     | `iofDelta = round2(premiumDelta × alíquota do ramo / 100)`, `totalDelta = premiumDelta + iofDelta`; sempre calculados pela API (body com IOF → `400`) |
| Edição          | Só em `DRAFT`. Apólice e tipo não mudam; `changes` no `PATCH` é validado com o schema do tipo (`400`)                                                 |
| Revalidação     | Tudo é validado de novo ao criar, editar, solicitar (`REQUESTED`) e emitir                                                                            |
| Exclusão        | Não existe: `REJECTED` ou `CANCELLED`                                                                                                                 |

### `changes` por tipo

| Tipo                 | `changes`                                               | Regras                                                                                          |
| -------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `CADASTRAL`          | `{ fields: [{ field, from, to }] }`                     | Registro informativo; `premiumDelta` DEVE ser 0                                                 |
| `ITEM_INCLUSION`     | `{ coveredItemId, coverages: [...] }`                   | Item ativo do cliente da apólice e não ativo nela; coberturas ativas do ramo, com a básica      |
| `ITEM_EXCLUSION`     | `{ policyItemId }`                                      | Item ativo da apólice; a apólice mantém pelo menos 1 item ativo                                 |
| `COVERAGE_CHANGE`    | `{ policyItemId, upsert: [...], remove: [coverageId] }` | Item ativo; `remove` só do que o item tem; o resultado mantém pelo menos 1 cobertura e a básica |
| `PREMIUM_ADJUSTMENT` | `{}`                                                    | `premiumDelta ≠ 0`                                                                              |

### Emissão

`POST /endorsements/:id/issue { insurerEndorsementNumber, issueDate }`, em uma transação:

1. Endosso `DRAFT` ou `REQUESTED`; `issueDate ≤ hoje` (`422`).
2. Trava a apólice (`updateMany` condicional em `ACTIVE`): emissões e cancelamento da mesma apólice
   ficam em série; apólice não ativa → `409`.
3. `insurerEndorsementNumber` único por apólice (`409`).
4. Revalida tudo e aplica o efeito:
   - inclusão: cria o `PolicyItem` (`includedAt = effectiveDate`, `includedByEndorsementId`) ou, se o
     item já foi excluído antes, reativa a mesma linha (UNIQUE `policyId + coveredItemId`);
   - exclusão: `EXCLUDED`, `excludedAt = effectiveDate`, `excludedByEndorsementId`;
   - troca de coberturas: reescreve `PolicyItem.coverages` (snapshot do catálogo, D-87).
5. `premiumDelta > 0`: parcelas com `planInstallments` (o resto dos centavos na 1ª), `sequence`
   continuando a numeração da apólice, `label` "Endosso N — i/n" e `endorsementId`.
6. `premiumDelta < 0`: a comissão de estorno (`sourceKey = endorsement:<id>`) entra na Sprint 13.

O prêmio vigente da apólice (`currentNetPremium`) é `netPremium + Σ premiumDelta` dos endossos
`ISSUED`.

```mermaid
stateDiagram-v2
    [*] --> DRAFT: criar
    DRAFT --> REQUESTED: solicitar à seguradora
    DRAFT --> ISSUED: emitir (já emitido pela seguradora)
    REQUESTED --> ISSUED: emitir (aplica efeitos)
    DRAFT --> REJECTED: recusado (motivo)
    REQUESTED --> REJECTED: recusado (motivo)
    DRAFT --> CANCELLED: cancelar (motivo)
    REQUESTED --> CANCELLED: cancelar (motivo) / apólice cancelada
    ISSUED --> [*]
    REJECTED --> [*]
    CANCELLED --> [*]
```

`ENDORSEMENT_TRANSITIONS` (em `@brokia/shared`) lista as transições, para o frontend mostrar só os
botões possíveis.

## Sinistros

Um sinistro SEMPRE se refere a um item coberto de uma apólice. Validações da abertura, na ordem:

| #   | Validação                                                                       | Erro                                                      |
| --- | ------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 1   | Apólice na corretora e no escopo                                                | `404` `Policy not found.`                                 |
| 2   | Item da apólice                                                                 | `422` `The informed item does not belong to this policy.` |
| 3   | `startDate ≤ occurrenceDate ≤ endDate`                                          | `422` `The occurrence date is outside the policy term.`   |
| 4   | `includedAt ≤ occurrenceDate` e, se excluído, `occurrenceDate < excludedAt`     | `422` `The item was not covered on the occurrence date.`  |
| 5   | Apólice cancelada: `occurrenceDate < cancellationDate`                          | `422` `The occurrence is after the policy cancellation.`  |
| 6   | `occurrenceDate ≤ hoje` e `occurrenceDate ≤ reportedDate ≤ hoje` (padrão: hoje) | `422` `Invalid occurrence/report dates.`                  |
| 7   | Apólices `EXPIRED` e `RENEWED` aceitam sinistro com ocorrência na vigência      | —                                                         |

| Regra            | Implementação                                                                                                                                                                                                                                                                                                                            |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Edição das datas | `PATCH /claims/:id` aceita `occurrenceDate` e `reportedDate` em sinistro não encerrado. O par final (o enviado + o que já estava) passa pelas validações 3 a 6 da abertura (`assertClaimDates`), e a ocorrência não pode ficar depois de um pagamento já registrado (`422`). A mudança vai na auditoria (`claim.update`, antes e depois) |
| Número           | `SIN-AAAA-NNNNNN` por corretora e ano (`nextSequenceNumber` na transação)                                                                                                                                                                                                                                                                |
| `clientId`       | Copiado da apólice                                                                                                                                                                                                                                                                                                                       |
| Histórico        | Abertura, cada transição e cada nota gravam `ClaimHistory` (imutável); a resposta traz o histórico do mais recente ao mais antigo, com o autor                                                                                                                                                                                           |
| Valores          | `APPROVED`: `approvedAmount > 0`, `deductibleAmount` opcional. `PAID`: `paidAmount ≤ approvedAmount` e `paidDate` entre a ocorrência e hoje (`422`). `DENIED`: `deniedReason`. `WITHDRAWN`: nota obrigatória (`400`)                                                                                                                     |
| Fim              | `CLOSED` e `WITHDRAWN` gravam `closedAt`; não aceitam edição (`409`) nem transição. Notas continuam permitidas                                                                                                                                                                                                                           |
| Exclusão         | Não existe                                                                                                                                                                                                                                                                                                                               |

```mermaid
stateDiagram-v2
    [*] --> REPORTED: abrir
    REPORTED --> UNDER_ANALYSIS: em regulação
    UNDER_ANALYSIS --> PENDING_DOCUMENTS: documentos pendentes
    PENDING_DOCUMENTS --> UNDER_ANALYSIS: documentos entregues
    UNDER_ANALYSIS --> APPROVED: aprovado (approvedAmount)
    UNDER_ANALYSIS --> DENIED: negado (motivo)
    APPROVED --> PAID: indenizado (paidAmount, paidDate)
    PAID --> CLOSED: encerrar
    DENIED --> CLOSED: encerrar
    REPORTED --> WITHDRAWN: desistência (nota)
    UNDER_ANALYSIS --> WITHDRAWN: desistência (nota)
    PENDING_DOCUMENTS --> WITHDRAWN: desistência (nota)
    CLOSED --> [*]
    WITHDRAWN --> [*]
```

`CLAIM_TRANSITIONS` e `CLAIM_FINAL_STATUSES` estão em `@brokia/shared`. Os anexos de sinistro usam o
módulo `attachments` (dono `CLAIM`, mesmo escopo da apólice).

## Renovações

| Regra              | Implementação                                                                                                                                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Criação manual     | `POST /policies/:id/renewal`: apólice `ACTIVE` ou `EXPIRED` sem renovação → `201`; já existe ou outro status → `409`                                                                                                          |
| Criação automática | Job `renewals.scan` (abaixo). `previousPolicyId @unique` garante uma renovação por apólice                                                                                                                                    |
| Atribuição         | `PATCH /renewals/:id { assignedToUserId }`: membro da corretora; agente ou produtor só se enxergar a apólice (`422`). Novo responsável de renovação aberta recebe o e-mail `renewal-assigned` (não quando atribui a si mesmo) |
| Iniciar proposta   | `PENDING`, ou `IN_PROGRESS` cuja proposta terminou `REJECTED/CANCELLED/EXPIRED` (o vínculo é desfeito); proposta em andamento → `409`                                                                                         |
| Proposta criada    | `DRAFT` com `renewalId`; cliente, ramo, agente, produtor, itens **ativos** (de itens cobertos ativos) e coberturas da apólice anterior; prêmios e forma de pagamento como ponto de partida, IOF recalculado                   |
| Vigência nova      | Começa no fim da anterior com a mesma duração (meses inteiros quando a anterior era assim; senão, dias). O 1º vencimento desloca da mesma forma o 1º vencimento da apólice anterior                                           |
| Percentuais        | Dos cadastros atuais: comissão da seguradora (sem padrão, usa a da apólice anterior), repasse do agente e do produtor; soma > 100% → `422`                                                                                    |
| Conclusão          | A proposta gera a apólice (`POST /proposals/:id/policy`): renovação `RENEWED` e apólice anterior `RENEWED` (D-88)                                                                                                             |
| Volta a PENDING    | Proposta recusada, cancelada, expirada ou excluída desfaz o vínculo e devolve a renovação para `PENDING`                                                                                                                      |
| Perdida            | `PENDING/IN_PROGRESS → LOST` com motivo; a proposta de renovação aberta (`DRAFT/SENT/UNDER_ANALYSIS/APPROVED`) vira `CANCELLED` com o mesmo motivo e continua vinculada                                                       |
| Cancelada          | Automática quando a apólice anterior é cancelada                                                                                                                                                                              |

```mermaid
stateDiagram-v2
    [*] --> PENDING: job renewals.scan / criação manual
    PENDING --> IN_PROGRESS: iniciar proposta de renovação
    IN_PROGRESS --> PENDING: proposta recusada, cancelada, expirada ou excluída
    IN_PROGRESS --> RENEWED: proposta gera a nova apólice
    PENDING --> LOST: marcar perdida (motivo)
    IN_PROGRESS --> LOST: marcar perdida (motivo)
    PENDING --> CANCELLED: apólice anterior cancelada
    IN_PROGRESS --> CANCELLED: apólice anterior cancelada
    RENEWED --> [*]
    LOST --> [*]
    CANCELLED --> [*]
```

A resposta traz `daysUntilDue` (negativo depois do vencimento), a proposta de renovação e a apólice
nova (`renewal.proposal.policy`). A listagem ordena por `dueDate:asc` por padrão.

## Jobs periódicos

Fila `maintenance`, um job filho por corretora `ACTIVE`, contexto de sistema (PRD, seção 10.3).

| Job                         | O que faz                                                                                           | Idempotência                                    | Aviso                 |
| --------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------- | --------------------- |
| `policies.expire`           | `ACTIVE` com `endDate < hoje` → `EXPIRED` (auditoria `policy.expire`)                               | `updateManyAndReturn` condicional por status    | —                     |
| `proposals.expire`          | `SENT/UNDER_ANALYSIS/APPROVED` com `validUntil < hoje` → `EXPIRED`; renovação vinculada → `PENDING` | `updateMany` condicional por linha              | —                     |
| `installments.mark-overdue` | `PENDING` com `dueDate < hoje` → `OVERDUE`                                                          | `updateManyAndReturn` condicional + `dedupeKey` | `INSTALLMENT_OVERDUE` |
| `renewals.scan`             | Cria renovações das apólices `ACTIVE` que vencem até hoje + `RENEWAL_LEAD_DAYS` e avisa as abertas  | `createMany skipDuplicates` + `dedupeKey`       | `RENEWAL_DUE`         |

- **`INSTALLMENT_OVERDUE`**: owner, admin e manager e o usuário do produtor da apólice (se for
  membro). `dedupeKey = installment-overdue:<installmentId>`. Status, avisos e auditoria na mesma
  transação, então uma falha no meio não deixa parcela marcada sem aviso.
- **`RENEWAL_DUE`**: para cada renovação aberta na janela, o marco é 7 (até 7 dias), 30 (até 30) ou
  60 (o aviso de criação). Vai para o responsável (se ainda for membro) ou, sem ele, para owner,
  admin e manager, e para o usuário do produtor da apólice.
  `dedupeKey = renewal-due:<renewalId>:<60|30|7>`.
- As notificações são publicadas no Redis só depois do commit.

Rodar qualquer job duas vezes no mesmo dia não muda nada na segunda execução (conferido na
verificação da Sprint 11).
