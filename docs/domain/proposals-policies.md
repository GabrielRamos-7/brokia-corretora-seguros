# Propostas, apólices, parcelas e anexos

O ciclo comercial do Brokia (PRD, seções 5.3, 8.7, 8.8, 8.14, 9.8, 9.9 e 9.15): a proposta nasce
em rascunho, é enviada à seguradora, aprovada e convertida em apólice; a apólice gera as parcelas;
qualquer um desses registros (e clientes e sinistros) pode ter anexos.

| Módulo              | Pasta                         | Contratos (`packages/shared/src/contracts/`) |
| ------------------- | ----------------------------- | -------------------------------------------- |
| Propostas           | `api/src/modules/proposals`   | `proposals.ts`                               |
| Apólices e parcelas | `api/src/modules/policies`    | `policies.ts`, `installments.ts`             |
| Anexos              | `api/src/modules/attachments` | `attachments.ts`                             |
| Armazenamento       | `api/src/shared/storage`      | —                                            |

## Permissões

| Ação                                            | Quem                                                              |
| ----------------------------------------------- | ----------------------------------------------------------------- |
| Ler propostas e apólices                        | Todos (agente e produtor com escopo de carteira)                  |
| Criar, editar rascunho, enviar e duplicar       | Todos (com escopo)                                                |
| Em análise, aprovar, recusar, cancelar proposta | Owner, admin, manager, staff                                      |
| Excluir rascunho                                | Owner, admin, manager, staff; agente e produtor só os que criaram |
| Gerar apólice, editar observações               | Owner, admin, manager, staff                                      |
| Cancelar apólice                                | Owner, admin, manager                                             |
| Pagar e desfazer pagamento de parcela           | Owner, admin, manager, staff                                      |
| Listar e baixar anexos                          | Quem pode ler o registro dono                                     |
| Enviar anexo                                    | Quem pode editar o dono (sinistro: abrir / adicionar nota)        |
| Excluir anexo                                   | Owner, admin, manager; os demais só os que enviaram               |

Escopo de carteira em propostas e apólices: agente vê os registros em que é o agente **ou** cujo
produtor é dele; produtor vê os seus (`producerId`). Fora do escopo → `404`. Propostas excluídas
(soft delete) também respondem `404`.

## Propostas

### Criação e cálculo

| Regra               | Implementação                                                                                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Número              | `PRP-AAAA-NNNNNN` por corretora e ano, com `nextSequenceNumber` na transação (D-56)                                                                                                                                                   |
| Cliente             | Ativo e no escopo (`404` fora do escopo, `422` inativo)                                                                                                                                                                               |
| Seguradora e ramo   | Ativos (`422`)                                                                                                                                                                                                                        |
| Produtor e agente   | Produtor: sempre o próprio. Agente: só produtores dele, e ele é o agente. Produtor com agente: o agente é o dele (outro valor → `422`). Demais papéis: opcionais e ativos. Sem `producerId`, vale o produtor responsável pelo cliente |
| Percentuais         | Comissão = enviada ou padrão da seguradora (sem nenhuma → `422`); repasses = enviados ou do cadastro do parceiro; sem parceiro o repasse é 0 (valor > 0 → `422`); soma dos repasses ≤ 100                                             |
| Vigência e validade | Fim depois do início, no máximo 5 anos; `validUntil` (se enviada) a partir de hoje                                                                                                                                                    |
| Valores             | IOF e total sempre calculados pela API em `proposals/pricing.ts` (decimal.js); campos de IOF e total no body → `400` (schema estrito)                                                                                                 |
| Itens               | Item coberto ativo do cliente da proposta, sem repetição (`409`); coberturas ativas do ramo incluindo a básica (`422`). As coberturas viram snapshot JSON com código, nome e valores em string decimal (D-87)                         |
| Origem              | `dealId`: negociação aberta, no escopo, sem proposta e do mesmo cliente. `renewalId` nunca vem do body (só pelo fluxo de renovação)                                                                                                   |

`POST /proposals/calculate` devolve IOF, total e o plano de parcelas sem gravar. As parcelas são
mensais a partir de `firstDueDate`, no mesmo dia do mês (31/01 → 28/02 → 31/03), e o resto dos
centavos vai para a 1ª parcela, tanto no valor total quanto no líquido.

### Máquina de estados

