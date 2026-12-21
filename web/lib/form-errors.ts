// Erros 400/409/422 da API exibidos nos campos (PRD, seção 12.1: `details.path`).
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from './api-error';

/**
 * Aplica os problemas por campo do erro ao formulário. Devolve `true` se algum campo recebeu
 * mensagem (o chamador mostra toast só quando nenhum campo foi marcado).
 */
export function applyFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  knownFields: readonly string[],
): boolean {
  if (!(error instanceof ApiError)) return false;
  let applied = false;
  for (const issue of error.fieldIssues) {
    if (!knownFields.includes(issue.path)) continue;
    setError(
      issue.path as Path<T>,
      { type: 'server', message: issue.message },
      {
        shouldFocus: !applied,
      },
    );
    applied = true;
  }
  return applied;
}
