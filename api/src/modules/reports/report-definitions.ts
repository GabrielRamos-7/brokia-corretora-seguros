// Definição dos 6 relatórios (PRD, seções 8.12.4 e 8.16): permissão, colunas (com largura relativa no
// PDF e rótulos dos enums), filtros do catálogo e filtros padrão. Sem SQL (ver reports.repository.ts).
import {
  CLAIM_STATUS_LABELS,
  COMMISSION_KIND_LABELS,
  COMMISSION_STATUS_LABELS,
  PARTNER_KIND_LABELS,
  RENEWAL_STATUS_LABELS,
  REPORT_FORMATS,
  REPORT_TYPE_LABELS,
  SPLIT_STATUS_LABELS,
  type Action,
  type ReportCatalogItem,
  type ReportColumn,
  type ReportFilterDescriptor,
  type ReportFiltersByType,
  type ReportType,
} from '@brokia/shared';
import type { PortfolioScope } from '../../shared/auth/portfolio-scope.js';

export interface ColumnDef extends ReportColumn {
  /** Largura relativa da coluna no PDF. */
  width: number;
  /** Rótulos pt-BR dos códigos (colunas `enum`). */
  labels?: Record<string, string>;
}

type FilterDef = ReportFilterDescriptor & {
  /** Só aparece no catálogo para o escopo "toda a corretora" (filtros de parceiro). */
  allScopeOnly?: boolean;
};

export interface ReportDefinition<T extends ReportType = ReportType> {
  type: T;
  description: string;
  /** Ação de `report` exigida (seção 2.3). */
  action: Action<'report'>;
  columns: ColumnDef[];
  filters: FilterDef[];
  /** Filtros efetivos: aplica os padrões do servidor (datas relativas a hoje). */
  withDefaults: (filters: ReportFiltersByType[T], today: string) => ReportFiltersByType[T];
  /** Nome do arquivo sem extensão, ex.: relatorio-carteira. */
  fileSlug: string;
}

const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

const text = (key: string, label: string, width = 2): ColumnDef => ({
  key,
  label,
  kind: 'text',
  width,
});
const date = (key: string, label: string): ColumnDef => ({ key, label, kind: 'date', width: 1.1 });
const money = (key: string, label: string): ColumnDef => ({
  key,
  label,
  kind: 'money',
  width: 1.3,
});
const percent = (key: string, label: string): ColumnDef => ({
  key,
  label,
  kind: 'percent',
  width: 0.8,
});
const enumCol = (key: string, label: string, labels: Record<string, string>): ColumnDef => ({
  key,
  label,
  kind: 'enum',
  width: 1.2,
  labels,
});

const f = {
  date: (key: string, label: string): FilterDef => ({ key, label, kind: 'date' }),
  insurer: { key: 'insurerId', label: 'Seguradora', kind: 'insurer' } as FilterDef,
  line: { key: 'lineId', label: 'Ramo', kind: 'line' } as FilterDef,
  producer: {
    key: 'producerId',
    label: 'Produtor',
    kind: 'producer',
    allScopeOnly: true,
  } as FilterDef,
  agent: { key: 'agentId', label: 'Agente', kind: 'agent', allScopeOnly: true } as FilterDef,
  enum: (key: string, label: string, labels: Record<string, string>): FilterDef => ({
    key,
    label,
    kind: 'enum',
    options: options(labels),
  }),
};

const keep = <T>(filters: T): T => filters;

