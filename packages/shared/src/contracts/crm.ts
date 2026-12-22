// Contratos do módulo crm (PRD, seções 8.13 e 9.14): etapas do funil (um por corretora, D-86),
// negociações e atividades. A negociação não tem coluna de status: é o `kind` da etapa (D-91).
import { z } from 'zod';
import { aiSummaryResponseSchema } from './clients.js';
import {
  hasSomeField,
  optionalDateOnlySchema,
  optionalEmailSchema,
  optionalNotesSchema,
  optionalPhoneSchema,
  optionalText,
  dateOnlySchema,
} from './common.js';
import { moneyStringSchema } from './coverages.js';
import { proposalStatusSchema } from './proposals.js';

// ---------- Etapas ----------

export const STAGE_KINDS = ['OPEN', 'WON', 'LOST'] as const;
export const stageKindSchema = z.enum(STAGE_KINDS);
export type StageKind = z.infer<typeof stageKindSchema>;

/** O status da negociação é o tipo da etapa em que ela está. */
export type DealStatus = StageKind;
export const dealStatusSchema = stageKindSchema;

export const DEAL_STATUS_LABELS: Record<DealStatus, string> = {
  OPEN: 'Aberta',
  WON: 'Ganha',
  LOST: 'Perdida',
};

export const STAGE_KIND_LABELS: Record<StageKind, string> = {
  OPEN: 'Em andamento',
  WON: 'Ganho',
  LOST: 'Perdido',
};

/** Allowlist de cores de etapa: tokens do design system (seção 8.13). Outro valor → 400. */
export const STAGE_COLORS = [
  'forest-300',
  'forest-400',
  'forest-500',
  'forest-600',
  'forest-700',
  'forest-900',
  'emerald-400',
  'emerald-500',
  'emerald-600',
  'emerald-700',
] as const;
export const stageColorSchema = z.enum(STAGE_COLORS, {
  error: `Choose one of the colors: ${STAGE_COLORS.join(', ')}.`,
});
export type StageColor = z.infer<typeof stageColorSchema>;

/** Máximo de etapas no funil da corretora. */
export const MAX_PIPELINE_STAGES = 12;

const stageNameSchema = z.string().trim().min(1).max(40);

export const stageCreateBodySchema = z
  .object({ name: stageNameSchema, color: stageColorSchema })
  .strict();
export type StageCreateBody = z.infer<typeof stageCreateBodySchema>;

export const stageUpdateBodySchema = z
  .object({ name: stageNameSchema.optional(), color: stageColorSchema.optional() })
  .strict()
  .refine(hasSomeField, { message: 'Provide at least one field to change.' });
export type StageUpdateBody = z.infer<typeof stageUpdateBodySchema>;

/** Todas as etapas da corretora, na nova ordem. */
export const stageReorderBodySchema = z
  .object({
    stageIds: z
      .array(z.uuid())
      .min(1)
      .max(MAX_PIPELINE_STAGES)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'The same stage was provided more than once.',
      }),
  })
  .strict();
export type StageReorderBody = z.infer<typeof stageReorderBodySchema>;

/** Destino das negociações da etapa excluída (obrigatório quando ela tem negociações). */
export const stageDeleteQuerySchema = z.object({ targetStageId: z.uuid().optional() });
export type StageDeleteQuery = z.infer<typeof stageDeleteQuerySchema>;

