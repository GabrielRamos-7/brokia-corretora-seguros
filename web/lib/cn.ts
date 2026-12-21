/** Junta classes condicionais (sem dependência extra; os componentes evitam classes conflitantes). */
export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ');
}
