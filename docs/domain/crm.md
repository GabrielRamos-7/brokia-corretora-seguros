# CRM

Funil de vendas da corretora (PRD, seções 8.13 e 9.14): etapas personalizáveis, negociações em um
quadro Kanban e atividades. Há **um funil por corretora** e não existe tabela de funil: as etapas
(`PipelineStage`) pertencem direto à corretora (D-86). A negociação não tem coluna de status: o
status é o tipo da etapa em que ela está (D-91).

| Peça                     | Onde                                         |
| ------------------------ | -------------------------------------------- |
| Posição (funções puras)  | `api/src/modules/crm/deal-position.ts`       |
| Regras                   | `api/src/modules/crm/crm.service.ts`         |
| Consultas e travas       | `api/src/modules/crm/crm.repository.ts`      |
| Rotas                    | `api/src/modules/crm/crm.routes.ts`          |
| Contratos                | `packages/shared/src/contracts/crm.ts`       |
| Etapas padrão (cadastro) | `api/src/modules/brokerages/default-data.ts` |
| Seed                     | `api/src/scripts/seed-crm.ts`                |

## Permissões

| Ação                                            | Quem                                                               |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| Ver o funil, o quadro, a grade e o detalhe      | Todos os papéis (agente e produtor só na carteira)                 |
| Criar, editar e reordenar etapas; excluir etapa | Owner, admin, manager                                              |
| Criar, editar e mover negociações               | Todos os papéis, dentro do escopo                                  |
| Excluir negociação                              | Owner, admin, manager                                              |
| Criar atividade                                 | Todos os papéis, na negociação que enxergam                        |
| Editar ou concluir atividade                    | O autor, ou papéis com escopo `all` (owner, admin, manager, staff) |

Escopo de carteira (seção 5.4.4), igual para quadro, grade, detalhe, mover e atividades:

| Papel    | Enxerga                                                                    |
| -------- | -------------------------------------------------------------------------- |
| agent    | `agentId` = o próprio cadastro **ou** produtor dele (`producer.parentId`)  |
| producer | `producerId` = o próprio cadastro **ou** `ownerUserId` = o próprio usuário |
| demais   | Todas as negociações da corretora                                          |

Negociação fora do escopo é tratada como inexistente (`404`), nunca `403`.

## Etapas

| Regra     | Detalhe                                                                                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Padrão    | Criadas no cadastro da corretora: Prospecção, Qualificação, Cotação, Proposta enviada, Negociação (`OPEN`), Fechado — ganho (`WON`) e Perdido (`LOST`).                                           |
| Nome      | 1 a 40 caracteres, único na corretora sem diferenciar maiúsculas (`409`).                                                                                                                         |
| Cor       | Allowlist de tokens do design system (`STAGE_COLORS`): `forest-300/400/500/600/700/900` e `emerald-400/500/600/700`. Outro valor → `400`.                                                         |
| Limite    | No máximo 12 etapas (`422`).                                                                                                                                                                      |
| Tipo      | Etapa nova é sempre `OPEN` e entra logo depois da última etapa aberta. O tipo nunca muda (`PATCH` só aceita `name` e `color`; outro campo → `400`). Sempre há exatamente uma `WON` e uma `LOST`.  |
| Reordenar | `PATCH /crm/stages/reorder { stageIds }`: TODAS as etapas na nova ordem (faltando ou sobrando → `422`; repetida → `400`). Grava `position` 0..n−1 em uma transação.                               |
| Excluir   | Só etapa `OPEN` e nunca a última aberta (`422`). Com negociações, `?targetStageId` é obrigatório (sem ele → `409` com `details.dealsCount`) e precisa ser outra etapa `OPEN` (`422`). Ver abaixo. |

### Exclusão de etapa com negociações

Em uma transação, com as duas colunas travadas: as negociações da etapa vão para o **fim** da etapa
destino, na mesma ordem relativa (`último + 1024`, `+ 2048`…), a etapa é excluída e as posições das
etapas restantes são compactadas (0..n−1). Nenhuma negociação é perdida: a FK `Deal.stageId` é
`Restrict`, então uma etapa com cards nunca é apagada por engano.

## Negociações

| Regra       | Detalhe                                                                                                                                                                                                    |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Obrigatório | `title` e `clientId` **ou** `leadName` (quem ainda não é cliente) → `400`. Na edição, tirar os dois → `422`.                                                                                               |
| Cliente     | No escopo de quem cria (`404` fora dele) e ativo (`422`). Negociação com proposta não troca de cliente (`409`).                                                                                            |
| Etapa       | `stageId` opcional; sem ele, a primeira etapa `OPEN`. O card entra no fim da coluna. Criar direto em `WON`/`LOST` já grava `wonAt`/`lostAt`.                                                               |
| Parceiros   | Mesmas regras da proposta (`resolveParties`): produtor tem `producerId` forçado; agente usa o próprio cadastro ou um produtor dele; o agente do produtor vem do cadastro. Sem produtor, vale o do cliente. |
| Responsável | `ownerUserId` padrão = usuário atual. Precisa ser membro da corretora (`422`); um agente responsável precisa ter a negociação na carteira (`422`).                                                         |
| Edição      | `PATCH` não aceita `stageId` nem `position` (`400`): a etapa só muda pelo mover.                                                                                                                           |
| Exclusão    | Owner, admin e manager. Exclusão física, com as atividades e o resumo de IA; auditada. Com proposta vinculada → `409`.                                                                                     |

