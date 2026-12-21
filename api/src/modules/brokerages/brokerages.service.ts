// Corretora, planos e cadastro atômico (PRD, seção 8.1). Sem dependência do Fastify.
import { randomBytes, randomUUID } from 'node:crypto';
import { isPlanEnabled, PLANS } from '@brokia/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { createLogger } from '../../core/logger.js';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import { auth } from '../../shared/auth/better-auth.js';
import { createCredentialUser, hashUserPassword } from '../../shared/auth/credentials.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/domain-errors.js';
import type { RequestMeta } from '../../shared/http/request-meta.js';
import * as repo from './brokerages.repository.js';
import { createDefaultData } from './default-data.js';
import type {
  BrokerageResponse,
  BrokerageUpdateBody,
  MessageResponse,
  PlanResponse,
  SignupBody,
} from './brokerages.schemas.js';

const log = createLogger('api').child({ component: 'onboarding' });

/** Página do frontend aberta depois que o link de verificação é confirmado. */
export const VERIFY_EMAIL_CALLBACK = '/verify-email?status=success';

const EMAIL_TAKEN = 'E-mail já cadastrado. Faça login ou recupere sua senha.';
const CNPJ_TAKEN = 'CNPJ já cadastrado na plataforma.';

export function listPlans(): PlanResponse[] {
  return PLANS.map((plan) => ({ ...plan, highlights: [...plan.highlights] }));
}

/** Slug do nome (sem acentos) + 6 caracteres aleatórios. */
export function buildSlug(name: string): string {
  const base =
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/, '') || 'corretora';
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const suffix = [...randomBytes(6)].map((byte) => alphabet[byte % alphabet.length]).join('');
  return `${base}-${suffix}`;
}

/** Nome fantasia é o `name` quando difere da razão social. */
function toBrokerageResponse(row: repo.BrokerageRow): BrokerageResponse {
  return {
    ...row,
    tradeName: row.name !== row.legalName ? row.name : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * Cadastro atômico: usuário, conta com senha, corretora, associação `owner`, dados padrão e
 * auditoria numa única transação. Qualquer falha desfaz tudo. O e-mail de verificação sai depois
 * do commit; o login fica bloqueado até a verificação.
 */
export async function signup(input: SignupBody, meta: RequestMeta): Promise<MessageResponse> {
  if (!isPlanEnabled(input.plan)) throw new ValidationError('Plano indisponível no momento.');

  // PLATFORM-SCOPE: onboarding — checagens de unicidade global antes de existir tenant
  if (await repo.emailInUse(basePrisma, input.email)) throw new ConflictError(EMAIL_TAKEN);
  if (await repo.cnpjInUse(basePrisma, input.brokerage.cnpj)) throw new ConflictError(CNPJ_TAKEN);

  const passwordHash = await hashUserPassword(input.password);
  const { brokerage: b } = input;
  const brokerageId = randomUUID();
  const name = b.tradeName ?? b.legalName;

  try {
    // PLATFORM-SCOPE: onboarding — cria usuário, corretora e dados padrão antes de existir sessão
    await basePrisma.$transaction(
      async (tx) => {
        const user = await createCredentialUser(tx, {
          name: input.name,
          email: input.email,
          passwordHash,
          emailVerified: false,
        });
        await tx.brokerage.create({
          data: {
            id: brokerageId,
            name,
            slug: buildSlug(name),
            legalName: b.legalName,
            cnpj: b.cnpj,
            susepCode: b.susepCode ?? null,
            email: b.email ?? null,
            phone: b.phone ?? null,
            zipCode: b.zipCode ?? null,
            street: b.street ?? null,
            number: b.number ?? null,
            complement: b.complement ?? null,
            district: b.district ?? null,
            city: b.city ?? null,
            state: b.state ?? null,
            plan: input.plan,
            status: 'ACTIVE',
          },
        });
        await tx.member.create({
          data: { id: randomUUID(), brokerageId, userId: user.id, role: 'owner' },
        });
        await createDefaultData(tx, brokerageId);
        await audit.recordPlatform(tx, {
          action: 'brokerage.signup',
          entityType: 'brokerage',
          entityId: brokerageId,
          actorType: 'user',
          actorUserId: user.id,
          brokerageId,
          after: { name, legalName: b.legalName, cnpj: b.cnpj, plan: input.plan },
          ...meta,
        });
      },
      { timeout: 15_000 },
    );
  } catch (error) {
    // Corrida entre a checagem e o insert: o índice único decide qual 409 devolver.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      if (await repo.emailInUse(basePrisma, input.email)) throw new ConflictError(EMAIL_TAKEN);
      if (await repo.cnpjInUse(basePrisma, input.brokerage.cnpj)) {
        throw new ConflictError(CNPJ_TAKEN);
      }
    }
    throw error;
  }

  try {
    await auth.api.sendVerificationEmail({
      body: { email: input.email, callbackURL: VERIFY_EMAIL_CALLBACK },
    });
  } catch (error) {
    // A conta já existe: o próximo login reenvia o link (sendOnSignIn), então não falha o cadastro.
    log.error({ err: error, brokerageId }, 'falha ao enviar a verificação do cadastro');
  }

  return { message: 'Conta criada. Verifique seu e-mail para ativar o acesso.' };
}

export async function getCurrent(ctx: RequestContext): Promise<BrokerageResponse> {
  assertCan(ctx, 'organization', 'read');
  // PLATFORM-SCOPE: Brokerage é o próprio tenant; filtro pelo brokerageId do contexto
  const row = await repo.findBrokerage(basePrisma, ctx.brokerageId);
  if (!row) throw new NotFoundError('Corretora não encontrada.');
  return toBrokerageResponse(row);
}

export async function updateCurrent(
  ctx: RequestContext,
  input: BrokerageUpdateBody,
): Promise<BrokerageResponse> {
  assertCan(ctx, 'organization', 'update');
  // PLATFORM-SCOPE: Brokerage é o próprio tenant; filtro pelo brokerageId do contexto
  const updated = await basePrisma.$transaction(async (tx) => {
    const before = await repo.findBrokerage(tx, ctx.brokerageId);
    if (!before) throw new NotFoundError('Corretora não encontrada.');
    const current = toBrokerageResponse(before);

    const legalName = input.legalName ?? before.legalName;
    // tradeName ausente mantém o atual; null limpa (o nome exibido volta a ser a razão social).
    const tradeName = input.tradeName === undefined ? current.tradeName : input.tradeName;
    // tradeName não é coluna: vira o `name` exibido.
    const data: Record<string, unknown> = { ...input, legalName, name: tradeName ?? legalName };
    delete data.tradeName;

    const after = await repo.updateBrokerage(tx, ctx.brokerageId, data);
    await audit.record(tx, ctx, {
      action: 'brokerage.update',
      entityType: 'brokerage',
      entityId: ctx.brokerageId,
      before: { ...before },
      after: { ...after },
    });
    return after;
  });
  return toBrokerageResponse(updated);
}