```mermaid
stateDiagram-v2
    [*] --> DRAFT: criar / duplicar
    DRAFT --> SENT: enviar (≥1 item válido)
    SENT --> UNDER_ANALYSIS: em análise
    SENT --> APPROVED: aceita
    UNDER_ANALYSIS --> APPROVED: aceita
    SENT --> REJECTED: recusada (motivo)
    UNDER_ANALYSIS --> REJECTED: recusada (motivo)
    DRAFT --> CANCELLED: cancelar (motivo)
    SENT --> CANCELLED: cancelar (motivo)
    UNDER_ANALYSIS --> CANCELLED: cancelar (motivo)
    APPROVED --> CANCELLED: cancelar (motivo)
    SENT --> EXPIRED: job diário (validade passada)
    UNDER_ANALYSIS --> EXPIRED: job diário
    APPROVED --> EXPIRED: job diário
    APPROVED --> CONVERTED: gerar apólice
    REJECTED --> [*]
    CANCELLED --> [*]
    EXPIRED --> [*]
    CONVERTED --> [*]
```

- Todas as transições usam `updateMany` condicionado ao status lido: duas requisições ao mesmo
  tempo não aplicam a mesma transição duas vezes (a segunda recebe `409`).
- Transição fora do diagrama → `409` `Invalid status transition: <de> → <para>.`.
- Envio revalida itens (ativos e do cliente), coberturas (ainda ativas no ramo, com a básica) e a
  validade.
- Recusa, cancelamento, expiração e exclusão desfazem o vínculo com a renovação e a devolvem para
  `PENDING`. A exclusão (soft delete) também libera a negociação de origem.
- `PROPOSAL_TRANSITIONS` (em `@brokia/shared`) lista as transições manuais, para o frontend
  mostrar só os botões possíveis; a decisão é sempre da API.
