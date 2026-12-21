// Convites (PRD, seção 8.2). Sem dependência do Fastify.
// Invitation, Member e User não têm tenant: o cliente base é usado com filtro explícito pelo
// brokerageId do contexto (rotas autenticadas) ou pelo id do convite (rotas públicas).
import { randomUUID } from 'node:crypto';
import {
  isTenantRole,
  ROLE_LABELS,
  type AcceptInvitationBody,
  type AssignableRole,
  type CreateInvitationBody,
  type InvitationPublicResponse,
  type InvitationResponse,
  type InvitationStatus,
  type MessageResponse,
} from '@brokia/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { createLogger } from '../../core/logger.js';
import { audit } from '../../shared/audit/audit.service.js';
import { assertCan } from '../../shared/auth/assert-can.js';
import { createCredentialUser, hashUserPassword } from '../../shared/auth/credentials.js';
import type { RequestContext } from '../../shared/context/request-context.js';
import { basePrisma } from '../../shared/db/base-prisma.js';
import { enqueueInvitationEmail } from '../../shared/email/invitation-email.js';
import {
  ConflictError,
  ForbiddenError,
  GoneError,
  NotFoundError,
} from '../../shared/errors/domain-errors.js';
import {
  buildPage,
  toSkipTake,
  type Page,
  type PaginationQuery,
} from '../../shared/http/pagination.js';
import type { RequestMeta } from '../../shared/http/request-meta.js';
import { publishNotifications } from '../../shared/notifications/notifications.publisher.js';
import { insertNotifications } from '../notifications/notifications.service.js';
import { assertCanAssignRole, assertPortfolioLink, canManageMember } from './member-rules.js';
import { linkPortfolio } from './members.service.js';
import * as repo from './invitations.repository.js';

const log = createLogger('api').child({ component: 'invitations' });

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const NOT_FOUND = 'Convite não encontrado.';
const GONE = 'Este convite expirou ou já foi utilizado.';

type Tx = Prisma.TransactionClient;

export function statusOf(
  row: { status: string; expiresAt: Date },
  now = new Date(),
): InvitationStatus {
  if (row.status === 'accepted') return 'accepted';
  if (row.status === 'pending') return row.expiresAt > now ? 'pending' : 'expired';
  return 'canceled';
}

function toInvitationResponse(row: repo.InvitationRow, now = new Date()): InvitationResponse {
  return {
    id: row.id,
    email: row.email,
    role: isTenantRole(row.role) ? row.role : 'staff',
    status: statusOf(row, now),
    expiresAt: row.expiresAt.toISOString(),
    inviter: { id: row.inviter.id, name: row.inviter.name },
    agentId: row.agentId,
    producerId: row.producerId,
    createdAt: row.createdAt.toISOString(),
  };
}

/** jo***@ex***.com — o suficiente para a pessoa reconhecer o próprio e-mail. */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  const dot = domain.lastIndexOf('.');
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : '';
  const keep = (value: string) =>
    `${value.slice(0, Math.min(2, Math.max(1, value.length - 1)))}***`;
  return `${keep(local)}@${keep(host)}${tld}`;
}

/** Papel válido para entrar na corretora (owner nunca vem de convite). */
function invitedRole(role: string): AssignableRole {
  if (!isTenantRole(role) || role === 'owner') throw new GoneError(GONE);
  return role;
}

async function sendEmail(row: repo.InvitationRow, brokerageName: string): Promise<string> {
  return enqueueInvitationEmail({
    invitationId: row.id,
    email: row.email,
    role: row.role,
    brokerageId: row.brokerageId,
    brokerageName,
    inviterUserId: row.inviter.id,
    inviterName: row.inviter.name,
    expiresAt: row.expiresAt,
  });
}

async function brokerageNameOf(brokerageId: string): Promise<string> {
  // PLATFORM-SCOPE: nome da corretora do contexto, para o e-mail
  const brokerage = await basePrisma.brokerage.findUnique({
    where: { id: brokerageId },
    select: { name: true },
  });
  return brokerage?.name ?? 'Brokia';
}

