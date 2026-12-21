// Opções do pino: JSON, requestId e redact de dados sensíveis (PRD, seção 13.3).
// A API usa `loggerOptions` no Fastify; worker e scheduler usam `createLogger`.
import { pino, type LoggerOptions } from 'pino';
import { env } from './config/env.js';
import { currentLogContext } from './hooks/log-context.js';

export const REDACT_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
  '*.password',
  '*.newPassword',
  '*.currentPassword',
  '*.token',
  '*.secret',
];

export type ServiceName = 'api' | 'worker' | 'scheduler' | 'script';

export function loggerOptionsFor(service: ServiceName): LoggerOptions {
  return {
    level: env.LOG_LEVEL,
    redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
    base: { service },
    timestamp: pino.stdTimeFunctions.isoTime,
    // Acrescenta requestId/jobId/brokerageId/userId do contexto de log quando existirem.
    mixin() {
      const { requestId, brokerageId, userId, jobId } = currentLogContext();
      return {
        ...(jobId ? { jobId } : {}),
        ...(service !== 'api' && requestId ? { requestId } : {}),
        ...(brokerageId ? { brokerageId } : {}),
        ...(userId ? { userId } : {}),
      };
    },
  };
}

export const loggerOptions = loggerOptionsFor('api');

export function createLogger(service: ServiceName) {
  return pino(loggerOptionsFor(service));
}

export type Logger = ReturnType<typeof createLogger>;
