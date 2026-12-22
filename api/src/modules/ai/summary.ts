// Geração do resumo com IA (PRD, seção 11.2): lê o registro principal e os relacionados pelos
// services (com o contexto de quem pediu, então o escopo de carteira vale também aqui), monta o
// prompt com os dados mascarados e limitados e faz UMA chamada com saída estruturada. O resultado
// vira markdown com as seções fixas exibidas na tela.
import { AI_SUMMARY_ENTITY_LABELS, type AiSummaryEntity } from '@brokia/shared';
import { z } from 'zod';
import type { RequestContext } from '../../shared/context/request-context.js';
import { formatDateBr, todayInSaoPaulo } from '../../shared/date/date.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import { AppError } from '../../shared/errors/domain-errors.js';
import * as claimsService from '../claims/claims.service.js';
import * as clientsService from '../clients/clients.service.js';
import * as coveredItemsService from '../covered-items/covered-items.service.js';
import * as crmService from '../crm/crm.service.js';
import * as endorsementsService from '../endorsements/endorsements.service.js';
import * as installmentsService from '../policies/installments.service.js';
import * as policiesService from '../policies/policies.service.js';
import * as proposalsService from '../proposals/proposals.service.js';
import * as renewalsService from '../renewals/renewals.service.js';
import { serializeData } from './data-envelope.js';
import { createChatModel } from './model.js';
import { buildSummaryPrompt } from './prompts/summary.prompt.js';

export const SUMMARY_TIMEOUT_MS = 120_000;
const SUMMARY_MAX_OUTPUT_TOKENS = 1_500;
/** Teto do bloco de registros relacionados (o registro principal tem o seu próprio bloco). */
const CONTEXT_MAX_CHARS = 40_000;
const RECORD_MAX_CHARS = 12_000;
const CONTEXT_PAGE = { page: 1, pageSize: 20 } as const;

// Schema simples para o modelo (Gemini aceita poucos recursos de JSON Schema); os limites de
// tamanho são aplicados depois, ao montar o markdown.
const summaryOutputSchema = z.object({
  summary: z
    .string()
    .describe('Resumo executivo em um ou dois parágrafos curtos (até 1.200 caracteres).'),
  insights: z.array(z.string()).describe('Até 6 observações relevantes, uma frase cada.'),
  risks: z.array(z.string()).describe('Até 5 pontos de atenção ou riscos, uma frase cada.'),
  nextActions: z.array(z.string()).describe('Até 5 próximos passos recomendados, uma frase cada.'),
});
export type SummaryOutput = z.infer<typeof summaryOutputSchema>;

export interface SummaryResult {
  markdown: string;
  /** Nome, número ou título do registro, para a notificação. */
  displayName: string;
  inputTokens: number | null;
  outputTokens: number | null;
}

/**
 * Lê o registro principal. É também a verificação de leitura do pedido: fora do escopo → 404,
 * sem permissão → 403, exatamente como na tela de detalhe.
 */
export async function loadRecord(
  ctx: RequestContext,
  entityType: AiSummaryEntity,
  entityId: string,
): Promise<Record<string, unknown>> {
  switch (entityType) {
    case 'CLIENT':
      return clientsService.getById(ctx, entityId);
    case 'PROPOSAL':
      return proposalsService.getById(ctx, entityId);
    case 'POLICY':
      return policiesService.getById(ctx, entityId);
    case 'CLAIM':
      return claimsService.getById(ctx, entityId);
    case 'DEAL':
      return crmService.getDeal(ctx, entityId);
  }
}

/**
 * Consulta opcional do contexto: se o papel não pode ler aquele tipo (403) ou o registro saiu do
 * escopo (404), o resumo segue sem ele.
 */
async function optional<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof AppError && (error.statusCode === 403 || error.statusCode === 404)) {
      return null;
    }
    throw error;
  }
}

const rows = <T>(page: { data: T[]; meta: { total: number } } | null) =>
  page ? { total: page.meta.total, registros: page.data } : null;

const ref = (value: unknown): string | null => {
  if (value && typeof value === 'object' && 'id' in value && typeof value.id === 'string') {
    return value.id;
  }
  return null;
};

