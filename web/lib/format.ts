// Formatação só para exibição (PRD, seção 12.1): pt-BR, fuso America/Sao_Paulo.
import { formatCnpj } from '@brokia/shared';

const TZ = 'America/Sao_Paulo';

const dateFmt = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, dateStyle: 'short' });
const dateTimeFmt = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TZ,
  dateStyle: 'short',
  timeStyle: 'short',
});
const relativeFmt = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });

/** dd/mm/aaaa */
export function formatDate(value: string | Date): string {
  return dateFmt.format(typeof value === 'string' ? new Date(value) : value);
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
  return formatCnpj(value);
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
