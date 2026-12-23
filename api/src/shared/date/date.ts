// Datas de calendário (YYYY-MM-DD) sem conversão de fuso (PRD, seção 5.6).
// No banco: @db.Date; em memória: Date UTC à meia-noite.

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function isDateOnly(value: string): boolean {
  if (!DATE_ONLY.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** '2026-03-01' → Date('2026-03-01T00:00:00.000Z'). */
export function parseDateOnly(value: string): Date {
  if (!isDateOnly(value)) throw new RangeError(`Invalid date: ${value}`);
  return new Date(`${value}T00:00:00.000Z`);
}

/** Date UTC → 'YYYY-MM-DD'. */
export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Data de hoje no fuso America/Sao_Paulo, como 'YYYY-MM-DD'. */
export function todayInSaoPaulo(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Início e fim de um dia de America/Sao_Paulo como instantes (filtros de período sobre
 * timestamps, ex.: `createdAt`). UTC−3 fixo: sem horário de verão desde 2019.
 */
export const dayStartInSaoPaulo = (day: string): Date => new Date(`${day}T00:00:00.000-03:00`);
export const dayEndInSaoPaulo = (day: string): Date => new Date(`${day}T23:59:59.999-03:00`);

/** `{ gte, lte }` do período (ou `undefined` sem nenhum limite). */
export function timestampRange(
  from: string | undefined,
  to: string | undefined,
): { gte?: Date; lte?: Date } | undefined {
  if (!from && !to) return undefined;
  return {
    ...(from ? { gte: dayStartInSaoPaulo(from) } : {}),
    ...(to ? { lte: dayEndInSaoPaulo(to) } : {}),
  };
}

/** Ano corrente em America/Sao_Paulo. */
export function currentYearInSaoPaulo(now: Date = new Date()): number {
  return Number(todayInSaoPaulo(now).slice(0, 4));
}

/** Dias de `from` até `to` ('YYYY-MM-DD'); negativo quando `to` é anterior. */
export function daysBetween(from: string, to: string): number {
  return Math.round((parseDateOnly(to).getTime() - parseDateOnly(from).getTime()) / 86_400_000);
}

/** 'YYYY-MM-DD' → 'DD/MM/YYYY' (textos de notificação). */
export function formatDateBr(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

/** Soma dias a uma data 'YYYY-MM-DD'. */
export function addDays(value: string, days: number): string {
  const d = parseDateOnly(value);
  d.setUTCDate(d.getUTCDate() + days);
  return formatDateOnly(d);
}

/**
 * Soma meses a uma data 'YYYY-MM-DD'. Quando o dia não existe no mês de destino,
 * usa o último dia do mês (31/01 + 1 mês = 28/02 ou 29/02).
 */
export function addMonths(value: string, months: number): string {
  const d = parseDateOnly(value);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return formatDateOnly(d);
}
