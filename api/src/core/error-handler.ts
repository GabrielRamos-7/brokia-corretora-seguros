// Formato único de erro: { error: { code, message, details } }, mensagens em pt-BR (PRD, seção 5.5).
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
} from 'fastify-type-provider-zod';
import { Prisma } from '../generated/prisma/client.js';
import {
  AppError,
  NotFoundError,
  PayloadTooLargeError,
  RateLimitedError,
  RequestValidationError,
  UnsupportedMediaTypeError,
  type ErrorCode,
} from '../shared/errors/domain-errors.js';

export interface ErrorBody {
  error: { code: ErrorCode; message: string; details: unknown };
}

const INTERNAL_MESSAGE = 'Internal error. Try again; if it persists, contact support.';

function send(
  reply: FastifyReply,
  statusCode: number,
  code: ErrorCode,
  message: string,
  details: unknown = null,
) {
  const body: ErrorBody = { error: { code, message, details } };
  return reply.status(statusCode).type('application/json; charset=utf-8').send(body);
}

/** Converte erros conhecidos em AppError; devolve null para erros inesperados (500). */
export function toAppError(error: unknown): AppError | null {
  if (error instanceof AppError) return error;

  if (hasZodFastifySchemaValidationErrors(error)) {
    const context = (error as { validationContext?: string }).validationContext;
    const details = error.validation.map((issue) => {
      const path = issue.instancePath.replace(/^\//, '').replace(/\//g, '.');
      return {
        path: [context, path].filter(Boolean).join('.'),
        message: issue.message ?? 'Invalid value.',
      };
    });
    return new RequestValidationError(details);
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return new AppError(409, 'CONFLICT', 'A record with this data already exists.');
    }
    if (error.code === 'P2025') return new NotFoundError();
    return null;
  }

  const fastifyError = error as Partial<FastifyError>;
  const status = fastifyError.statusCode;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    const code = fastifyError.code ?? '';
    if (status === 404) return new NotFoundError();
    if (status === 413) {
      if (code === 'FST_REQ_FILE_TOO_LARGE') return new PayloadTooLargeError();
      if (code === 'FST_FILES_LIMIT') {
        return new PayloadTooLargeError('Send only one file per request.');
      }
      return new PayloadTooLargeError('The data sent exceeds the allowed limit.');
    }
    if (status === 415) {
      return code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE'
        ? new UnsupportedMediaTypeError('Unsupported content type.')
        : new UnsupportedMediaTypeError();
    }
    if (status === 429) return new RateLimitedError();
    // Demais 4xx do Fastify (JSON malformado, corpo vazio, etc.).
    return new RequestValidationError(null);
  }
  return null;
}

/**
 * Responde um erro no formato padrão. Usado pelo error handler global e por hooks de plugins
 * de terceiros que instalam o próprio error handler (ex.: Bull Board).
 */
export function replyWithError(request: FastifyRequest, reply: FastifyReply, error: unknown) {
  if (isResponseSerializationError(error)) {
    request.log.error({ err: error }, 'resposta fora do schema de saída');
    return send(reply, 500, 'INTERNAL_ERROR', INTERNAL_MESSAGE);
  }
  const appError = toAppError(error);
  if (appError) {
    if (appError.statusCode >= 500) request.log.error({ err: error }, appError.message);
    return send(reply, appError.statusCode, appError.code, appError.message, appError.details);
  }
  request.log.error({ err: error }, 'erro inesperado');
  return send(reply, 500, 'INTERNAL_ERROR', INTERNAL_MESSAGE);
}

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error: unknown, request: FastifyRequest, reply: FastifyReply) =>
    replyWithError(request, reply, error),
  );

  app.setNotFoundHandler((_request, reply) => send(reply, 404, 'NOT_FOUND', 'Route not found.'));
}