- A expiração está em `proposalsService.expireDue`, chamada pelo job diário `proposals.expire`
  (Sprint 11; ver [Pós-venda](./post-sale#jobs-periodicos)).

## Apólices

### Geração a partir da proposta

`POST /proposals/:id/policy { policyNumber, issueDate }` segue o fluxo de referência da seção 5.3:

```mermaid
sequenceDiagram
    autonumber
    participant R as policies.routes.ts
    participant S as policies.service.ts
    participant DB as PostgreSQL
    R->>S: createFromProposal(ctx, { proposalId, policyNumber, issueDate })
    S->>S: assertCan(ctx, 'policy', 'create')
    S->>DB: BEGIN
    S->>DB: proposta no tenant e no escopo (senão 404)
    alt CONVERTED
        S-->>R: { policy existente, created: false } → 200
    else não APPROVED
        S-->>R: 409 "Only approved proposals can generate a policy."
    else número já usado / emissão no futuro
        S-->>R: 409 / 422
    else APPROVED
        S->>DB: Policy (percentuais congelados) + PolicyItem (coberturas copiadas) + parcelas
        S->>DB: proposta APPROVED → CONVERTED (updateMany; 0 linhas → 409)
        S->>DB: renovação → RENEWED e apólice anterior → RENEWED; negociação → etapa WON
        S->>DB: auditoria policy.create_from_proposal
        S->>DB: COMMIT
        S-->>R: { policy, created: true } → 201
    end
    Note over S,DB: corrida: a 2ª transação falha no UNIQUE(proposal_id) (P2002) — o serviço relê a apólice e responde 200
```

- Status inicial `ACTIVE`, ou `EXPIRED` se a vigência já terminou. "A iniciar" (`startDate` futura)
  é só exibição.
- Parcelas: `amount = splitInstallments(totalPremium, n)`, `netAmount = splitInstallments(netPremium, n)`,
  `label` "i/n", vencimentos mensais a partir de `firstDueDate`.
- `currentNetPremium` = prêmio líquido + soma dos `premiumDelta` dos endossos emitidos.

### Máquina de estados

```mermaid
stateDiagram-v2
    [*] --> ACTIVE: gerada da proposta
    ACTIVE --> EXPIRED: job diário (vigência encerrada)
    ACTIVE --> CANCELLED: cancelar
    ACTIVE --> RENEWED: apólice de renovação emitida
    EXPIRED --> RENEWED: renovação emitida após o vencimento
    CANCELLED --> [*]
    RENEWED --> [*]
    EXPIRED --> [*]
```

### Cancelamento

`POST /policies/:id/cancel { cancellationDate, reason, refundNetPremium }`: só `ACTIVE` (`409`),
data dentro da vigência e restituição até o líquido das parcelas pagas (`422`). Na mesma
transação: parcelas `PENDING/OVERDUE → CANCELLED`, endossos `DRAFT/REQUESTED → CANCELLED`,
renovação aberta `→ CANCELLED` e a proposta de renovação em rascunho `→ CANCELLED`. A comissão de
estorno (`sourceKey = cancellation:<policyId>`) entra na Sprint 13. Apólice nunca é excluída.

## Parcelas

```mermaid
stateDiagram-v2
    [*] --> PENDING: gerada
    PENDING --> PAID: registrar pagamento
    PENDING --> OVERDUE: job diário (vencimento passado)
    OVERDUE --> PAID: registrar pagamento
    PAID --> PENDING: desfazer pagamento (vencimento hoje ou depois)
    PAID --> OVERDUE: desfazer pagamento (vencimento passado)
    PENDING --> CANCELLED: apólice cancelada
    OVERDUE --> CANCELLED: apólice cancelada
```

| Ação               | Regra                                                                                                                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pagar              | Parcela `PENDING/OVERDUE` de apólice não cancelada; `paidAt ≤ hoje`. A comissão `REGULAR` e os repasses nascem nesta transação a partir da Sprint 13                                          |
| Desfazer pagamento | Parcela `PAID` de apólice não cancelada. Comissão da parcela `SETTLED` → `409`; `PENDING` → `CANCELLED` e repasses `REVERSED`. A parcela volta a `PENDING` ou `OVERDUE` conforme o vencimento |
| Vencidas           | Job diário `installments.mark-overdue` (`installmentsService.markOverdueAndNotify`), com aviso ao produtor e aos gestores; ver [Pós-venda](./post-sale#jobs-periodicos)                       |

## Anexos

| Regra         | Implementação                                                                                                                                                                                                                                                                                                   |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Upload        | `POST /attachments` multipart (`ownerType`, `ownerId`, `file`), registrado só no plugin de anexos. O arquivo vai em streaming para `STORAGE_DIR/tmp/<uuid>` com SHA-256 e depois é validado; os campos podem vir antes ou depois do arquivo                                                                     |
| Tipos         | Allowlist por extensão em `ATTACHMENT_TYPES` (`@brokia/shared`): extensão, MIME declarado e assinatura (`%PDF`, `FF D8 FF`, `89 50 4E 47`, `RIFF....WEBP`, `50 4B 03 04`, `D0 CF 11 E0`) precisam bater; tipos texto exigem UTF-8 sem bytes nulos. Divergência → `415`. O MIME gravado é o canônico da extensão |
| Tamanho       | `ATTACHMENT_MAX_BYTES` (20 MB) e 1 arquivo por requisição → `413`                                                                                                                                                                                                                                               |
| Armazenamento | `rename` atômico para `STORAGE_DIR/attachments/<brokerageId>/<AAAA>/<MM>/<uuid>`, sem extensão. `storageKey` nunca sai na API nem na auditoria. Falha depois do `rename` apaga o arquivo                                                                                                                        |
| Download      | Só por `GET /attachments/:id/download`, depois de validar tenant, soft delete e leitura do dono. `Content-Disposition` com `filename*` (RFC 5987), `inline` só para PDF e imagens, `nosniff`, `Cache-Control: private, no-store`, `CSP: sandbox`. Auditado                                                      |
| Exclusão      | Soft delete (`deletedAt`, `deletedById`); o arquivo físico sai no job `maintenance.cleanup` (Sprint 17)                                                                                                                                                                                                         |
| Nome original | Sem caminho nem caracteres de controle, até 200 caracteres preservando a extensão                                                                                                                                                                                                                               |

## Seed

`src/scripts/seed-proposals.ts` cria, por corretora de demonstração, 180 propostas (15 rascunhos,
12 enviadas, 10 em análise, 8 aprovadas, 10 recusadas, 8 canceladas, 7 expiradas e 110
convertidas) e 110 apólices vigentes, vencidas, canceladas e a iniciar, com parcelas pagas,
pendentes e vencidas. Tudo pelos serviços, com o contexto de sistema. Num banco com o seed de uma
sprint anterior, `pnpm db:seed` aplica só esta etapa (detectada por propostas com
`createdById` nulo) e não duplica nada ao rodar de novo.
