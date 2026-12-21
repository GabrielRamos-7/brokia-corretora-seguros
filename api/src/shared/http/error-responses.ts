// Respostas de erro documentadas no OpenAPI (PRD, seções 5.5 e 5.7). As rotas declaram os erros
// próprios do recurso (409, 410, 422...) com `errorResponses`; os comuns (400, 401, 403, 404, 429)
// são acrescentados à documentação pelo plugin do Swagger (`documentResponses`).
import { z } from 'zod';

export const ERROR_DESCRIPTIONS: Record<number, string> = {
  400: 'Dados inválidos: corpo, parâmetros ou querystring fora do formato (`VALIDATION_ERROR`, com `details`).',
  401: 'Sem sessão (`UNAUTHENTICATED`).',
  403: 'Sem permissão, sem corretora ativa ou corretora suspensa (`FORBIDDEN`, `TENANT_REQUIRED`, `BROKERAGE_SUSPENDED`).',
  404: 'Registro inexistente na corretora ou fora do escopo de carteira (`NOT_FOUND`).',
  409: 'Conflito com dados existentes: duplicidade ou registro em uso (`CONFLICT`).',
  410: 'Link expirado ou já utilizado (`GONE`).',
  413: 'Arquivo maior que o limite (`PAYLOAD_TOO_LARGE`).',
  415: 'Tipo de arquivo não permitido (`UNSUPPORTED_MEDIA_TYPE`).',
  422: 'Regra de negócio violada (`BUSINESS_RULE_VIOLATION`), com mensagem específica.',
  429: 'Muitas requisições (`RATE_LIMITED`).',
};

export const SUCCESS_DESCRIPTIONS: Record<number, string> = {
  200: 'Sucesso.',
  201: 'Criado.',
  202: 'Aceito: processamento em segundo plano.',
  204: 'Sem conteúdo.',
};

const errorBody = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().nullable(),
  }),
});

/** Respostas de erro específicas da rota, para o `schema.response` (ex.: `errorResponses(409, 422)`). */
export function errorResponses<const C extends readonly (keyof typeof ERROR_DESCRIPTIONS)[]>(
  ...codes: C
): Record<C[number], typeof errorBody> {
  return Object.fromEntries(
    codes.map((code) => [code, errorBody.describe(ERROR_DESCRIPTIONS[code] ?? 'Erro.')]),
  ) as Record<C[number], typeof errorBody>;
}

/** O mesmo corpo de erro em JSON Schema, para a documentação gerada. */
export const errorJsonSchema = {
  type: 'object',
  properties: {
    error: {
      type: 'object',
      properties: {
        code: { type: 'string' },
        message: { type: 'string' },
        details: {},
      },
      required: ['code', 'message', 'details'],
    },
  },
  required: ['error'],
} as const;

/** Resposta 204 das exclusões (sem corpo). */
export const noContentResponse = { 204: z.null().describe(SUCCESS_DESCRIPTIONS[204]!) } as const;
