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
  constructor(details: unknown = null, message = 'Invalid data.') {
    super(400, 'VALIDATION_ERROR', message, details);
  }
}

export class InvalidHostError extends AppError {
  constructor() {
    super(400, 'INVALID_HOST', 'Host not allowed.');
  }
}

export class UnauthenticatedError extends AppError {
  constructor(message = 'Sign in to continue.') {
    super(401, 'UNAUTHENTICATED', message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission for this action.') {
    super(403, 'FORBIDDEN', message);
  }
}

export class TenantRequiredError extends AppError {
  constructor() {
    super(403, 'TENANT_REQUIRED', 'Select a brokerage to continue.');
  }
}

export class BrokerageSuspendedError extends AppError {
  constructor() {
    super(403, 'BROKERAGE_SUSPENDED', 'This brokerage is suspended. Contact support.');
  }
}

export class NotFoundError extends AppError {
  /** Ex.: new NotFoundError('Proposta não encontrada.') */
  constructor(message = 'Record not found.') {
    super(404, 'NOT_FOUND', message);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, details: unknown = null) {
    super(409, 'CONFLICT', message, details);
  }
}

export class GoneError extends AppError {
  constructor(message = 'This link has expired.') {
    super(410, 'GONE', message);
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(message = 'File larger than the 20 MB limit.') {
    super(413, 'PAYLOAD_TOO_LARGE', message);
  }
}

export class UnsupportedMediaTypeError extends AppError {
  constructor(message = 'File type not allowed.') {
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
    super(429, 'RATE_LIMITED', 'Too many requests. Try again shortly.');
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}
