// Erros 400/409/422 da API exibidos nos campos (PRD, seção 12.1: `details.path`).
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { toast } from '@/components/ui/toast';
import { ApiError, errorMessage } from './api-error';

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

/**
 * 409 e 422 não trazem `details`: a mensagem fixa da API (PRD, seção 8) indica o campo.
 * Cada regra liga um status (e, opcionalmente, um trecho da mensagem) a um campo do formulário.
 */
export interface FieldErrorRule {
  status: 409 | 422;
  /** Sem `match`, vale para qualquer mensagem com esse status. */
  match?: RegExp;
  field: string;
}

/**
 * Trata o erro de um formulário: campos de `details` (400), regras de 409/422 ou, sem campo
 * correspondente, um toast com a mensagem da API.
 */
export function handleFormError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  knownFields: readonly string[],
  rules: readonly FieldErrorRule[] = [],
): void {
  if (applyFieldErrors(error, setError, knownFields)) return;
  if (error instanceof ApiError) {
    const rule = rules.find(
      (r) =>
        r.status === error.status &&
        (!r.match || r.match.test(error.message)) &&
        knownFields.includes(r.field),
    );
    if (rule) {
      setError(
        rule.field as Path<T>,
        { type: 'server', message: error.message },
        { shouldFocus: true },
      );
      return;
    }
  }
  toast.error(errorMessage(error));
}
