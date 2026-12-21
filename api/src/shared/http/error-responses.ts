// Respostas de erro documentadas no OpenAPI (PRD, seções 5.5 e 5.7). As rotas declaram os erros
// próprios do recurso (409, 410, 422...) com `errorResponses`; os comuns (400, 401, 403, 404, 429)
// são acrescentados à documentação pelo plugin do Swagger (`documentResponses`).
import { z } from 'zod';

export const ERROR_DESCRIPTIONS: Record<number, string> = {
  400: 'Invalid data: body, params or querystring in the wrong format (`VALIDATION_ERROR`, with `details`).',
  401: 'No session (`UNAUTHENTICATED`).',
  403: 'No permission, no active brokerage or suspended brokerage (`FORBIDDEN`, `TENANT_REQUIRED`, `BROKERAGE_SUSPENDED`).',
  404: 'Record does not exist in the brokerage or is outside the portfolio scope (`NOT_FOUND`).',
  409: 'Conflict with existing data: duplicate or record in use (`CONFLICT`).',
  410: 'Link expired or already used (`GONE`).',
  413: 'File larger than the limit (`PAYLOAD_TOO_LARGE`).',
  415: 'File type not allowed (`UNSUPPORTED_MEDIA_TYPE`).',
  422: 'Business rule violated (`BUSINESS_RULE_VIOLATION`), with a specific message.',
  429: 'Too many requests (`RATE_LIMITED`).',
};

export const SUCCESS_DESCRIPTIONS: Record<number, string> = {
  200: 'Success.',
  201: 'Created.',
  202: 'Accepted: processing in the background.',
  204: 'No content.',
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
    codes.map((code) => [code, errorBody.describe(ERROR_DESCRIPTIONS[code] ?? 'Error.')]),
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