// --- Rotas autenticadas (owner/admin) -----------------------------------------------------

export async function list(
  ctx: RequestContext,
  query: PaginationQuery & { status?: InvitationStatus },
): Promise<Page<InvitationResponse>> {
  assertCan(ctx, 'invitation', 'read');
  const now = new Date();
  // PLATFORM-SCOPE: convites filtrados pelo brokerageId do contexto
  const [rows, total] = await repo.listInvitations(
    basePrisma,
    ctx.brokerageId,
    query.status,
    now,
    toSkipTake(query),
  );
  return buildPage(
    rows.map((row) => toInvitationResponse(row, now)),
    total,
    query,
  );
}

/** Agente/produtor do convite: ativo, da corretora e sem usuário vinculado. */
async function assertLinkAvailable(tx: Tx, brokerageId: string, input: CreateInvitationBody) {
  if (input.agentId) {
    const agent = await tx.agent.findFirst({
      where: { id: input.agentId, brokerageId },
      select: { status: true, userId: true },
    });
    if (!agent || agent.status !== 'ACTIVE') {
      throw new ConflictError('Agente inválido ou inativo.');
    }
    if (agent.userId) throw new ConflictError('Este agente já está vinculado a um usuário.');
  }
  if (input.producerId) {
    const producer = await tx.producer.findFirst({
      where: { id: input.producerId, brokerageId },
      select: { status: true, userId: true },
    });
    if (!producer || producer.status !== 'ACTIVE') {
      throw new ConflictError('Produtor inválido ou inativo.');
    }
    if (producer.userId) throw new ConflictError('Este produtor já está vinculado a um usuário.');
  }
}

export async function create(
  ctx: RequestContext,
  input: CreateInvitationBody,
): Promise<InvitationResponse> {
  assertCan(ctx, 'invitation', 'create');
  assertCanAssignRole(ctx, input.role);
  assertPortfolioLink(input);
  if (!ctx.userId) throw new ForbiddenError();
  const inviterId = ctx.userId;
  const now = new Date();

  // PLATFORM-SCOPE: convites, membros e vínculos filtrados pelo brokerageId do contexto
  const created = await basePrisma.$transaction(async (tx) => {
    await repo.lockInvitationEmail(tx, ctx.brokerageId, input.email);
    if (await repo.isMemberEmail(tx, ctx.brokerageId, input.email)) {
      throw new ConflictError('Este e-mail já faz parte da corretora.');
    }
    if (await repo.findOpenInvitation(tx, ctx.brokerageId, input.email, now)) {
      throw new ConflictError('Já existe um convite pendente para este e-mail.');
    }
    await assertLinkAvailable(tx, ctx.brokerageId, input);
    await repo.cancelExpired(tx, ctx.brokerageId, input.email, now);

    const row = await repo.createInvitation(tx, {
      id: randomUUID(),
      brokerageId: ctx.brokerageId,
      email: input.email,
      role: input.role,
      status: 'pending',
      expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
      inviterId,
      agentId: input.agentId ?? null,
      producerId: input.producerId ?? null,
    });
    await audit.record(tx, ctx, {
      action: 'invitation.create',
      entityType: 'invitation',
      entityId: row.id,
      after: {
        email: row.email,
        role: row.role,
        agentId: row.agentId,
        producerId: row.producerId,
        expiresAt: row.expiresAt,
      },
    });
    return row;
  });

  try {
    await sendEmail(created, await brokerageNameOf(ctx.brokerageId));
  } catch (error) {
    // O convite existe e pode ser reenviado; não devolve erro para não gerar duplicidade.
    log.error({ err: error, invitationId: created.id }, 'falha ao enfileirar o e-mail do convite');
  }
  return toInvitationResponse(created, now);
}

