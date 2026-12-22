# Comissões e repasses

Quanto a corretora recebe da seguradora e quanto repassa a agentes e produtores (PRD, seções 8.12
e 9.13). A comissão nasce no pagamento da parcela (regime de caixa), com os percentuais congelados
na apólice, e toda correção é feita por estorno: comissões e repasses nunca são excluídos nem têm
valores editados.

| Peça                    | Onde                                                                    |
| ----------------------- | ----------------------------------------------------------------------- |
| Cálculo (funções puras) | `api/src/modules/commissions/commission-calc.ts`                        |
| Comissões               | `api/src/modules/commissions/commissions.service.ts`                    |
| Repasses                | `api/src/modules/commissions/commission-splits.service.ts`              |
| Rotas                   | `api/src/modules/commissions/commissions.routes.ts`                     |
| Contratos               | `packages/shared/src/contracts/commissions.ts` e `commission-splits.ts` |

## Permissões

| Ação                                  | Quem                                                         |
| ------------------------------------- | ------------------------------------------------------------ |
| Listar, ver e resumir comissões       | Owner, admin, manager                                        |
| Liquidar comissão                     | Owner, admin, manager                                        |
| Listar e ver repasses                 | Owner, admin, manager (todos); agent e producer (só os seus) |
| Pagar repasse (individual ou em lote) | Owner, admin, manager                                        |

Agente e produtor veem só os repasses em que são o beneficiário (`partnerId` do cadastro vinculado
ao usuário). Um repasse de outro beneficiário → `404`. Staff não vê comissões nem repasses.

## Regras

| #   | Regra                    | Implementação                                                                                                                                                                                                                                          |
| --- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Momento da geração       | `installments.service.pay` chama `commissions.generateForInstallment` na mesma transação que marca a parcela `PAID`. A emissão da apólice não gera comissão.                                                                                           |
| C2  | Base e valor             | `baseAmount = installment.netAmount`; `amount = round2(base × commissionRatePercent / 100)`, meio para cima. Competência = data do pagamento.                                                                                                          |
| C3  | Congelamento             | Taxa e repasses vêm da apólice (copiados da proposta na geração). Cada comissão grava `ratePercent` e cada repasse `sharePercent`.                                                                                                                     |
| C4  | Limite de 100%           | Validado nos cadastros de parceiros, na proposta, na geração da apólice, na geração da comissão e por `CHECK` no banco. Produtor arredondado primeiro; o agente é reduzido se a soma passar da comissão, então a corretora nunca retém valor negativo. |
| C5  | Repasses                 | Um por beneficiário da apólice (agente e produtor) com percentual `> 0`. O tipo do beneficiário é `partner.kind`; seguradora, agente e produtor vêm da apólice.                                                                                        |
| C6  | Estorno por cancelamento | `refundNetPremium > 0` gera `REVERSAL` com base `−refundNetPremium`, competência = data do cancelamento, `sourceKey = cancellation:<policyId>`, e repasses negativos com os mesmos percentuais.                                                        |
| C7  | Estorno por endosso      | Endosso emitido com `premiumDelta < 0` gera `REVERSAL` com base `premiumDelta`, competência = `issueDate`, `sourceKey = endorsement:<id>`. Endosso com `premiumDelta > 0` cria parcelas, que geram comissão `REGULAR` quando pagas.                    |
| C8  | Desfazer pagamento       | Comissão `PENDING` → `CANCELLED` (`cancelReason`) e repasses `PENDING → REVERSED`. Comissão `SETTLED` → `409`.                                                                                                                                         |
| C9  | Liquidação               | `POST /commissions/:id/settle`: `PENDING → SETTLED`; `settledAt` entre a competência e hoje (`422`).                                                                                                                                                   |
| C10 | Pagamento de repasse     | `POST /commission-splits/:id/pay`: só `PENDING` (`409`); `REGULAR` exige a comissão `SETTLED` (`422`). Pagar um `REVERSAL` significa "descontado do beneficiário".                                                                                     |
| C11 | Pagamento em lote        | `POST /commission-splits/pay-batch`: 1 a 200 ids sem repetição (`400`), todos existentes (`404`), do mesmo beneficiário (`422`), `PENDING` (`409`), `REGULAR` com comissão liquidada (`422`) e saldo `Σ amount ≥ 0` (`422`). Tudo em uma transação.    |
| C12 | Idempotência             | `UNIQUE(brokerageId, sourceKey)` e `UNIQUE(commissionId, partnerId)`. A geração procura a chave antes de criar; o pagamento condicional da parcela impede o pagamento duplo (o segundo recebe `409`).                                                  |
| C13 | Sem geração em lote      | Não existe rota nem job de geração. O seed completa as parcelas pagas de bancos antigos chamando a mesma função de geração.                                                                                                                            |
| C14 | Imutabilidade            | Não há rota de criação, edição ou exclusão.                                                                                                                                                                                                            |
| C15 | Comissão prevista        | Não persistida: `Σ round2(netAmount × taxa / 100)` das parcelas `PENDING/OVERDUE`, calculada no resumo.                                                                                                                                                |

### `sourceKey` depois de desfazer o pagamento

A parcela tem uma só chave (`installment:<id>`). Ao cancelar a comissão (C8), o `sourceKey` dela
ganha o sufixo `:cancelled:<commissionId>`. Assim a chave fica livre: se a parcela for paga de novo,
nasce uma nova comissão `REGULAR`, e a idempotência continua valendo para a comissão ativa.

## Máquinas de estado

