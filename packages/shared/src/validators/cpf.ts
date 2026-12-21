// CPF (PRD, seção 8.3): 11 dígitos com 2 dígitos verificadores. Gravado sem máscara.

/** Remove a máscara (pontos, hífen e espaços). Não valida. */
export function normalizeCpf(value: string): string {
  return value.replace(/[\s.-]/g, '');
}

function checkDigit(digits: readonly number[], firstWeight: number): number {
  const sum = digits.reduce((acc, digit, index) => acc + digit * (firstWeight - index), 0);
  const rest = (sum * 10) % 11;
  return rest === 10 ? 0 : rest;
}

/** CPF válido (aceita com ou sem máscara). Sequências repetidas (111.111.111-11) são inválidas. */
export function isValidCpf(value: string): boolean {
  const cpf = normalizeCpf(value);
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const digits = [...cpf].map(Number);
  const first = checkDigit(digits.slice(0, 9), 10);
  const second = checkDigit(digits.slice(0, 10), 11);
  return first === digits[9] && second === digits[10];
}
