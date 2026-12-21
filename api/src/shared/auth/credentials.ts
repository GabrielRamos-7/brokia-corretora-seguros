// Criação de usuário com senha fora do sign-up do Better Auth (desligado): cadastro da corretora,
// aceite de convite e script de superadmin. Grava User + Account 'credential' no mesmo formato
// que o Better Auth usa no login.
import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import type { Prisma } from '../../generated/prisma/client.js';

/** Hash da senha. Fica FORA da transação: é lento (scrypt) e não precisa segurar conexões. */
export function hashUserPassword(password: string): Promise<string> {
  return hashPassword(password);
}

export interface NewCredentialUser {
  name: string;
  /** Já normalizado (minúsculas, sem espaços). */
  email: string;
  passwordHash: string;
  emailVerified: boolean;
  role?: 'user' | 'admin';
}

/** PLATFORM-SCOPE: User e Account não têm tenant; quem chama passa a transação do cliente base. */
export async function createCredentialUser(
  tx: Prisma.TransactionClient,
  input: NewCredentialUser,
): Promise<{ id: string }> {
  const id = randomUUID();
  await tx.user.create({
    data: {
      id,
      name: input.name,
      email: input.email,
      emailVerified: input.emailVerified,
      role: input.role ?? 'user',
    },
  });
  await tx.account.create({
    data: {
      id: randomUUID(),
      userId: id,
      accountId: id,
      providerId: 'credential',
      password: input.passwordHash,
    },
  });
  return { id };
}
