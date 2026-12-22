# Dashboard e relatórios

Visão gerencial e relatórios exportáveis (PRD, seções 8.12.4, 8.15, 8.16, 9.16 e 10). O dashboard é
um único payload por período, guardado em cache por tempo. Os relatórios têm uma prévia síncrona e
paginada e uma exportação em PDF ou CSV, sempre gerada em segundo plano pelo worker.

| Peça                             | Onde                                                   |
| -------------------------------- | ------------------------------------------------------ |
| Cache do dashboard               | `api/src/shared/cache/dashboard-cache.ts`              |
| Agregações (SQL)                 | `api/src/modules/dashboard/dashboard.repository.ts`    |
| Escopo de carteira em SQL        | `api/src/modules/dashboard/scope-sql.ts`               |
| Períodos, blocos e insights      | `api/src/modules/dashboard/dashboard.service.ts`       |
| Definição dos relatórios         | `api/src/modules/reports/report-definitions.ts`        |
| Consultas dos relatórios (SQL)   | `api/src/modules/reports/reports.repository.ts`        |
| Prévia, exportação e download    | `api/src/modules/reports/reports.service.ts`           |
| CSV e PDF                        | `api/src/modules/reports/renderers/`                   |
| Tema do PDF (tokens do DS)       | `api/src/shared/pdf/pdf-theme.ts`                      |
| Fonte DM Sans (TTF, licença OFL) | `api/assets/fonts/`                                    |
| Job da exportação                | `api/src/jobs/processors/reports.ts`                   |
| Limpeza periódica                | `api/src/jobs/processors/cleanup.ts`                   |
| Contratos                        | `packages/shared/src/contracts/{dashboard,reports}.ts` |

## SQL bruto com tenant explícito

`dashboard.repository.ts` e `reports.repository.ts` são os **únicos** arquivos com SQL bruto (PRD,
seção 5.4.3). Eles usam `Prisma.sql` pelo cliente base e repetem `brokerage_id = ${brokerageId}` em
**toda** tabela da consulta: na principal, nos `JOIN`s e nas subconsultas. O escopo de carteira vira
fragmento SQL em `scope-sql.ts`, com as mesmas regras dos `*ScopeWhere` dos repositórios Prisma:

| Escopo   | Apólices e propostas                       | Clientes                   | Negociações                                     | Repasses                  |
| -------- | ------------------------------------------ | -------------------------- | ----------------------------------------------- | ------------------------- |
| all      | tudo                                       | tudo                       | tudo                                            | tudo                      |
| agent    | `agent_id` = agente ou produtor filho dele | produtor filho do agente   | como apólices                                   | beneficiário = o agente   |
| producer | `producer_id` = o produtor                 | `producer_id` = o produtor | `producer_id` = o produtor ou responsável = ele | beneficiário = o produtor |
| none     | nada                                       | nada                       | nada                                            | nada                      |

Ids e datas sempre vão como parâmetro. Os aliases de tabela são constantes do código. Somas saem
como texto (`"1234.56"`) para não perder precisão.

## Dashboard

`GET /api/v1/dashboard?period=30d|90d|12m|ytd` (padrão `30d`), para todos os papéis, sempre dentro
do escopo de carteira.

### Períodos

Todos terminam hoje (America/Sao_Paulo) e são inclusivos.

| Período | De                               |
| ------- | -------------------------------- |
| `30d`   | hoje − 29 dias                   |
| `90d`   | hoje − 89 dias                   |
| `12m`   | mesmo dia 12 meses atrás + 1 dia |
| `ytd`   | 1º de janeiro do ano corrente    |

O **período anterior**, usado no insight de conversão, tem a mesma duração e termina na véspera do
início. Os gráficos mensais (produção, sinistros e comissões) sempre cobrem os **últimos 12 meses**,
do mês de 11 meses atrás até o atual, qualquer que seja o período escolhido. Meses sem dados vêm
com zero.

