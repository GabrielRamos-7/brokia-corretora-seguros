// Célula da prévia de relatório (PRD, seção 8.16): a API manda dinheiro e percentual em string
// decimal, datas AAAA-MM-DD e enums pelo código (com os rótulos na coluna). Só formatação.
import type { ReportCell as Cell, ReportColumnKind } from '@brokia/shared';
import { Amount } from '@/components/domain/commissions/amount';
import { StatusBadge } from '@/components/domain/status-badge';
import { formatDateOnly, formatInt, formatPercent } from '@/lib/format';

export function ReportCell({
  value,
  kind,
  labels,
  dark,
}: {
  value: Cell | undefined;
  kind: ReportColumnKind;
  labels?: Record<string, string>;
  dark?: boolean;
}) {
  if (value === null || value === undefined || value === '') {
    return <span className={dark ? 'text-forest-300' : 'text-forest-500'}>—</span>;
  }
  switch (kind) {
    case 'money':
      return <Amount value={String(value)} dark={dark} />;
    case 'date':
      return <span className="font-mono whitespace-nowrap">{formatDateOnly(String(value))}</span>;
    case 'percent':
      return <span className="font-mono whitespace-nowrap">{formatPercent(value)}</span>;
    case 'int':
      return <span className="font-mono">{formatInt(value)}</span>;
    case 'enum':
      return <StatusBadge status={String(value)}>{labels?.[String(value)] ?? value}</StatusBadge>;
    default:
      return <>{String(value)}</>;
  }
}

/** Colunas numéricas alinham à direita. */
export function isNumericKind(kind: ReportColumnKind): boolean {
  return kind === 'money' || kind === 'percent' || kind === 'int';
}