### Status pela etapa (D-91)

| Destino | Efeito                                                                                                                                               |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WON`   | `wonAt = now` (se ainda não estava ganha); limpa `lostAt` e `lostReason`.                                                                            |
| `LOST`  | `lostAt = now` (se ainda não estava perdida) e `lostReason` opcional; limpa `wonAt`. Movendo entre etapas `LOST`, o motivo só muda se vier no corpo. |
| `OPEN`  | Limpa `wonAt`, `lostAt` e `lostReason`.                                                                                                              |

O status volta como `status` em todas as respostas, e o filtro `?status=` usa `stage.kind`.

## Mover e ordem dos cards

`PATCH /crm/deals/:id/move { stageId, previousDealId, lostReason? }`. `previousDealId` é o card
imediatamente acima na nova posição (`null` = topo). O servidor calcula `position` sobre a **coluna
inteira** (não só a parte visível para quem move), sem contar o próprio card:

| Lugar        | Posição                       |
| ------------ | ----------------------------- |
| Coluna vazia | `0`                           |
| Topo         | `primeiro − 1024`             |
| Fim          | `último + 1024`               |
| Entre dois   | `⌊(acima + abaixo) / 2⌋`      |
| Sem lacuna   | Renumera e recalcula (abaixo) |

**Renumeração.** Quando a diferença entre os vizinhos é menor que 2 (ou a posição sairia da faixa
segura de `int4`, ±2³⁰), a coluna é renumerada para `i × 1024` na ordem atual, na mesma transação, e
a posição é calculada de novo. A auditoria do move registra `renumberedColumn: true`.

**Ordem estável.** Cada move trava a coluna de destino com `pg_advisory_xact_lock` (chave
`crm:<corretora>:column:<etapa>`): moves, criações no fim da coluna e a exclusão da etapa na mesma
coluna entram em fila, então duas requisições nunca calculam a mesma posição. A ordenação é sempre
`position, id`.

**Atualização otimista.** O frontend move o card na hora, desfaz em erro e revalida; a resposta
traz `stageId`, `position` e `status` definitivos.

::: tip Nada de cliente base dentro da transação
Nomes de usuários e o papel do responsável (`Member`/`User` não têm tenant) são lidos pelo cliente
base, que usa outra conexão do pool. Fazer isso dentro da transação, com vários moves esperando a
trava da coluna, esgota o pool e as transações expiram. Por isso o papel do responsável é lido antes
da transação e as respostas são montadas depois do commit.
:::

## Quadro (Kanban)

`GET /crm/board?q&producerId&ownerUserId&limitPerStage` devolve uma coluna por etapa, na ordem do
funil, com os primeiros `limitPerStage` cards (padrão 50, máximo 200), o `total` da coluna com os
filtros e a soma de `expectedPremium` (`totalExpectedPremium`). O card traz cliente ou lead, ramo,
seguradora, prêmio previsto, previsão de fechamento, responsável, agente, produtor,
`openTasksCount` (tarefas não concluídas) e `hasProposal`.

A grade (`GET /crm/deals`) filtra por `q` (título, lead ou cliente), etapa, status, cliente,
produtor, responsável e previsão de fechamento, e ordena por `createdAt`, `updatedAt`,
`expectedCloseDate`, `expectedPremium` ou `title` (vazios por último).

## Atividades

Notas, ligações, e-mails, reuniões e tarefas (`NOTE`, `CALL`, `EMAIL`, `MEETING`, `TASK`), com
`dueAt` opcional. `PATCH /crm/activities/:id { content?, dueAt?, completed? }`: `completed: true`
grava `completedAt` (mantém a data se já estava concluída) e `false` reabre. Só o autor e os papéis
com escopo `all` editam (`403`); a resposta traz `canEdit` para a tela esconder o botão. O detalhe
da negociação traz as 5 atividades mais recentes.

## Proposta a partir da negociação

`POST /proposals` aceita `dealId`: a negociação precisa estar no escopo, aberta, sem proposta
(`409`) e ser do mesmo cliente da proposta (`422`). Ao gerar a apólice, a negociação vai para o fim
da etapa `WON` com `wonAt = now` (`policies.repository.markDealWon`), na mesma transação.

## Auditoria

`pipeline-stage.create`, `pipeline-stage.update`, `pipeline-stage.reorder`, `pipeline-stage.delete`
(com `movedDeals` e `targetStageId`), `deal.create`, `deal.update`, `deal.move`, `deal.delete`,
`deal-activity.create`, `deal-activity.update` e `deal-activity.complete`. O conteúdo das atividades
não vai para a auditoria (só o tamanho).
