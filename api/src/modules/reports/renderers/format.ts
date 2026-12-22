// Formatação dos valores das células para CSV e PDF (PRD, seção 8.16). A prévia JSON devolve os
// valores crus; só os arquivos exportados são formatados em pt-BR.
import type { ReportCell, ReportColumnKind } from '@brokia/shared';

interface FormattableColumn {
  kind: ReportColumnKind;
  labels?: Record<string, string>;
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const decimal2 = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const integer = new Intl.NumberFormat('pt-BR');

/** 'AAAA-MM-DD' → 'dd/mm/aaaa'. */
export function dateBr(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

/** Decimal com vírgula e sem separador de milhar ("1234,56"), como o Excel pt-BR lê no CSV. */
function csvDecimal(value: string | number): string {
  return Number(value).toFixed(2).replace('.', ',');
}

/** Planilhas executam células que começam com = + - @ (CSV injection): prefixa com apóstrofo. */
function csvSafeText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

export function csvCell(value: ReportCell, column: FormattableColumn): string {
  if (value === null || value === '') return '';
  switch (column.kind) {
    case 'money':
    case 'percent':
      return csvDecimal(value);
    case 'date':
      return dateBr(String(value));
    case 'int':
      return String(value);
    case 'enum':
      return column.labels?.[String(value)] ?? String(value);
    case 'text':
      return csvSafeText(String(value));
  }
}

export function pdfCell(value: ReportCell, column: FormattableColumn): string {
  if (value === null || value === '') return '—';
  switch (column.kind) {
    case 'money':
      return brl.format(Number(value));
    case 'percent':
      return `${decimal2.format(Number(value))}%`;
    case 'date':
      return dateBr(String(value));
    case 'int':
      return integer.format(Number(value));
    case 'enum':
      return column.labels?.[String(value)] ?? String(value);
    case 'text':
      return String(value);
  }
}

/** Colunas numéricas são alinhadas à direita. */
export function isNumeric(kind: ReportColumnKind): boolean {
  return kind === 'money' || kind === 'percent' || kind === 'int';
}