### Blocos

| Bloco             | Regra                                                                                                                                                                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| KPIs              | Apólices `ACTIVE`; clientes `ACTIVE`; prêmio líquido vigente (líquido + endossos emitidos das `ACTIVE`); propostas `SENT/UNDER_ANALYSIS/APPROVED`; sinistros abertos; renovações `PENDING/IN_PROGRESS` com vencimento até hoje + 30 |
| Conversão         | Propostas **decididas** no período (`decidedAt`, gravado ao aprovar ou recusar) e, delas, as `CONVERTED`. Taxa com 1 casa; `null` sem decididas                                                                                     |
| Financeiro        | Recebida no período (REGULAR `SETTLED` pela data de liquidação); a receber (REGULAR `PENDING`, todas); prevista C15 (parcelas `PENDING/OVERDUE`, todas); repasses a pagar (saldo: liberados − estornos pendentes)                   |
| Produção mensal   | Prêmio líquido emitido e quantidade de apólices por mês de `issueDate`                                                                                                                                                              |
| Carteira          | Prêmio vigente das `ACTIVE` por seguradora (top 8 + "Outras") e por ramo, com percentual de 1 casa                                                                                                                                  |
| Funil             | Uma linha por etapa `OPEN` (ordem do pipeline) com as negociações abertas, mais a etapa `WON` com as ganhas no período (`wonAt`): quantidade e Σ prêmio previsto                                                                    |
| Sinistros por mês | Quantidade por status e mês de comunicação (`reportedDate`)                                                                                                                                                                         |
| Comissões por mês | Recebidas (REGULAR `SETTLED` pela liquidação) e estornos (REVERSAL não cancelados, valor absoluto, pela competência)                                                                                                                |
| Top produtores    | Prêmio emitido no período por produtor (top 10). Só nos escopos `all` e `agent` (`null` para o produtor)                                                                                                                            |

**Financeiro e comissões por mês** só para owner, admin e manager (`dashboard:view-commissions`).
Para os demais papéis vêm `null`.

### Insights

No máximo 6, gerados por **regras determinísticas** (não por IA), os de atenção primeiro. Cada um
tem `code`, `severity` (`info` ou `attention`), a frase pronta em pt-BR e um `link` com filtros do
frontend.

| Código                    | Regra                                                                            | Severidade                     |
| ------------------------- | -------------------------------------------------------------------------------- | ------------------------------ |
| `RENEWALS_NOT_STARTED`    | Apólices `ACTIVE` que vencem em até 30 dias sem renovação ou com ela `PENDING`   | atenção                        |
| `INSTALLMENTS_OVERDUE`    | Parcelas `PENDING/OVERDUE` vencidas há mais de 15 dias                           | atenção                        |
| `INSURER_CONCENTRATION`   | A maior seguradora tem 40% ou mais do prêmio vigente                             | atenção a partir de 50%        |
| `CONVERSION_CHANGE`       | Conversão variou 5 p.p. ou mais contra o período anterior (3+ decididas em cada) | atenção se caiu; info se subiu |
| `CLAIMS_STALE`            | Sinistros abertos comunicados há mais de 30 dias                                 | atenção                        |
| `COMMISSIONS_PENDING_OLD` | Comissões REGULAR pendentes com competência há mais de 60 dias (só gestão)       | atenção                        |
| `DEALS_PAST_CLOSE_DATE`   | Negociações abertas com a previsão de fechamento no passado                      | info                           |
| `PROPOSALS_EXPIRING`      | Propostas em aberto com validade nos próximos 7 dias                             | info                           |

### Cache

Só por tempo (D-95): chave `dash:<brokerageId>:<escopo>:<period>`, com escopo `all`,
`agent:<id>`, `producer:<id>` ou `none`, e TTL `DASHBOARD_CACHE_TTL_SECONDS` (padrão 60 s).
Nenhum serviço invalida o cache, então uma mutação aparece no dashboard em até um TTL.
`generatedAt` mostra quando o payload foi calculado.