/** Registros relacionados de cada tipo (PRD, seção 11.2). */
async function loadContext(
  ctx: RequestContext,
  entityType: AiSummaryEntity,
  entityId: string,
  record: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const clientId = ref(record.client);
  const client = () =>
    clientId && entityType !== 'CLIENT'
      ? optional(() => clientsService.getById(ctx, clientId))
      : Promise.resolve(null);
  const policiesOf = (id: string) =>
    optional(() =>
      policiesService.list(ctx, {
        ...CONTEXT_PAGE,
        clientId: id,
        sort: { field: 'endDate', direction: 'desc' },
      }),
    );

  switch (entityType) {
    case 'CLIENT': {
      const [policies, proposals, claims, deals, coveredItems] = await Promise.all([
        policiesOf(entityId),
        optional(() =>
          proposalsService.list(ctx, {
            ...CONTEXT_PAGE,
            clientId: entityId,
            sort: { field: 'createdAt', direction: 'desc' },
          }),
        ),
        optional(() =>
          claimsService.list(ctx, {
            ...CONTEXT_PAGE,
            clientId: entityId,
            sort: { field: 'occurrenceDate', direction: 'desc' },
          }),
        ),
        optional(() =>
          crmService.listDeals(ctx, {
            ...CONTEXT_PAGE,
            clientId: entityId,
            sort: { field: 'updatedAt', direction: 'desc' },
          }),
        ),
        optional(() =>
          coveredItemsService.list(ctx, {
            ...CONTEXT_PAGE,
            clientId: entityId,
            sort: { field: 'createdAt', direction: 'desc' },
          }),
        ),
      ]);
      return {
        apolices: rows(policies),
        propostas: rows(proposals),
        sinistros: rows(claims),
        negociacoes: rows(deals),
        itensSegurados: rows(coveredItems),
      };
    }
    case 'PROPOSAL': {
      const renewalId = typeof record.renewalId === 'string' ? record.renewalId : null;
      const [cliente, renovacao] = await Promise.all([
        client(),
        renewalId ? optional(() => renewalsService.getById(ctx, renewalId)) : Promise.resolve(null),
      ]);
      return { cliente, renovacao };
    }
    case 'POLICY': {
      const [cliente, parcelas, endossos, sinistros] = await Promise.all([
        client(),
        optional(() => installmentsService.list(ctx, entityId)),
        optional(() => endorsementsService.list(ctx, { ...CONTEXT_PAGE, policyId: entityId })),
        optional(() =>
          claimsService.list(ctx, {
            ...CONTEXT_PAGE,
            policyId: entityId,
            sort: { field: 'occurrenceDate', direction: 'desc' },
          }),
        ),
      ]);
      return { cliente, parcelas, endossos: rows(endossos), sinistros: rows(sinistros) };
    }
    case 'CLAIM': {
      // O histórico de status já vem no detalhe do sinistro.
      const policyId = ref(record.policy);
      const [cliente, apolice] = await Promise.all([
        client(),
        policyId ? optional(() => policiesService.getById(ctx, policyId)) : Promise.resolve(null),
      ]);
      return { cliente, apolice };
    }
    case 'DEAL': {
      const [atividades, cliente, apolices] = await Promise.all([
        optional(() => crmService.listActivities(ctx, entityId, CONTEXT_PAGE)),
        client(),
        clientId ? policiesOf(clientId) : Promise.resolve(null),
      ]);
      return { atividades: rows(atividades), cliente, apolicesDoCliente: rows(apolices) };
    }
  }
}

/** Como o registro aparece nas notificações: nome, número ou título. */
export function recordDisplayName(record: Record<string, unknown>): string {
  for (const key of ['name', 'policyNumber', 'number', 'title', 'leadName']) {
    const value = record[key];
    if (typeof value === 'string' && value) return value;
  }
  return '';
}

const bullets = (items: string[], max: number) =>
  items
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, max)
    .map((item) => `- ${item}`)
    .join('\n');

/** Markdown exibido no card de resumo (seções vazias são omitidas). */
export function toMarkdown(output: SummaryOutput): string {
  const summary = output.summary.trim().slice(0, 1_200);
  const sections: [string, string][] = [
    ['Resumo', summary],
    ['Insights', bullets(output.insights, 6)],
    ['Pontos de atenção', bullets(output.risks, 5)],
    ['Próximos passos', bullets(output.nextActions, 5)],
  ];
  return sections
    .filter(([, body]) => body)
    .map(([title, body]) => `**${title}**\n\n${body}`)
    .join('\n\n');
}

interface UsageMetadata {
  input_tokens?: number;
  output_tokens?: number;
}

/** Gera o resumo do registro. Erros de regra (404/403) e do modelo sobem para o processor. */
export async function generateSummary(
  ctx: RequestContext,
  entityType: AiSummaryEntity,
  entityId: string,
): Promise<SummaryResult> {
  const record = await loadRecord(ctx, entityType, entityId);
  const context = await loadContext(ctx, entityType, entityId, record);

  // PLATFORM-SCOPE: nome da corretora do próprio contexto (brokerages não é modelo de tenant).
  const brokerage = await basePrisma.brokerage.findUnique({
    where: { id: ctx.brokerageId },
    select: { name: true },
  });

  const prompt = buildSummaryPrompt({
    brokerageName: brokerage?.name ?? '',
    entityLabel: AI_SUMMARY_ENTITY_LABELS[entityType],
    todayBr: formatDateBr(todayInSaoPaulo()),
    recordJson: serializeData(record, RECORD_MAX_CHARS),
    contextJson: serializeData(context, CONTEXT_MAX_CHARS),
  });

  const model = createChatModel({ maxOutputTokens: SUMMARY_MAX_OUTPUT_TOKENS });
  const structured = model.withStructuredOutput(summaryOutputSchema, {
    name: 'resumo',
    includeRaw: true,
  });
  const { raw, parsed } = await structured.invoke(
    [
      { role: 'system', content: prompt },
      { role: 'user', content: 'Gere o resumo do registro principal.' },
    ],
    { signal: AbortSignal.timeout(SUMMARY_TIMEOUT_MS) },
  );

  const usage = (raw as { usage_metadata?: UsageMetadata }).usage_metadata;
  return {
    markdown: toMarkdown(parsed),
    displayName: recordDisplayName(record),
    inputTokens: usage?.input_tokens ?? null,
    outputTokens: usage?.output_tokens ?? null,
  };
}
