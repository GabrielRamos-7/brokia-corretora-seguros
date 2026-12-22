// Tools de pós-venda, CRM, indicadores, financeiro e cadastros (somente leitura, via services).
import {
  commissionKindSchema,
  dashboardPeriodSchema,
  dealStatusSchema,
  installmentStatusSchema,
  partnerKindSchema,
  recordStatusSchema,
  renewalStatusSchema,
  splitStatusSchema,
} from '@brokia/shared';
import { z } from 'zod';
import * as splitsService from '../../commissions/commission-splits.service.js';
import * as commissionsService from '../../commissions/commissions.service.js';
import * as crmService from '../../crm/crm.service.js';
import * as dashboardService from '../../dashboard/dashboard.service.js';
import * as endorsementsService from '../../endorsements/endorsements.service.js';
import * as insurersService from '../../insurers/insurers.service.js';
import * as linesService from '../../lines/lines.service.js';
import * as installmentsService from '../../policies/installments.service.js';
import * as renewalsService from '../../renewals/renewals.service.js';
import { listPayload } from '../data-envelope.js';
import {
  dateField,
  defineTool,
  idField,
  limitField,
  optionalDate,
  optionalId,
  optionalText,
  pageSize,
  requireId,
} from './registry.js';

const page = (limit: number | undefined) => ({ page: 1, pageSize: pageSize(limit) });

export const listEndorsements = defineTool({
  name: 'listEndorsements',
  label: 'Consultando endossos',
  description: 'Endossos de uma apólice (tipo, status, vigência e diferença de prêmio).',
  requires: [['endorsement', 'read']],
  schema: z.object({ policyId: idField('da apólice'), limit: limitField }),
  run: async (ctx, input) =>
    listPayload(
      await endorsementsService.list(ctx, {
        ...page(input.limit),
        policyId: requireId(input.policyId, 'policyId'),
      }),
    ),
});

export const listRenewals = defineTool({
  name: 'listRenewals',
  label: 'Consultando renovações',
  description:
    'Fila de renovações por vencimento, com filtros de status e intervalo de vencimento da apólice.',
  requires: [['renewal', 'read']],
  schema: z.object({
    status: renewalStatusSchema.optional(),
    dueDateFrom: dateField('Vencimento a partir de'),
    dueDateTo: dateField('Vencimento até'),
    limit: limitField,
  }),
  run: async (ctx, input) =>
    listPayload(
      await renewalsService.list(ctx, {
        ...page(input.limit),
        status: input.status,
        dueDateFrom: optionalDate(input.dueDateFrom, 'dueDateFrom'),
        dueDateTo: optionalDate(input.dueDateTo, 'dueDateTo'),
        sort: { field: 'dueDate', direction: 'asc' },
      }),
    ),
});

export const listInstallments = defineTool({
  name: 'listInstallments',
  label: 'Consultando parcelas',
  description:
    'Parcelas das apólices por status (PENDING, OVERDUE, PAID, CANCELLED) e intervalo de vencimento. Para inadimplência use OVERDUE.',
  requires: [['installment', 'read']],
  schema: z.object({
    status: installmentStatusSchema.optional(),
    dueDateFrom: dateField('Vencimento a partir de'),
    dueDateTo: dateField('Vencimento até'),
    limit: limitField,
  }),
  run: async (ctx, input) => {
    const result = await installmentsService.search(ctx, {
      status: input.status,
      dueDateFrom: optionalDate(input.dueDateFrom, 'dueDateFrom'),
      dueDateTo: optionalDate(input.dueDateTo, 'dueDateTo'),
      limit: pageSize(input.limit),
    });
    return { total: result.total, registros: result.data };
  },
});