export const stageResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  color: stageColorSchema,
  kind: stageKindSchema,
  position: z.number().int(),
  /** Negociações na etapa visíveis para quem consulta (escopo de carteira). */
  dealsCount: z.number().int(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type StageResponse = z.infer<typeof stageResponseSchema>;

export const pipelineResponseSchema = z.object({ stages: z.array(stageResponseSchema) });
export type PipelineResponse = z.infer<typeof pipelineResponseSchema>;

// ---------- Negociações: entradas ----------

const dealFields = {
  title: z.string().trim().min(1).max(160),
  clientId: z.uuid().nullable().optional(),
  leadName: optionalText(120),
  leadEmail: optionalEmailSchema,
  leadPhone: optionalPhoneSchema,
  lineId: z.uuid().nullable().optional(),
  insurerId: z.uuid().nullable().optional(),
  expectedPremium: moneyStringSchema.nullable().optional(),
  expectedCloseDate: optionalDateOnlySchema,
  /** Responsável; padrão = usuário atual. */
  ownerUserId: z.string().min(1).max(64).nullable().optional(),
  agentId: z.uuid().nullable().optional(),
  producerId: z.uuid().nullable().optional(),
  notes: optionalNotesSchema,
};

/** `clientId` ou `leadName` (quem ainda não é cliente). Sem `stageId`: primeira etapa aberta. */
export const dealCreateBodySchema = z
  .object({ ...dealFields, stageId: z.uuid().optional() })
  .strict()
  .refine((body) => !!body.clientId || !!body.leadName, {
    message: 'Provide the client or the lead name.',
    path: ['leadName'],
  });
export type DealCreateBody = z.infer<typeof dealCreateBodySchema>;

/** Sem `stageId` nem `position`: a etapa muda só por `PATCH /crm/deals/:id/move`. */
export const dealUpdateBodySchema = z
  .object({ ...dealFields, title: dealFields.title.optional() })
  .strict()
  .refine(hasSomeField, { message: 'Provide at least one field to change.' });
export type DealUpdateBody = z.infer<typeof dealUpdateBodySchema>;

/**
 * Mover ou reordenar. `previousDealId` é o card imediatamente acima na nova posição (`null` =
 * topo). `lostReason` só vale para destino `LOST`.
 */
export const dealMoveBodySchema = z
  .object({
    stageId: z.uuid(),
    previousDealId: z.uuid().nullable(),
    lostReason: optionalText(500),
  })
  .strict();
export type DealMoveBody = z.infer<typeof dealMoveBodySchema>;

// ---------- Negociações: listagem e quadro ----------

export const DEAL_SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'expectedCloseDate',
  'expectedPremium',
  'title',
] as const;

const searchSchema = z.string().trim().min(1).max(100).optional();

export const dealsFilterSchema = z.object({
  q: searchSchema,
  stageId: z.uuid().optional(),
  status: dealStatusSchema.optional(),
  clientId: z.uuid().optional(),
  producerId: z.uuid().optional(),
  ownerUserId: z.string().min(1).max(64).optional(),
  expectedCloseFrom: dateOnlySchema.optional(),
  expectedCloseTo: dateOnlySchema.optional(),
});
export type DealsFilter = z.infer<typeof dealsFilterSchema>;

export const DEFAULT_BOARD_LIMIT = 50;
export const MAX_BOARD_LIMIT = 200;

export const boardQuerySchema = z.object({
  q: searchSchema,
  producerId: z.uuid().optional(),
  ownerUserId: z.string().min(1).max(64).optional(),
  limitPerStage: z.coerce.number().int().min(1).max(MAX_BOARD_LIMIT).default(DEFAULT_BOARD_LIMIT),
});
export type BoardQuery = z.infer<typeof boardQuerySchema>;

// ---------- Negociações: respostas ----------

const refSchema = z.object({ id: z.uuid(), name: z.string() });
const userRefSchema = z.object({ id: z.string(), name: z.string() });

/** Card do quadro (Kanban). */
export const dealCardSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  stageId: z.uuid(),
  position: z.number().int(),
  status: dealStatusSchema,
  client: refSchema.nullable(),
  leadName: z.string().nullable(),
  line: refSchema.nullable(),
  insurer: refSchema.nullable(),
  expectedPremium: z.string().nullable(),
  expectedCloseDate: z.iso.date().nullable(),
  owner: userRefSchema.nullable(),
  agent: refSchema.nullable(),
  producer: refSchema.nullable(),
  /** Tarefas sem conclusão. */
  openTasksCount: z.number().int(),
  hasProposal: z.boolean(),
  updatedAt: z.iso.datetime(),
});
export type DealCard = z.infer<typeof dealCardSchema>;

