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