export const searchDeals = defineTool({
  name: 'searchDeals',
  label: 'Consultando negociações',
  description:
    'Negociações do CRM com filtros: texto, status (OPEN, WON, LOST), cliente e intervalo de previsão de fechamento.',
  requires: [['deal', 'read']],
  schema: z.object({
    q: z.string().optional().describe('Título da negociação ou nome do cliente.'),
    status: dealStatusSchema.optional(),
    clientId: z.string().optional().describe('Id do cliente.'),
    expectedCloseFrom: dateField('Previsão de fechamento a partir de'),
    expectedCloseTo: dateField('Previsão de fechamento até'),
    limit: limitField,
  }),
  run: async (ctx, input) =>
    listPayload(
      await crmService.listDeals(ctx, {
        ...page(input.limit),
        q: optionalText(input.q),
        status: input.status,
        clientId: optionalId(input.clientId, 'clientId'),
        expectedCloseFrom: optionalDate(input.expectedCloseFrom, 'expectedCloseFrom'),
        expectedCloseTo: optionalDate(input.expectedCloseTo, 'expectedCloseTo'),
        sort: { field: 'updatedAt', direction: 'desc' },
      }),
    ),
});

export const getDashboardMetrics = defineTool({
  name: 'getDashboardMetrics',
  label: 'Consultando os indicadores',
  description:
    'Indicadores da carteira no período (30d, 90d, 12m ou ytd): apólices vigentes, prêmio, conversão, sinistros, renovações, produção mensal, carteira por seguradora e ramo, funil e insights.',
  requires: [['dashboard', 'read']],
  schema: z.object({ period: dashboardPeriodSchema.optional().describe('Padrão: 30d.') }),
  run: (ctx, input) => dashboardService.getDashboard(ctx, input.period ?? '30d'),
});

export const getCommissionSummary = defineTool({
  name: 'getCommissionSummary',
  label: 'Consultando comissões',
  description:
    'Totais de comissão da corretora por competência: recebido, a receber, estornos, líquido e previsto.',
  requires: [['commission', 'read']],
  schema: z.object({
    competenceFrom: dateField('Competência a partir de'),
    competenceTo: dateField('Competência até'),
  }),
  run: (ctx, input) =>
    commissionsService.summary(ctx, {
      competenceFrom: optionalDate(input.competenceFrom, 'competenceFrom'),
      competenceTo: optionalDate(input.competenceTo, 'competenceTo'),
    }),
});

export const listSplits = defineTool({
  name: 'listSplits',
  label: 'Consultando repasses',
  description:
    'Repasses de comissão a agentes e produtores (para agente e produtor, só os próprios), com totais do filtro.',
  requires: [['commissionSplit', 'read']],
  schema: z.object({
    status: splitStatusSchema.optional(),
    kind: commissionKindSchema.optional(),
    partnerKind: partnerKindSchema.optional(),
    from: dateField('Competência a partir de'),
    to: dateField('Competência até'),
    limit: limitField,
  }),
  run: async (ctx, input) => {
    const result = await splitsService.list(ctx, {
      ...page(input.limit),
      status: input.status,
      kind: input.kind,
      partnerKind: input.partnerKind,
      from: optionalDate(input.from, 'from'),
      to: optionalDate(input.to, 'to'),
      sort: { field: 'competenceDate', direction: 'desc' },
    });
    return { ...listPayload(result), totais: result.totals };
  },
});

export const listInsurers = defineTool({
  name: 'listInsurers',
  label: 'Consultando seguradoras',
  description: 'Seguradoras cadastradas na corretora.',
  requires: [['insurer', 'read']],
  schema: z.object({
    q: z.string().optional().describe('Trecho do nome.'),
    status: recordStatusSchema.optional(),
    limit: limitField,
  }),
  run: async (ctx, input) =>
    listPayload(
      await insurersService.list(ctx, {
        ...page(input.limit ?? 50),
        q: optionalText(input.q),
        status: input.status,
        sort: { field: 'name', direction: 'asc' },
      }),
    ),
});

export const listLines = defineTool({
  name: 'listLines',
  label: 'Consultando ramos',
  description: 'Ramos de seguro cadastrados (com código e alíquota de IOF).',
  requires: [['insurer', 'read']],
  schema: z.object({
    q: z.string().optional().describe('Trecho do nome ou código.'),
    status: recordStatusSchema.optional(),
    limit: limitField,
  }),
  run: async (ctx, input) =>
    listPayload(
      await linesService.list(ctx, {
        ...page(input.limit ?? 50),
        q: optionalText(input.q),
        status: input.status,
        sort: { field: 'name', direction: 'asc' },
      }),
    ),
});
