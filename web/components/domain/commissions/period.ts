// Períodos de competência dos filtros de comissões e repasses. Só monta datas de calendário
// (AAAA-MM-DD em São Paulo) para a querystring; somas e saldos continuam vindo da API.
import type { SelectOption } from '@/components/ui/select';
import { todayDateOnly } from '@/lib/format';

export const PERIOD_OPTIONS: SelectOption[] = [
  { value: 'this-month', label: 'Este mês' },
  { value: 'last-month', label: 'Mês passado' },
  { value: 'last-3-months', label: 'Últimos 3 meses' },
  { value: 'this-year', label: 'Este ano' },
  { value: 'last-12-months', label: 'Últimos 12 meses' },
];

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Mês (1–12) deslocado de `months`, normalizando o ano. */
function shift(y: number, m: number, months: number): [number, number] {
  const index = y * 12 + (m - 1) + months;
  return [Math.floor(index / 12), (index % 12) + 1];
}

/** Período → `{ from, to }` inclusivos; vazio ou desconhecido → sem limite. */
export function periodRange(
  period: string,
  today: string = todayDateOnly(),
): { from?: string; to?: string } {
  const [y, m] = today.split('-').map(Number) as [number, number];
  switch (period) {
    case 'this-month':
      return { from: iso(y, m, 1), to: today };
    case 'last-month': {
      const [py, pm] = shift(y, m, -1);
      return { from: iso(py, pm, 1), to: iso(py, pm, lastDay(py, pm)) };
    }
    case 'last-3-months': {
      const [py, pm] = shift(y, m, -2);
      return { from: iso(py, pm, 1), to: today };
    }
    case 'this-year':
      return { from: iso(y, 1, 1), to: today };
    case 'last-12-months': {
      const [py, pm] = shift(y, m, -11);
      return { from: iso(py, pm, 1), to: today };
    }
    default:
      return {};
  }
}
