// Formatação só para exibição (PRD, seção 12.1): pt-BR, fuso America/Sao_Paulo.
import type { PersonType } from '@brokia/shared';
import { maskCnpj, maskCpf, maskPhone, maskZipCode } from './masks';

const TZ = 'America/Sao_Paulo';

const dateFmt = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, dateStyle: 'short' });
const dateTimeFmt = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TZ,
  dateStyle: 'short',
  timeStyle: 'short',
});
const relativeFmt = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
const moneyFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const percentFmt = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** dd/mm/aaaa */
export function formatDate(value: string | Date): string {
  return dateFmt.format(typeof value === 'string' ? new Date(value) : value);
}

/**
 * Data de calendário da API (`AAAA-MM-DD`, sem fuso) em dd/mm/aaaa. Não passa por `Date`, que
 * leria meia-noite UTC e mostraria o dia anterior em São Paulo.
 */
export function formatDateOnly(value: string | null | undefined): string {
  if (!value) return '';
  const [year, month, day] = value.slice(0, 10).split('-');
  return year && month && day ? `${day}/${month}/${year}` : value;
}

const dateOnlyFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Hoje em São Paulo como `AAAA-MM-DD` (valor inicial de campos de data). */
export function todayDateOnly(now = new Date()): string {
  return dateOnlyFmt.format(now);
}

/**
 * Soma anos a uma data `AAAA-MM-DD` (sugestão de fim de vigência no formulário; a API valida).
 * 29/02 vira 28/02 em ano não bissexto.
 */
export function addYearsDateOnly(value: string, years: number): string {
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return '';
  const lastDay = new Date(Date.UTC(y + years, m, 0)).getUTCDate();
  const day = Math.min(d, lastDay);
  return `${y + years}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Período de vigência "dd/mm/aaaa – dd/mm/aaaa". */
export function formatTerm(start: string, end: string): string {
  return `${formatDateOnly(start)} – ${formatDateOnly(end)}`;
}

/** Tamanho de arquivo: 820 B, 12,4 KB, 3,1 MB. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(value)} ${units[unit]}`;
}

/** dd/mm/aaaa hh:mm */
export function formatDateTime(value: string | Date): string {
  return dateTimeFmt.format(typeof value === 'string' ? new Date(value) : value);
}

/** "há 5 minutos", "ontem"... (cai para a data após 7 dias). */
export function formatRelative(value: string | Date, now = new Date()): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 45) return 'agora';
  if (abs < 3600) return relativeFmt.format(Math.round(seconds / 60), 'minute');
  if (abs < 86_400) return relativeFmt.format(Math.round(seconds / 3600), 'hour');
  if (abs < 7 * 86_400) return relativeFmt.format(Math.round(seconds / 86_400), 'day');
  return formatDate(date);
}

/** CNPJ com máscara (numérico ou alfanumérico). */
export function formatDocument(value: string): string {
  return maskCnpj(value);
}

/** CPF (11 caracteres) ou CNPJ (14) com máscara; o tipo, quando conhecido, decide. */
export function formatPersonDocument(value: string | null | undefined, type?: PersonType): string {
  if (!value) return '';
  const isCpf = type ? type === 'INDIVIDUAL' : value.length === 11;
  return isCpf ? maskCpf(value) : maskCnpj(value);
}

export function formatPhone(value: string | null | undefined): string {
  return value ? maskPhone(value) : '';
}

export function formatZipCode(value: string | null | undefined): string {
  return value ? maskZipCode(value) : '';
}

/** R$ 1.234,56 (a API manda valores em string decimal com ponto). */
export function formatMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  return moneyFmt.format(Number(value));
}

/** Valor com sinal explícito: "+R$ 100,00", "−R$ 50,00" ou "R$ 0,00" (diferenças de prêmio). */
export function formatSignedMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const n = Number(value);
  if (n === 0) return moneyFmt.format(0);
  return `${n > 0 ? '+' : '−'}${moneyFmt.format(Math.abs(n))}`;
}

/**
 * Valor financeiro com o sinal só quando negativo: "R$ 18,00" e "−R$ 9,00" (estornos). O valor
 * vem pronto da API; aqui só se formata.
 */
export function formatMoneyNegative(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const n = Number(value);
  return n < 0 ? `−${moneyFmt.format(Math.abs(n))}` : moneyFmt.format(n);
}

/** Soma dias a uma data `AAAA-MM-DD`. */
export function addDaysDateOnly(value: string, days: number): string {
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return '';
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** 15,5% */
export function formatPercent(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  return `${percentFmt.format(Number(value))}%`;
}

/** Iniciais para avatar ("Marina Souza" → "MS"). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase() || '?';
}

/** Primeiro nome, para saudações. */
export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

const intFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
const compactFmt = new Intl.NumberFormat('pt-BR', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const monthShortFmt = new Intl.DateTimeFormat('pt-BR', {
  month: 'short',
  year: '2-digit',
  timeZone: 'UTC',
});
const monthLongFmt = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** 1.234 */
export function formatInt(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  return intFmt.format(Number(value));
}

/** Eixos de gráfico: "R$ 1,2 mil", "R$ 3,4 mi". */
export function formatCompactMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const n = Number(value);
  return `${n < 0 ? '−' : ''}R$ ${compactFmt.format(Math.abs(n))}`;
}

function monthDate(value: string): Date | null {
  const [y, m] = value.split('-').map(Number);
  return y && m ? new Date(Date.UTC(y, m - 1, 1)) : null;
}

/** Mês `AAAA-MM` curto para eixos: "mar. de 26" → "mar/26". */
export function formatMonthShort(value: string): string {
  const date = monthDate(value);
  if (!date) return value;
  const parts = monthShortFmt.formatToParts(date);
  const month = parts.find((p) => p.type === 'month')?.value.replace('.', '') ?? '';
  const year = parts.find((p) => p.type === 'year')?.value ?? '';
  return `${month}/${year}`;
}

/** Mês `AAAA-MM` por extenso: "março de 2026". */
export function formatMonthLong(value: string): string {
  const date = monthDate(value);
  return date ? monthLongFmt.format(date) : value;
}