/** Convite da corretora que o papel do contexto pode gerenciar. */
async function findManageable(tx: Tx | typeof basePrisma, ctx: RequestContext, id: string) {
  const row = await repo.findInvitation(tx, ctx.brokerageId, id);
  if (!row) throw new NotFoundError(NOT_FOUND);
  if (!canManageMember(ctx.role, row.role)) {
    throw new ForbiddenError('Seu papel não permite gerenciar este convite.');
  }
  return row;
}

export async function resend(
  ctx: RequestContext,
  id: string,
): Promise<{ jobId: string; status: 'PENDING' }> {
  assertCan(ctx, 'invitation', 'resend');
  const now = new Date();

  // PLATFORM-SCOPE: convite filtrado pelo brokerageId do contexto
  const row = await basePrisma.$transaction(async (tx) => {
    const current = await findManageable(tx, ctx, id);
    // Pendente ou vencido pode ser reenviado (nova validade); aceito ou cancelado, não.
    if (current.status !== 'pending') throw new GoneError(GONE);
    const updated = await repo.updateInvitation(tx, ctx.brokerageId, id, {
      expiresAt: new Date(now.getTime() + INVITATION_TTL_MS),
    });
    await audit.record(tx, ctx, {
      action: 'invitation.resend',
      entityType: 'invitation',
      entityId: id,
      before: { expiresAt: current.expiresAt },
      after: { expiresAt: updated.expiresAt },
    });
    return updated;
  });

  const jobId = await sendEmail(row, await brokerageNameOf(ctx.brokerageId));
  return { jobId, status: 'PENDING' };
}

export async function cancel(ctx: RequestContext, id: string): Promise<void> {
  assertCan(ctx, 'invitation', 'cancel');
  // PLATFORM-SCOPE: convite filtrado pelo brokerageId do contexto
  await basePrisma.$transaction(async (tx) => {
    const current = await findManageable(tx, ctx, id);
    if (current.status === 'accepted') throw new GoneError(GONE);
    if (current.status !== 'pending') return; // já cancelado: idempotente
    await repo.updateInvitation(tx, ctx.brokerageId, id, { status: 'canceled' });
    await audit.record(tx, ctx, {
      action: 'invitation.cancel',
      entityType: 'invitation',
      entityId: id,
      before: { status: current.status },
      after: { status: 'canceled' },
    });
  });
}

// --- Rotas públicas e de aceite -----------------------------------------------------------

/** Convite pendente e válido, ou 404/410. */
async function loadOpen(db: Tx | typeof basePrisma, id: string, now: Date) {
  const row = await repo.findInvitationForAccept(db, id);
  if (!row) throw new NotFoundError(NOT_FOUND);
  if (statusOf(row, now) !== 'pending') throw new GoneError(GONE);
  return row;
}

export async function getPublic(id: string): Promise<InvitationPublicResponse> {
  const now = new Date();
  // PLATFORM-SCOPE: página pública do convite, acessada pelo id que só o convidado recebe
  const row = await loadOpen(basePrisma, id, now);
  const role = invitedRole(row.role);
  // PLATFORM-SCOPE: indica se o convidado já tem conta (decide entre criar senha e fazer login)
  const user = await repo.findUserByEmail(basePrisma, row.email);
  return {
    brokerageName: row.brokerage.name,
    email: maskEmail(row.email),
    role,
    roleLabel: ROLE_LABELS[role],
    expiresAt: row.expiresAt.toISOString(),
    hasAccount: Boolean(user),
  };
}

interface Joiner {
  userId: string;
  name: string;
}

/**
 * Efeitos comuns dos dois aceites, na transação de quem chama: marca o convite como aceito,
 * cria a associação com o papel do convite, vincula agente/produtor, notifica quem convidou e
 * audita. Devolve os eventos de notificação a publicar depois do commit.
 */
