# Modelo de dados

O schema fica em `api/prisma/schema.prisma` (cópia no PRD, seção 7.3). As restrições que o Prisma
não expressa ficam em `api/prisma/migrations/*_constraints/migration.sql`. Esta página resume as
escolhas que não são óbvias lendo o schema.

## Convenções

| Tema       | Regra                                                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tenant     | Todo model de negócio tem `brokerageId` e está em `TENANT_MODELS` (`api/src/shared/db/tenant-prisma.ts`).                                                     |
| Índices    | Não há `@@index([brokerageId])` isolado: toda chave única e todo índice composto começam por `brokerageId`. Índice novo entra junto com a consulta que o usa. |
| Dinheiro   | `Decimal(14, 2)`; percentuais `Decimal(5, 2)`. Única exceção: valores das coberturas contratadas (ver abaixo).                                                |
| Timestamps | `createdAt` e `updatedAt` em tudo, menos nos registros imutáveis (`AuditLog`, `ClaimHistory`, `ChatMessage`), que só têm `createdAt`.                         |

## Agentes e produtores: `Partner`

Uma tabela só, com `kind` `AGENT` ou `PRODUCER`.

- `parentId` liga o produtor ao agente acima dele. Sem `parentId`, o produtor trabalha direto para
  a corretora.
- O banco garante, por CHECK, que só `PRODUCER` tem pai (`partners_parent`) e que `PRODUCER` é
  pessoa física (`partners_producer_individual`). O serviço confere que o pai é um `AGENT` ativo
  da mesma corretora.
- `Client.producerId`, e `agentId`/`producerId` de `Proposal`, `Policy` e `Deal`, são relações com
  `Partner`.
- Um usuário tem no máximo um parceiro por corretora (`@@unique([brokerageId, userId])`).
  `findPortfolioLinks` (`api/src/shared/auth/portfolio-links.ts`) lê esse parceiro e preenche
  `agentId` ou `producerId` no `RequestContext` conforme o `kind`.
- A API de membros e convites recebe e devolve `partnerId`. `GET /me` continua com `agentId` e
  `producerId`.

## Coberturas contratadas em JSON

`ProposalItem.coverages` e `PolicyItem.coverages` guardam a lista de coberturas do item:

```json
[
  {
    "coverageId": "…",
    "code": "COLISAO",
    "name": "Colisão",
    "isBasic": true,
    "insuredAmount": "85000.00",
    "deductibleAmount": "3500.00",
    "premiumAmount": null
  }
]
```

- O formato é validado por `coverageSelectionListSchema` (`packages/shared/src/contracts/coverages.ts`).
- Valores em dinheiro são **strings decimais**, nunca `number`, e são calculados com decimal.js.
- `code` e `name` são um snapshot do catálogo (`Coverage`): a proposta e a apólice mostram o que
  foi contratado mesmo se o catálogo mudar.

## Ligações que existem uma vez só

| Fato                          | Onde fica                                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Renovação de uma apólice      | `Renewal.previousPolicyId` (único). A apólice nova é `renewal.proposal.policy`.                              |
| Status de uma negociação      | `kind` da etapa (`PipelineStage.kind`). `Deal` não tem coluna de status.                                     |
| Funil do CRM                  | Etapas da corretora (`PipelineStage`). Não há tabela `Pipeline`: um funil por corretora.                     |
| Seguradora/agente da comissão | Na apólice (`commission.policy`). `Commission` só congela base, taxa e valor.                                |
| Beneficiário de um repasse    | `CommissionSplit.partnerId`; o tipo é `partner.kind`. Único por comissão e parceiro.                         |
| Resumo com IA de um registro  | `AiSummary` (`entityType` + `entityId`, único por corretora). Sem FK: quem exclui o registro apaga o resumo. |

## Restrições em SQL

| Constraint                          | Garante                                                     |
| ----------------------------------- | ----------------------------------------------------------- |
| `attachments_single_owner`          | Anexo com exatamente um dono, coerente com `owner_type`.    |
| `proposals_dates`, `policies_dates` | Fim da vigência depois do início.                           |
| `*_percentages`                     | Taxa entre 0 e 100; repasses de agente + produtor até 100%. |
| `proposals_installments`            | De 1 a 12 parcelas.                                         |
| `commissions_sign`, `splits_sign`   | Valor positivo em `REGULAR` e negativo em `REVERSAL`.       |
| `partners_parent`                   | Só produtor tem agente acima.                               |
| `partners_producer_individual`      | Produtor é pessoa física.                                   |

As decisões estão no PRD, D-85 a D-93.