```mermaid
stateDiagram-v2
    state "Comissão (Commission)" as C {
        [*] --> PENDING: parcela paga (REGULAR) / cancelamento ou endosso de restituição (REVERSAL)
        PENDING --> SETTLED: liquidar (recebida ou debitada pela seguradora)
        PENDING --> CANCELLED: pagamento da parcela desfeito (só REGULAR)
        SETTLED --> [*]
        CANCELLED --> [*]
    }
```

```mermaid
stateDiagram-v2
    state "Repasse (CommissionSplit)" as S {
        [*] --> PENDING: criado com a comissão
        PENDING --> PAID: pagar ao beneficiário (REGULAR exige comissão SETTLED) / descontar (REVERSAL)
        PENDING --> REVERSED: comissão cancelada (estornado)
        PAID --> [*]
        REVERSED --> [*]
    }
```

## Exemplo numérico (PRD, seção 8.12.3)

Apólice com prêmio líquido de R$ 1.200,00 em 4 parcelas (`netAmount` R$ 300,00 cada), comissão de
20%, agente 30% e produtor 40%:

| Evento                                    | Comissão (corretora)      | Repasse produtor (40%)    | Repasse agente (30%)     | Retido pela corretora |
| ----------------------------------------- | ------------------------- | ------------------------- | ------------------------ | --------------------- |
| Parcela 1 paga                            | +60,00 `PENDING`          | +24,00 `PENDING`          | +18,00 `PENDING`         | 18,00                 |
| Comissão liquidada                        | 60,00 `SETTLED`           | pode ser pago             | pode ser pago            | —                     |
| Cancelamento com restituição de R$ 150,00 | −30,00 `REVERSAL PENDING` | −12,00 `REVERSAL PENDING` | −9,00 `REVERSAL PENDING` | −9,00                 |

Depois do cancelamento, o lote do agente com o repasse de +18,00 e o estorno de −9,00 tem saldo de
9,00 e pode ser pago; um lote só com o estorno de −12,00 do produtor é recusado
(`422` "The batch balance is negative.").

## Rotas

| Método | Caminho                               | Resposta                                             |
| ------ | ------------------------------------- | ---------------------------------------------------- |
| GET    | `/api/v1/commissions`                 | `Paginated<CommissionResponse>`                      |
| GET    | `/api/v1/commissions/summary`         | `{ received, receivable, reversals, net, expected }` |
| GET    | `/api/v1/commissions/:id`             | `CommissionResponse` (com repasses)                  |
| POST   | `/api/v1/commissions/:id/settle`      | `CommissionResponse`                                 |
| GET    | `/api/v1/commission-splits`           | `Paginated<SplitResponse>` + `totals`                |
| GET    | `/api/v1/commission-splits/:id`       | `SplitResponse`                                      |
| POST   | `/api/v1/commission-splits/:id/pay`   | `SplitResponse`                                      |
| POST   | `/api/v1/commission-splits/pay-batch` | `{ paid: SplitResponse[], total }`                   |

### Comissão

`CommissionResponse` traz a origem (`source`: `INSTALLMENT`, `ENDORSEMENT` ou `CANCELLATION`), a
apólice com cliente, seguradora, ramo, agente e produtor, a parcela ou o endosso de origem, os
repasses, `splitsAmount` (soma dos repasses não estornados) e `retainedAmount`
(`amount − splitsAmount`).

Filtros de `GET /commissions`: `status`, `kind`, `insurerId`, `policyId`, `producerId`, `agentId`,
`competenceFrom`, `competenceTo`. Ordenação: `competenceDate` (padrão, decrescente), `createdAt`,
`amount`.

### Resumo

Por período de competência (`competenceFrom`, `competenceTo`), sem as comissões canceladas:

| Campo        | Conteúdo                                                  |
| ------------ | --------------------------------------------------------- |
| `received`   | `REGULAR` `SETTLED` (recebido da seguradora)              |
| `receivable` | `REGULAR` `PENDING` (a receber)                           |
| `reversals`  | `REVERSAL` pendentes e liquidados (negativo)              |
| `net`        | `received + receivable + reversals`                       |
| `expected`   | C15: parcelas `PENDING/OVERDUE` com vencimento no período |

### Repasses

Filtros: `status`, `kind`, `partnerId`, `partnerKind`, `policyId`, `from`, `to` (competência da
comissão de origem). Ordenação: `competenceDate` (padrão, decrescente), `createdAt`, `amount`.

`totals` cobre o filtro inteiro (não só a página):

| Campo               | Conteúdo                                                 |
| ------------------- | -------------------------------------------------------- |
| `paid`              | Repasses pagos (estornos descontados entram negativos)   |
| `payable`           | `REGULAR` pendentes com a comissão liquidada (liberados) |
| `awaitingInsurer`   | `REGULAR` pendentes com a comissão ainda pendente        |
| `reversalsToDeduct` | `REVERSAL` pendentes (negativo)                          |
| `balance`           | `payable + reversalsToDeduct`: o que pode ser pago agora |

Para agente e produtor, a listagem já vem restrita aos próprios repasses: é o extrato do
beneficiário.

## Auditoria

| Ação                   | Quando                                                      |
| ---------------------- | ----------------------------------------------------------- |
| `commission.create`    | Geração `REGULAR` ou `REVERSAL`, com os repasses calculados |
| `commission.cancel`    | Pagamento desfeito (C8)                                     |
| `commission.settle`    | Liquidação                                                  |
| `commission_split.pay` | Pagamento individual e cada repasse de um lote              |

As auditorias de `installment.pay`, `installment.revert_payment`, `policy.cancel` e
`endorsement.issue` registram o id da comissão gerada ou cancelada.
