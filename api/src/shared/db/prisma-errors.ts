// Erros conhecidos do Prisma usados pelos serviços para responder com a mensagem do domínio.
import { Prisma } from '../../generated/prisma/client.js';

/** Violação de índice único (P2002): corrida entre a checagem do serviço e o insert. */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

/** Violação de chave estrangeira (P2003): registro ainda referenciado por outra tabela. */
export function isForeignKeyViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003';
}