export const dealStageRefSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  color: stageColorSchema,
  kind: stageKindSchema,
});

/** Linha da grade de negociações. */
export const dealListItemSchema = dealCardSchema.extend({
  stage: dealStageRefSchema,
  wonAt: z.iso.datetime().nullable(),
  lostAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export type DealListItem = z.infer<typeof dealListItemSchema>;

export const boardResponseSchema = z.object({
  stages: z.array(
    z.object({
      stage: stageResponseSchema,
      /** Primeiros `limitPerStage` cards, na ordem da coluna. */
      deals: z.array(dealCardSchema),
      /** Negociações da coluna com os filtros (pode passar de `deals.length`). */
      total: z.number().int(),
      /** Soma de `expectedPremium` da coluna com os filtros. */
      totalExpectedPremium: z.string(),
    }),
  ),
});
export type BoardResponse = z.infer<typeof boardResponseSchema>;

// ---------- Atividades ----------

export const DEAL_ACTIVITY_TYPES = ['NOTE', 'CALL', 'EMAIL', 'MEETING', 'TASK'] as const;
export const dealActivityTypeSchema = z.enum(DEAL_ACTIVITY_TYPES);
export type DealActivityType = z.infer<typeof dealActivityTypeSchema>;

export const DEAL_ACTIVITY_TYPE_LABELS: Record<DealActivityType, string> = {
  NOTE: 'Nota',
  CALL: 'Ligação',
  EMAIL: 'E-mail',
  MEETING: 'Reunião',
  TASK: 'Tarefa',
};

const activityContentSchema = z.string().trim().min(1).max(5000);
const optionalDateTimeSchema = z.iso.datetime({ offset: true }).nullable().optional();

export const activityCreateBodySchema = z
  .object({
    type: dealActivityTypeSchema,
    content: activityContentSchema,
    dueAt: optionalDateTimeSchema,
  })
  .strict();
export type ActivityCreateBody = z.infer<typeof activityCreateBodySchema>;

/** `completed: true` conclui (grava `completedAt`); `false` reabre. */
export const activityUpdateBodySchema = z
  .object({
    content: activityContentSchema.optional(),
    dueAt: optionalDateTimeSchema,
    completed: z.boolean().optional(),
  })
  .strict()
  .refine(hasSomeField, { message: 'Provide at least one field to change.' });
export type ActivityUpdateBody = z.infer<typeof activityUpdateBodySchema>;

export const activityResponseSchema = z.object({
  id: z.uuid(),
  dealId: z.uuid(),
  type: dealActivityTypeSchema,
  content: z.string(),
  dueAt: z.iso.datetime().nullable(),
  completedAt: z.iso.datetime().nullable(),
  user: userRefSchema.nullable(),
  /** Quem consulta pode editar (autor ou papel com escopo `all`). */
  canEdit: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type ActivityResponse = z.infer<typeof activityResponseSchema>;

/** Detalhe da negociação. */
export const dealResponseSchema = dealListItemSchema.extend({
  leadEmail: z.string().nullable(),
  leadPhone: z.string().nullable(),
  lostReason: z.string().nullable(),
  notes: z.string().nullable(),
  proposal: z.object({ id: z.uuid(), number: z.string(), status: proposalStatusSchema }).nullable(),
  /** Últimas atividades (até 5); a lista completa fica em `/crm/deals/:id/activities`. */
  recentActivities: z.array(activityResponseSchema),
  aiSummary: aiSummaryResponseSchema.nullable(),
  createdById: z.string().nullable(),
});
export type DealResponse = z.infer<typeof dealResponseSchema>;
