// Erros de domínio (PRD, seção 5.5). Sem dependência do Fastify: o error handler HTTP os converte.

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_HOST'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'TENANT_REQUIRED'
  | 'BROKERAGE_SUSPENDED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'GONE'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'BUSINESS_RULE_VIOLATION'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly details: unknown;

  constructor(statusCode: number, code: ErrorCode, message: string, details: unknown = null) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export class RequestValidationError extends AppError {
  constructor(details: unknown = null, message = 'Dados inválidos.') {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}

export class InvalidHostError extends AppError {
  constructor() {
    super(400, 'INVALID_HOST', 'Host não permitido.');
  }
}

export class UnauthenticatedError extends AppError {
  constructor(message = 'Faça login para continuar.') {
    super(401, 'UNAUTHENTICATED', message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Você não tem permissão para esta ação.') {
    super(403, 'FORBIDDEN', message);
  }
}

export class TenantRequiredError extends AppError {
  constructor() {
    super(403, 'TENANT_REQUIRED', 'Selecione uma corretora para continuar.');
  }
}

export class BrokerageSuspendedError extends AppError {
  constructor() {
    super(403, 'BROKERAGE_SUSPENDED', 'Esta corretora está suspensa. Contate o suporte.');
  }
}

export class NotFoundError extends AppError {
  /** Ex.: new NotFoundError('Proposta não encontrada.') */
  constructor(message = 'Registro não encontrado.') {
    super(404, 'NOT_FOUND', message);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details: unknown = null) {
    super(409, 'CONFLICT', message, details);
  }
}

export class GoneError extends AppError {
  constructor(message = 'Este link expirou.') {
    super(410, 'GONE', message);
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = 'Arquivo maior que o limite de 20 MB.') {
    super(413, 'PAYLOAD_TOO_LARGE', message);
  }
}

export class UnsupportedMediaTypeError extends AppError {
  constructor(message = 'Tipo de arquivo não permitido.') {
    super(415, 'UNSUPPORTED_MEDIA_TYPE', message);
  }
}

/** Violação de regra de negócio (422). */
export class ValidationError extends AppError {
  constructor(message: string, details: unknown = null) {
    super(422, 'BUSINESS_RULE_VIOLATION', message, details);
  }
}

export class RateLimitedError extends AppError {
  constructor() {
    super(429, 'RATE_LIMITED', 'Muitas requisições. Tente novamente em instantes.');
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
