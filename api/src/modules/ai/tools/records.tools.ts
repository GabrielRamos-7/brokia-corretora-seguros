// Tools de consulta de clientes, apólices, propostas e sinistros (somente leitura, via services).
import {
  claimStatusSchema,
  policyStatusSchema,
  proposalStatusSchema,
  recordStatusSchema,
} from '@brokia/shared';
import { z } from 'zod';
import * as claimsService from '../../claims/claims.service.js';
import * as clientsService from '../../clients/clients.service.js';
import * as policiesService from '../../policies/policies.service.js';
import * as proposalsService from '../../proposals/proposals.service.js';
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

export const searchClients = defineTool({
  name: 'searchClients',
  label: 'Consultando clientes',
  description:
    'Busca clientes da corretora por nome ou documento. Use para encontrar o id de um cliente antes de consultar detalhes.',
  requires: [['client', 'read']],
  schema: z.object({
    q: z.string().optional().describe('Trecho do nome ou do documento do cliente.'),
    status: recordStatusSchema.optional().describe('ACTIVE ou INACTIVE.'),
    limit: limitField,
  }),
  run: async (ctx, input) =>
    listPayload(
      await clientsService.list(ctx, {
        ...page(input.limit),
        q: optionalText(input.q),
        status: input.status,
        sort: { field: 'name', direction: 'asc' },
      }),
    ),
});

export const getClient = defineTool({
  name: 'getClient',
  label: 'Consultando o cliente',
  description: 'Detalhes de um cliente (dados cadastrais e responsável) pelo id.',
  requires: [['client', 'read']],
  schema: z.object({ id: idField('do cliente') }),
  run: (ctx, input) => clientsService.getById(ctx, requireId(input.id)),
});

export const searchPolicies = defineTool({
  name: 'searchPolicies',
  label: 'Consultando apólices',
  description:
    'Lista apólices com filtros: texto (número ou cliente), status, cliente e intervalo de fim de vigência. Para "apólices que vencem este mês", use status ACTIVE e endDateFrom/endDateTo.',
  requires: [['policy', 'read']],
  schema: z.object({
    q: z.string().optional().describe('Número da apólice ou nome do cliente.'),
    status: policyStatusSchema.optional(),
    clientId: z.string().optional().describe('Id do cliente.'),
    endDateFrom: dateField('Fim de vigência a partir de'),
    endDateTo: dateField('Fim de vigência até'),
    limit: limitField,
  }),
  run: async (ctx, input) =>
    listPayload(
      await policiesService.list(ctx, {
        ...page(input.limit),
        q: optionalText(input.q),
        status: input.status,
        clientId: optionalId(input.clientId, 'clientId'),
        endDateFrom: optionalDate(input.endDateFrom, 'endDateFrom'),
        endDateTo: optionalDate(input.endDateTo, 'endDateTo'),
        sort: { field: 'endDate', direction: 'asc' },
      }),
    ),
});

export const getPolicy = defineTool({
  name: 'getPolicy',
  label: 'Consultando a apólice',
  description: 'Detalhes de uma apólice (itens, coberturas, prêmios, vigência, renovação) pelo id.',
  requires: [['policy', 'read']],
  schema: z.object({ id: idField('da apólice') }),
  run: (ctx, input) => policiesService.getById(ctx, requireId(input.id)),
});

export const searchProposals = defineTool({
  name: 'searchProposals',
  label: 'Consultando propostas',
  description:
    'Lista propostas com filtros: texto (número ou cliente), status, cliente e intervalo de início de vigência.',
  requires: [['proposal', 'read']],
  schema: z.object({
    q: z.string().optional().describe('Número da proposta ou nome do cliente.'),
    status: proposalStatusSchema.optional(),
    clientId: z.string().optional().describe('Id do cliente.'),
    startDateFrom: dateField('Início de vigência a partir de'),
    startDateTo: dateField('Início de vigência até'),
    limit: limitField,
  }),
  run: async (ctx, input) =>
    listPayload(
      await proposalsService.list(ctx, {
        ...page(input.limit),
        q: optionalText(input.q),
        status: input.status,
        clientId: optionalId(input.clientId, 'clientId'),
        startDateFrom: optionalDate(input.startDateFrom, 'startDateFrom'),
        startDateTo: optionalDate(input.startDateTo, 'startDateTo'),
        sort: { field: 'createdAt', direction: 'desc' },
      }),
    ),
});

export const getProposal = defineTool({
  name: 'getProposal',
  label: 'Consultando a proposta',
  description: 'Detalhes de uma proposta (itens, coberturas, valores e status) pelo id.',
  requires: [['proposal', 'read']],
  schema: z.object({ id: idField('da proposta') }),
  run: (ctx, input) => proposalsService.getById(ctx, requireId(input.id)),
});

export const searchClaims = defineTool({
  name: 'searchClaims',
  label: 'Consultando sinistros',
  description:
    'Lista sinistros com filtros: texto, status, apólice, cliente e intervalo de data de ocorrência.',
  requires: [['claim', 'read']],
  schema: z.object({
    q: z.string().optional().describe('Número do sinistro, da apólice ou nome do cliente.'),
    status: claimStatusSchema.optional(),
    policyId: z.string().optional().describe('Id da apólice.'),
    clientId: z.string().optional().describe('Id do cliente.'),
    occurrenceDateFrom: dateField('Ocorrência a partir de'),
    occurrenceDateTo: dateField('Ocorrência até'),
    limit: limitField,
  }),
  run: async (ctx, input) =>
    listPayload(
      await claimsService.list(ctx, {
        ...page(input.limit),
        q: optionalText(input.q),
        status: input.status,
        policyId: optionalId(input.policyId, 'policyId'),
        clientId: optionalId(input.clientId, 'clientId'),
        occurrenceDateFrom: optionalDate(input.occurrenceDateFrom, 'occurrenceDateFrom'),
        occurrenceDateTo: optionalDate(input.occurrenceDateTo, 'occurrenceDateTo'),
        sort: { field: 'occurrenceDate', direction: 'desc' },
      }),
    ),
});

export const getClaim = defineTool({
  name: 'getClaim',
  label: 'Consultando o sinistro',
  description: 'Detalhes de um sinistro (valores, status e histórico) pelo id.',
  requires: [['claim', 'read']],
  schema: z.object({ id: idField('do sinistro') }),
  run: (ctx, input) => claimsService.getById(ctx, requireId(input.id)),
});