async function join(
  tx: Tx,
  invitation: NonNullable<Awaited<ReturnType<typeof repo.findInvitationForAccept>>>,
  joiner: Joiner,
  meta: RequestMeta,
  now: Date,
) {
  const role = invitedRole(invitation.role);
  const brokerageId = invitation.brokerageId;

  if (!(await repo.markAccepted(tx, invitation.id, now))) throw new GoneError(GONE);
  if (await repo.findMembership(tx, brokerageId, joiner.userId)) {
    throw new ConflictError('Você já faz parte desta corretora.');
  }
  await tx.member.create({
    data: { id: randomUUID(), brokerageId, userId: joiner.userId, role },
  });
  await linkPortfolio(tx, brokerageId, joiner.userId, {
    agentId: role === 'agent' ? invitation.agentId : null,
    producerId: role === 'producer' ? invitation.producerId : null,
  });

  // Quem convidou só é notificado se ainda fizer parte da corretora.
  const inviterIsMember = await repo.findMembership(tx, brokerageId, invitation.inviter.id);
  const events = inviterIsMember
    ? await insertNotifications(tx, brokerageId, [
        {
          userId: invitation.inviter.id,
          type: 'INVITATION_ACCEPTED',
          title: 'Convite aceito',
          body: `${joiner.name} aceitou o convite e entrou como ${ROLE_LABELS[role]}.`,
          link: '/settings/members',
          dedupeKey: `invitation-accepted:${invitation.id}`,
        },
      ])
    : [];

  await audit.recordPlatform(tx, {
    action: 'invitation.accept',
    entityType: 'invitation',
    entityId: invitation.id,
    actorType: 'user',
    actorUserId: joiner.userId,
    brokerageId,
    after: { email: invitation.email, role },
    ...meta,
  });
  return events;
}

/** Aceite com conta nova: cria usuário já verificado (o link chegou ao e-mail). */
export async function accept(
  id: string,
  input: AcceptInvitationBody,
  meta: RequestMeta,
): Promise<MessageResponse> {
  const now = new Date();
  // PLATFORM-SCOPE: aceite de convite — ainda não existe sessão nem tenant
  const preview = await loadOpen(basePrisma, id, now);
  // PLATFORM-SCOPE: unicidade global do e-mail
  if (await repo.findUserByEmail(basePrisma, preview.email)) {
    throw new ConflictError('Este e-mail já possui conta. Faça login para aceitar o convite.');
  }
  const passwordHash = await hashUserPassword(input.password);

  // PLATFORM-SCOPE: aceite de convite — cria usuário, conta e associação na mesma transação
  const events = await basePrisma.$transaction(async (tx) => {
    const invitation = await loadOpen(tx, id, now);
    if (await repo.findUserByEmail(tx, invitation.email)) {
      throw new ConflictError('Este e-mail já possui conta. Faça login para aceitar o convite.');
    }
    const user = await createCredentialUser(tx, {
      name: input.name,
      email: invitation.email,
      passwordHash,
      emailVerified: true,
    });
    return join(tx, invitation, { userId: user.id, name: input.name }, meta, now);
  });

  await publishNotifications(events);
  return { message: 'Conta criada. Faça login para acessar a corretora.' };
}

export interface ExistingAccount {
  userId: string;
  name: string;
  email: string;
  sessionId: string;
}

/** Aceite por quem já tem conta: o e-mail da sessão deve ser o do convite. */
export async function acceptExisting(
  account: ExistingAccount,
  id: string,
  meta: RequestMeta,
): Promise<{ brokerageId: string }> {
  const now = new Date();
  // PLATFORM-SCOPE: aceite de convite — o usuário ainda não pertence à corretora
  const events = await basePrisma.$transaction(async (tx) => {
    const invitation = await loadOpen(tx, id, now);
    if (invitation.email.toLowerCase() !== account.email.toLowerCase()) {
      throw new ForbiddenError('Este convite foi enviado para outro e-mail.');
    }
    const result = await join(
      tx,
      invitation,
      { userId: account.userId, name: account.name },
      meta,
      now,
    );
    // A corretora do convite passa a ser a ativa nesta sessão.
    await tx.session.update({
      where: { id: account.sessionId },
      data: { activeBrokerageId: invitation.brokerageId },
    });
    return { brokerageId: invitation.brokerageId, events: result };
  });

  await publishNotifications(events.events);
  return { brokerageId: events.brokerageId };
}
