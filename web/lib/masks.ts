// Máscaras de digitação (PRD, seção 12.5). Só formatam o que a pessoa vê: o valor enviado à API é
// sempre o "cru" (dígitos, string decimal com ponto). Nenhuma regra de negócio aqui.

/** Só os dígitos. */
export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

/** CPF: 000.000.000-00 */
export function maskCpf(raw: string): string {
  const d = onlyDigits(raw).slice(0, 11);
  let out = d.slice(0, 3);
  if (d.length > 3) out += `.${d.slice(3, 6)}`;
  if (d.length > 6) out += `.${d.slice(6, 9)}`;
  if (d.length > 9) out += `-${d.slice(9, 11)}`;
  return out;
}

/**
 * CNPJ numérico ou alfanumérico: os 12 primeiros caracteres aceitam [0-9A-Z] e os 2 últimos
 * (dígitos verificadores) são sempre números. 00.000.000/0000-00
 */
export function maskCnpj(raw: string): string {
  const chars = raw.toUpperCase().replace(/[^0-9A-Z]/g, '');
  let clean = '';
  for (const ch of chars) {
    if (clean.length >= 14) break;
    if (clean.length >= 12 && !/\d/.test(ch)) continue;
    clean += ch;
  }
  let out = clean.slice(0, 2);
  if (clean.length > 2) out += `.${clean.slice(2, 5)}`;
  if (clean.length > 5) out += `.${clean.slice(5, 8)}`;
  if (clean.length > 8) out += `/${clean.slice(8, 12)}`;
  if (clean.length > 12) out += `-${clean.slice(12, 14)}`;
  return out;
}

/** Telefone: (11) 3333-4444 ou (11) 93333-4444; acima de 11 dígitos (com DDI) fica sem máscara. */
export function maskPhone(raw: string): string {
  const d = onlyDigits(raw).slice(0, 13);
  if (d.length > 11) return d;
  if (d.length <= 2) return d.length ? `(${d}` : '';
  const ddd = d.slice(0, 2);
  const rest = d.slice(2);
  if (rest.length <= 4) return `(${ddd}) ${rest}`;
  const split = rest.length > 8 ? 5 : 4;
  return `(${ddd}) ${rest.slice(0, split)}-${rest.slice(split)}`;
}

/** CEP: 00000-000 */
export function maskZipCode(raw: string): string {
  const d = onlyDigits(raw).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/** Placa: maiúsculas, sem espaços; aceita o hífen da placa antiga. */
export function maskPlate(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 8);
}

const groupThousands = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/**
 * Valor decimal digitado em pt-BR. Os dígitos entram da direita para a esquerda com
 * `decimals` casas fixas ("123456" → "1.234,56"). Devolve a exibição e o valor com ponto.
 */
export function maskDecimal(
  raw: string,
  decimals = 2,
  maxIntegerDigits = 12,
): { display: string; value: string } {
  const digits = onlyDigits(raw).replace(/^0+(?=\d)/, '');
  if (!digits) return { display: '', value: '' };
  const padded = digits.padStart(decimals + 1, '0');
  let integer = padded.slice(0, padded.length - decimals).replace(/^0+(?=\d)/, '');
  if (integer.length > maxIntegerDigits) integer = integer.slice(0, maxIntegerDigits);
  const fraction = padded.slice(padded.length - decimals);
  return {
    display: decimals > 0 ? `${groupThousands(integer)},${fraction}` : groupThousands(integer),
    value: decimals > 0 ? `${integer}.${fraction}` : integer,
  };
}

/** Exibição pt-BR de uma string decimal da API ("1234.5" → "1.234,50"). */
export function decimalToDisplay(value: string | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || value === '') return '';
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  return maskDecimal(number.toFixed(decimals).replace('.', ''), decimals).display;
}