export const REPORT_DEFINITIONS: { [T in ReportType]: ReportDefinition<T> } = {
  PORTFOLIO: {
    type: 'PORTFOLIO',
    description:
      'Apólices vigentes na data de referência, com prêmio líquido vigente e prêmio total.',
    action: 'portfolio',
    fileSlug: 'relatorio-carteira',
    columns: [
      text('policyNumber', 'Apólice', 1.4),
      text('client', 'Cliente', 2.4),
      text('insurer', 'Seguradora', 1.6),
      text('line', 'Ramo', 1.3),
      text('producer', 'Produtor', 1.6),
      date('startDate', 'Início'),
      date('endDate', 'Fim'),
      { ...money('currentNetPremium', 'Prêmio líquido vigente'), width: 1.8 },
      money('totalPremium', 'Prêmio total'),
    ],
    filters: [
      f.date('referenceDate', 'Data de referência'),
      f.insurer,
      f.line,
      f.producer,
      f.agent,
    ],
    withDefaults: (filters, today) => ({
      ...filters,
      referenceDate: filters.referenceDate ?? today,
    }),
  },
  PRODUCTION: {
    type: 'PRODUCTION',
    description:
      'Apólices emitidas no período, com totais por mês, seguradora e produtor, e as propostas criadas.',
    action: 'portfolio',
    fileSlug: 'relatorio-producao',
    columns: [
      date('issueDate', 'Emissão'),
      text('policyNumber', 'Apólice', 1.4),
      text('client', 'Cliente', 2.4),
      text('insurer', 'Seguradora', 1.6),
      text('line', 'Ramo', 1.3),
      text('producer', 'Produtor', 1.6),
      money('netPremium', 'Prêmio líquido'),
      money('totalPremium', 'Prêmio total'),
    ],
    filters: [f.date('from', 'De'), f.date('to', 'Até'), f.insurer, f.line, f.producer],
    withDefaults: (filters, today) => ({
      ...filters,
      from:
        filters.from ?? (filters.to && filters.to < today ? filters.to : today).slice(0, 8) + '01',
      to: filters.to ?? today,
    }),
  },
  RENEWALS: {
    type: 'RENEWALS',
    description: 'Renovações por vencimento, com a apólice anterior, o status e o responsável.',
    action: 'portfolio',
    fileSlug: 'relatorio-renovacoes',
    columns: [
      date('dueDate', 'Vencimento'),
      text('policyNumber', 'Apólice', 1.4),
      text('client', 'Cliente', 2.4),
      text('insurer', 'Seguradora', 1.6),
      text('line', 'Ramo', 1.3),
      enumCol('status', 'Status', RENEWAL_STATUS_LABELS),
      text('assignedTo', 'Responsável', 1.6),
    ],
    filters: [
      f.date('dueFrom', 'Vencimento de'),
      f.date('dueTo', 'Vencimento até'),
      f.enum('status', 'Status', RENEWAL_STATUS_LABELS),
    ],
    withDefaults: keep,
  },
  CLAIMS: {
    type: 'CLAIMS',
    description: 'Sinistros por data de ocorrência, com o item, o status e os valores.',
    action: 'portfolio',
    fileSlug: 'relatorio-sinistros',
    columns: [
      text('number', 'Sinistro', 1.4),
      text('policyNumber', 'Apólice', 1.3),
      text('client', 'Cliente', 2),
      text('item', 'Item', 2),
      date('occurrenceDate', 'Ocorrência'),
      date('reportedDate', 'Comunicação'),
      enumCol('status', 'Status', CLAIM_STATUS_LABELS),
      money('claimedAmount', 'Reclamado'),
      money('approvedAmount', 'Aprovado'),
      money('paidAmount', 'Pago'),
    ],
    filters: [
      f.date('occurrenceFrom', 'Ocorrência de'),
      f.date('occurrenceTo', 'Ocorrência até'),
      f.enum('status', 'Status', CLAIM_STATUS_LABELS),
      f.insurer,
    ],
    withDefaults: keep,
  },
  COMMISSIONS: {
    type: 'COMMISSIONS',
    description:
      'Comissões por competência. Totais: recebido, a receber, estornos, líquido e previsto (parcelas em aberto).',
    action: 'commissions',
    fileSlug: 'relatorio-comissoes',
    columns: [
      date('competenceDate', 'Competência'),
      text('policyNumber', 'Apólice', 1.3),
      text('client', 'Cliente', 2),
      text('insurer', 'Seguradora', 1.5),
      text('line', 'Ramo', 1.2),
      enumCol('kind', 'Tipo', COMMISSION_KIND_LABELS),
      money('baseAmount', 'Base'),
      percent('ratePercent', 'Taxa'),
      money('amount', 'Valor'),
      enumCol('status', 'Status', COMMISSION_STATUS_LABELS),
      date('settledAt', 'Liquidação'),
    ],
    filters: [
      f.date('competenceFrom', 'Competência de'),
      f.date('competenceTo', 'Competência até'),
      f.insurer,
      f.line,
      f.enum('status', 'Status', COMMISSION_STATUS_LABELS),
      f.enum('kind', 'Tipo', COMMISSION_KIND_LABELS),
      f.producer,
      f.agent,
    ],
    withDefaults: keep,
  },
  SPLITS: {
    type: 'SPLITS',
    description:
      'Repasses por beneficiário. Totais: pago, a pagar (comissão já liquidada), aguardando a seguradora e estornos a descontar.',
    action: 'splits',
    fileSlug: 'relatorio-repasses',
    columns: [
      text('beneficiary', 'Beneficiário', 2),
      enumCol('partnerKind', 'Tipo de beneficiário', PARTNER_KIND_LABELS),
      text('policyNumber', 'Apólice', 1.3),
      date('competenceDate', 'Competência'),
      enumCol('kind', 'Tipo', COMMISSION_KIND_LABELS),
      percent('sharePercent', 'Percentual'),
      money('amount', 'Valor'),
      enumCol('commissionStatus', 'Comissão', COMMISSION_STATUS_LABELS),
      enumCol('status', 'Status', SPLIT_STATUS_LABELS),
      date('paidAt', 'Pagamento'),
    ],
    filters: [
      f.date('from', 'Competência de'),
      f.date('to', 'Competência até'),
      { key: 'partnerId', label: 'Beneficiário', kind: 'partner', allScopeOnly: true },
      { ...f.enum('partnerKind', 'Tipo de beneficiário', PARTNER_KIND_LABELS), allScopeOnly: true },
      f.enum('status', 'Status', SPLIT_STATUS_LABELS),
    ],
    withDefaults: keep,
  },
};

export function getDefinition<T extends ReportType>(type: T): ReportDefinition<T> {
  return REPORT_DEFINITIONS[type];
}

/** Item do catálogo para o escopo do usuário. */
export function toCatalogItem(
  def: Pick<ReportDefinition, 'type' | 'description' | 'columns' | 'filters'>,
  scope: PortfolioScope,
): ReportCatalogItem {
  return {
    type: def.type,
    label: REPORT_TYPE_LABELS[def.type],
    description: def.description,
    formats: [...REPORT_FORMATS],
    filters: def.filters
      .filter((filter) => scope.kind === 'all' || !filter.allScopeOnly)
      .map(({ key, label, kind, options }) => ({
        key,
        label,
        kind,
        ...(options ? { options } : {}),
      })),
    columns: def.columns.map(toColumn),
  };
}

/** Coluna pública (sem a largura do PDF), com os rótulos dos enums. */
export function toColumn({ key, label, kind, labels }: ColumnDef): ReportColumn {
  return { key, label, kind, ...(labels ? { labels } : {}) };
}
