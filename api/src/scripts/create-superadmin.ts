// Cria (ou promove) o superadmin da plataforma (PRD, seção 8.21).
// Uso: pnpm --filter @brokia/api admin:create-superadmin --email <email> [--name "<nome>"]
// A senha é lida do stdin (digitação oculta no terminal, ou via pipe), nunca de argumentos,
// para não ficar no histórico do shell. Usuário existente só é promovido; a senha não muda.
import { randomUUID } from 'node:crypto';
import { stdin, stdout } from 'node:process';
import { parseArgs } from 'node:util';
import { hashPassword } from 'better-auth/crypto';
import { z } from 'zod';
import { audit } from '../shared/audit/audit.service.js';
import { basePrisma } from '../shared/db/base-prisma.js';

const USAGE =
  'Uso: pnpm --filter @brokia/api admin:create-superadmin --email <email> [--name "<nome>"]';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** Lê uma linha do stdin sem ecoar no terminal; em pipe, lê a primeira linha. */
async function readPassword(prompt: string): Promise<string> {
  if (!stdin.isTTY) {
    const chunks: Buffer[] = [];
    for await (const chunk of stdin) chunks.push(Buffer.from(chunk));
    return (Buffer.concat(chunks).toString('utf8').split(/\r?\n/, 1)[0] ?? '').trimEnd();
  }
  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  return new Promise((resolve) => {
    let value = '';
    const onData = (key: string) => {
      for (const char of key) {
        if (char === '\r' || char === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u0003') fail('\nCancelado.'); // Ctrl+C
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else value += char;
      }
    };
    stdin.on('data', onData);
  });
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    args: process.argv.slice(2).filter((a) => a !== '--'),
    options: { email: { type: 'string' }, name: { type: 'string' } },
  });
  const email = z.email().safeParse(values.email?.trim().toLowerCase());
  if (!email.success) fail(`E-mail inválido ou ausente.\n${USAGE}`);
  const name = values.name?.trim() || 'Superadmin';

  // PLATFORM-SCOPE: bootstrap do superadmin (fora de qualquer corretora)
  const existing = await basePrisma.user.findUnique({
    where: { email: email.data },
    select: { id: true, role: true },
  });

  if (existing) {
    if (existing.role === 'admin') {
      console.log(`O usuário ${email.data} já é superadmin. Nada a fazer.`);
      return;
    }
    await basePrisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: existing.id }, data: { role: 'admin' } });
      await audit.recordPlatform(tx, {
        action: 'admin.superadmin_promote',
        entityType: 'user',
        entityId: existing.id,
        actorType: 'system',
        actorUserId: null,
        before: { role: existing.role },
        after: { role: 'admin' },
      });
    });
    console.log(`Usuário ${email.data} promovido a superadmin. A senha não foi alterada.`);
    return;
  }

  const password = await readPassword('Senha do superadmin (10 a 128 caracteres): ');
  if (password.length < 10 || password.length > 128) {
    fail('A senha deve ter de 10 a 128 caracteres.');
  }
  if (stdin.isTTY) {
    const confirmation = await readPassword('Confirme a senha: ');
    if (confirmation !== password) fail('As senhas não conferem.');
  }

  const passwordHash = await hashPassword(password);
  const userId = randomUUID();
  await basePrisma.$transaction(async (tx) => {
    await tx.user.create({
      data: { id: userId, name, email: email.data, emailVerified: true, role: 'admin' },
    });
    await tx.account.create({
      data: {
        id: randomUUID(),
        userId,
        accountId: userId,
        providerId: 'credential',
        password: passwordHash,
      },
    });
    await audit.recordPlatform(tx, {
      action: 'admin.superadmin_create',
      entityType: 'user',
      entityId: userId,
      actorType: 'system',
      actorUserId: null,
      after: { email: email.data, role: 'admin' },
    });
  });
  console.log(`Superadmin ${email.data} criado.`);
}

try {
  await main();
} catch (err) {
  console.error('Falha ao criar o superadmin:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await basePrisma.$disconnect();
}
