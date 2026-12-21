// Erro da API no formato único `{ error: { code, message, details } }` (PRD, seção 5.5).
// A API responde em inglês; `toApiError` traduz a mensagem para pt-BR (lib/api-messages.ts).
import { translateApiMessage } from './api-messages';

export interface ApiFieldIssue {
  path: string;
  message: string;
}

export const GENERIC_ERROR_MESSAGE = 'Não foi possível concluir. Tente novamente.';
export const NETWORK_ERROR_MESSAGE = 'Sem conexão com o servidor. Verifique sua internet.';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details: unknown = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Problemas por campo (400 VALIDATION_ERROR), com o prefixo `body.` removido. */
  get fieldIssues(): ApiFieldIssue[] {
    if (!Array.isArray(this.details)) return [];
    return this.details
      .filter(
        (d): d is ApiFieldIssue =>
          !!d && typeof d === 'object' && typeof (d as ApiFieldIssue).path === 'string',
      )
      .map((d) => ({
        path: d.path.replace(/^(body|query|params)\.?/, ''),
        message:
          (typeof d.message === 'string' && translateApiMessage(d.message)) || 'Valor inválido.',
      }));
  }
}

/** Converte a resposta de erro (JSON da API ou do Better Auth) em ApiError. */
export async function toApiError(response: Response): Promise<ApiError> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Corpo vazio ou não-JSON (ex.: proxy reverso fora do ar).
  }
  const envelope = (payload as { error?: { code?: unknown; message?: unknown; details?: unknown } })
    ?.error;
  const code =
    typeof envelope?.code === 'string'
      ? envelope.code
      : typeof (payload as { code?: unknown })?.code === 'string'
        ? (payload as { code: string }).code
        : `HTTP_${response.status}`;
  const message =
    typeof envelope?.message === 'string'
      ? envelope.message
      : typeof (payload as { message?: unknown })?.message === 'string'
        ? (payload as { message: string }).message
        : GENERIC_ERROR_MESSAGE;
  // A API responde em inglês; o usuário vê a tradução. Texto desconhecido vira a mensagem genérica.
  return new ApiError(
    response.status,
    code,
    translateApiMessage(message) ?? GENERIC_ERROR_MESSAGE,
    envelope?.details ?? null,
  );
}

/** Mensagem exibível de qualquer erro. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof TypeError) return NETWORK_ERROR_MESSAGE;
  return GENERIC_ERROR_MESSAGE;
}
