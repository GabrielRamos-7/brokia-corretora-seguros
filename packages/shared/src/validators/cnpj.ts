// CNPJ numérico e alfanumérico (PRD, seção 8.1). Desde julho/2026 a Receita emite CNPJs com os
// 12 primeiros caracteres em [0-9A-Z]; os 2 últimos continuam sendo dígitos verificadores.
// Cálculo: valor de cada caractere = charCode − 48 ('0'..'9' → 0..9, 'A'..'Z' → 17..42),
// pesos 2..9 da direita para a esquerda, módulo 11 (resto < 2 → 0; senão 11 − resto).

/** Remove a máscara (pontos, barra, hífen e espaços) e converte para maiúsculas. Não valida. */
export function normalizeCnpj(value: string): string {
  return value.replace(/[\s./-]/g, '').toUpperCase();
}

function checkDigit(chars: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = chars.length - 1; i >= 0; i -= 1) {
    sum += (chars.charCodeAt(i) - 48) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

/** CNPJ válido, numérico ou alfanumérico (aceita com ou sem máscara, minúsculas incluídas). */
export function isValidCnpj(value: string): boolean {
  const cnpj = normalizeCnpj(value);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(cnpj) || /^(.)\1{13}$/.test(cnpj)) return false;
  const base = cnpj.slice(0, 12);
  const first = checkDigit(base);
  const second = checkDigit(base + String(first));
  return cnpj.endsWith(`${first}${second}`);
}

/** Máscara para exibição: 12.ABC.345/01DE-35. */
export function formatCnpj(value: string): string {
  const c = normalizeCnpj(value);
  if (c.length !== 14) return value;
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`;
}