No escopo `all` o payload em cache inclui o financeiro, que é retirado na saída para quem não pode
vê-lo (staff). Assim gestão e staff compartilham a mesma entrada, e o corte de 6 insights acontece
depois de tirar o insight financeiro. Se o Redis falhar, o dashboard é calculado direto, sem cache
(só um aviso no log).

## Relatórios

| Tipo          | Linhas                                                                                  | Filtros                                                                   | Quem                                                |
| ------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------- |
| `PORTFOLIO`   | Apólices vigentes na data de referência (início ≤ data ≤ fim e não canceladas até ela)  | `referenceDate` (padrão hoje), seguradora, ramo, produtor, agente         | todos (escopo)                                      |
| `PRODUCTION`  | Apólices emitidas no período; totais por mês, seguradora e produtor e propostas criadas | `from` (padrão 1º do mês), `to` (padrão hoje), seguradora, ramo, produtor | todos (escopo)                                      |
| `RENEWALS`    | Renovações por vencimento com status e responsável                                      | vencimento de/até, status                                                 | todos (escopo)                                      |
| `CLAIMS`      | Sinistros por ocorrência, com item e valores                                            | ocorrência de/até, status, seguradora                                     | todos (escopo)                                      |
| `COMMISSIONS` | Comissões por competência (seção 8.12.4)                                                | competência de/até, seguradora, ramo, status, tipo, produtor, agente      | owner, admin, manager                               |
| `SPLITS`      | Repasses por beneficiário (seção 8.12.4)                                                | competência de/até, beneficiário, tipo de beneficiário, status            | owner, admin, manager; agent e producer os próprios |

- **Catálogo** (`GET /reports/catalog`): os tipos que o papel pode ver, com filtros, colunas e
  formatos. Filtros de parceiro (produtor, agente, beneficiário) só aparecem no escopo `all`.
- **Prévia** (`GET /reports/:type`, tipo sem diferenciar maiúsculas): `page`/`pageSize` (máx. 100) e
  os filtros do tipo na query; filtro desconhecido ou inválido → `400`. Devolve `filters` efetivos
  (com os padrões), `columns`, `data`, `meta` e `totals` do filtro inteiro (`summary` e
  `breakdowns`).
- **Repasses de agente e produtor:** os filtros de beneficiário são ignorados. O escopo já restringe
  aos próprios repasses, então o relatório funciona como o extrato do beneficiário.
- **Totais** seguem as telas existentes: comissões com recebido, a receber, estornos, líquido e
  previsto (C15 das parcelas com vencimento no período), iguais a `GET /commissions/summary`.
  Repasses com pago, a pagar, aguardando a seguradora, estornos a descontar e saldo, iguais à
  listagem de repasses.
- Datas de linha em `AAAA-MM-DD`, dinheiro e percentual em texto, enums pelo código. Só os arquivos
  exportados são formatados em pt-BR.

## Exportações

```text
POST /reports/exports { type, format, filters }
  → valida filtros (400), permissão (403) e limite de linhas (422)
  → grava ReportExport PENDING (filtros efetivos) + auditoria
  → enfileira reports.export (jobId report-<exportId>)  → 202 { exportId, jobId, status }
worker: PROCESSING → arquivo no temporário → rename para STORAGE_DIR/reports/<brokerageId>/<uuid>
  → COMPLETED + expiresAt + notificação REPORT_READY (mesma transação)
falha definitiva → FAILED + motivo em pt-BR + notificação REPORT_FAILED
```

| Regra               | Detalhe                                                                                                                                                                                            |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Limites             | PDF até 5.000 linhas, CSV até 100.000. Acima → `422`, conferido no pedido e de novo no worker                                                                                                      |
| Filtros congelados  | O pedido grava os filtros efetivos: datas padrão relativas a "hoje" não mudam se o job atrasar                                                                                                     |
| Idempotência        | O job sai sem fazer nada se o pedido não está `PENDING/PROCESSING`; a passagem para `PROCESSING` é um `updateMany` condicional                                                                     |
| Tentativas          | 2, backoff fixo de 30 s. Erro de regra (permissão perdida, limite, filtro inválido, usuário sem acesso) é definitivo na hora                                                                       |
| Fila indisponível   | Se o enfileiramento falhar, o pedido vira `FAILED` em vez de ficar pendente para sempre                                                                                                            |
| Quem vê             | Listagem e detalhe: quem pediu; owner e admin veem todas. Os demais → `404`                                                                                                                        |
| Download            | `GET /reports/exports/:id/download`: `COMPLETED` e não expirado. Pendente ou falho → `409`; expirado ou arquivo ausente → `410`. Headers `nosniff`, `private, no-store` e `CSP: sandbox`; auditado |
| Expiração           | `expiresAt = completedAt + REPORT_EXPORT_TTL_DAYS` (padrão 7)                                                                                                                                      |
| Link da notificação | `/reports?tab=exports&exportId=<id>` (tela da Sprint 18)                                                                                                                                           |

### CSV

`csv-stringify` em streaming, em lotes de 2.000 linhas. UTF-8 **com BOM**, separador `;`, fim de
linha CRLF, decimal com vírgula e sem milhar (`1234,56`), datas `dd/mm/aaaa`, cabeçalhos e enums em
pt-BR. Abre direto no Excel pt-BR. Texto que começa com `=`, `+`, `-` ou `@` ganha um apóstrofo na
frente, para a planilha não executar como fórmula (CSV injection).

### PDF

Só PDFKit (D-98), A4 paisagem, com DM Sans embutida (Light, Regular, Medium e SemiBold) e as cores
do design system:

- cabeçalho com o logotipo textual "Brokia" (ponto emerald-400) e o nome da corretora;
- título em DM Sans Light com tracking fechado e, abaixo, os filtros com rótulos e nomes (não ids);
- totais em cartões forest-50;
- tabela com cabeçalho em caixa-alta semibold forest-600 (como o `DataTable`), linhas zebradas em
  forest-50, valores à direita, negativos em vermelho e o cabeçalho repetido a cada página;
- quebras (`breakdowns`) como tabelas menores no fim;
- rodapé com "Gerado em dd/mm/aaaa às hh:mm (horário de Brasília)" e "Página x de y"
  (`bufferPages`); metadados em `doc.info` (título, autor "Brokia", data).

## Limpeza (`maintenance.cleanup`)

Job de plataforma às 03:30 (America/Sao_Paulo), sobre todas as corretoras. Tudo por data e
idempotente; arquivo ausente é ignorado.

| O quê                                 | Ação                                                             |
| ------------------------------------- | ---------------------------------------------------------------- |
| Exportações `COMPLETED` vencidas      | Apaga o arquivo, marca `EXPIRED` e limpa o `storageKey`          |
| Anexos com soft delete há 30+ dias    | Apaga o arquivo; o registro permanece                            |
| Temporários com mais de 24 h          | Apaga de `STORAGE_DIR/tmp` (uploads e exportações interrompidos) |
| Notificações lidas há mais de 90 dias | Exclui                                                           |

## Telas (Sprint 18)

| Tela                   | Comportamento                                                                                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/dashboard`           | Um `GET /dashboard?period=`; período na URL. Blocos `null` (financeiro, comissões por mês, top produtores) somem da tela. Gráficos em `web/components/charts`. |
| `/reports`             | Menu e filtros vêm de `GET /reports/catalog`; colunas `enum` trazem `labels` (rótulos pt-BR). Prévia paginada com totais e quebras.                            |
| `/reports?tab=exports` | Lista de exportações; atualiza a cada 5 s com pedido em andamento e no SSE `REPORT_READY`/`REPORT_FAILED`. `exportId` (link da notificação) ganha destaque.    |
