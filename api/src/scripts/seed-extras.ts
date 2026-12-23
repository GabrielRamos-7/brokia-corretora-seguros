// Etapa final do seed de demonstração (PRD, seção 8.22): notificações e 2 sessões de chat por
// corretora. As notificações seguem os mesmos textos, links e `dedupeKey` dos jobs que as criam
// no uso real (parcela vencida, renovação, relatório, convite), então rodar os jobs depois não
// duplica nada. Algumas ficam lidas. O chat nasce pelo serviço, em nome do dono e do gerente; as
// mensagens são gravadas como uma conversa concluída (sem chamar o modelo).
import type { Faker } from '@faker-js/faker';
import { chatSessionCreateBodySchema, type NotificationType } from '@brokia/shared';
import * as chat from '../modules/chat/chat.service.js';
import * as chatRepo from '../modules/chat/chat.repository.js';
import {
  insertNotifications,
  type NewNotification,
} from '../modules/notifications/notifications.service.js';
import type { RequestContext } from '../shared/context/request-context.js';
import { resolveUserContext } from '../shared/context/resolve-user-context.js';
import {
  addDays,
  daysBetween,
  formatDateBr,
  formatDateOnly,
  parseDateOnly,
  todayInSaoPaulo,
} from '../shared/date/date.js';
import { basePrisma } from '../shared/db/base-prisma.js';
import { getTenantPrisma } from '../shared/db/tenant-prisma.js';

const DAY_MS = 86_400_000;

interface Recipients {
  managers: string[];
  owner: string;
  manager: string;
}

async function loadRecipients(brokerageId: string): Promise<Recipients> {
  // PLATFORM-SCOPE: seed — membros da corretora de demonstração
  const members = await basePrisma.member.findMany({
    where: { brokerageId, role: { in: ['owner', 'admin', 'manager'] } },
    select: { userId: true, role: true },
  });
  const byRole = (role: string) => members.find((m) => m.role === role)!.userId;
  return {
    managers: members.map((m) => m.userId),
    owner: byRole('owner'),
    manager: byRole('manager'),
  };
}

function forAll(
  users: readonly string[],
  item: Omit<NewNotification, 'userId'>,
): NewNotification[] {
  return users.map((userId) => ({ ...item, userId }));
}

async function buildNotifications(ctx: RequestContext, recipients: Recipients) {
  const db = getTenantPrisma(ctx);
  const today = todayInSaoPaulo();
  const items: NewNotification[] = [];

  const overdue = await db.policyInstallment.findMany({
    where: { status: 'OVERDUE' },
    select: {
      id: true,
      label: true,
      dueDate: true,
      policy: { select: { id: true, policyNumber: true, client: { select: { name: true } } } },
    },
    orderBy: { dueDate: 'desc' },
    take: 6,
  });
  for (const row of overdue) {
    items.push(
      ...forAll(recipients.managers, {
        type: 'INSTALLMENT_OVERDUE',
        title: 'Parcela vencida',
        body: `A parcela ${row.label} da apólice ${row.policy.policyNumber} (${row.policy.client.name}) venceu em ${formatDateBr(formatDateOnly(row.dueDate))}.`,
        link: `/policies/${row.policy.id}`,
        dedupeKey: `installment-overdue:${row.id}`,
      }),
    );
  }

  const renewals = await db.renewal.findMany({
    // Só as que o renewals.scan avisaria: vencimento entre hoje e 60 dias.
    where: {
      status: { in: ['PENDING', 'IN_PROGRESS'] },
      dueDate: { gte: parseDateOnly(today), lte: parseDateOnly(addDays(today, 60)) },
    },
    select: {
      id: true,
      dueDate: true,
      previousPolicy: { select: { policyNumber: true, client: { select: { name: true } } } },
    },
    orderBy: { dueDate: 'asc' },
    take: 5,
  });
  for (const row of renewals) {
    const due = formatDateOnly(row.dueDate);
    const days = daysBetween(today, due);
    const mark = days <= 7 ? 7 : days <= 30 ? 30 : 60;
    items.push(
      ...forAll(recipients.managers, {
        type: 'RENEWAL_DUE',
        title: 'Renovação próxima do vencimento',
        body: `A apólice ${row.previousPolicy.policyNumber} de ${row.previousPolicy.client.name} vence ${days === 0 ? 'hoje' : days === 1 ? 'amanhã' : `em ${days} dias`} (${formatDateBr(due)}).`,
        link: `/renewals/${row.id}`,
        dedupeKey: `renewal-due:${row.id}:${mark}`,
      }),
    );
  }

  const system: Array<Omit<NewNotification, 'userId'> & { type: NotificationType }> = [
    {
      type: 'SYSTEM',
      title: 'Bem-vindo ao Brokia',
      body: 'Sua corretora está pronta. Cadastre clientes, envie propostas e acompanhe a carteira pelo painel.',
      link: '/dashboard',
      dedupeKey: 'seed:welcome',
    },
    {
      type: 'INVITATION_ACCEPTED',
      title: 'Convite aceito',
      body: 'A equipe de demonstração aceitou os convites e já pode acessar a corretora.',
      link: '/settings/members',
      dedupeKey: 'seed:invitations-accepted',
    },
  ];
  for (const item of system) items.push(...forAll(recipients.managers, item));
  return items;
}

/** Marca como lidas as notificações mais antigas de cada usuário (cerca de metade). */
async function markSomeRead(ctx: RequestContext, faker: Faker) {
  const db = getTenantPrisma(ctx);
  const rows = await db.notification.findMany({ select: { id: true } });
  const read = rows.filter(() => faker.datatype.boolean());
  if (read.length === 0) return 0;
  const { count } = await db.notification.updateMany({
    where: { id: { in: read.map((r) => r.id) } },
    data: { readAt: new Date(Date.now() - faker.number.int({ min: 1, max: 20 }) * DAY_MS) },
  });
  return count;
}

interface ChatScript {
  title: string;
  turns: Array<[question: string, answer: string]>;
}

async function chatScripts(ctx: RequestContext): Promise<[ChatScript, ChatScript]> {
  const db = getTenantPrisma(ctx);
  const today = todayInSaoPaulo();
  const in30 = parseDateOnly(addDays(today, 30));
  const [activePolicies, expiring, overdue, openClaims] = await Promise.all([
    db.policy.count({ where: { status: 'ACTIVE' } }),
    db.policy.findMany({
      where: { status: 'ACTIVE', endDate: { gte: parseDateOnly(today), lte: in30 } },
      select: { policyNumber: true, endDate: true, client: { select: { name: true } } },
      orderBy: { endDate: 'asc' },
      take: 3,
    }),
    db.policyInstallment.count({ where: { status: 'OVERDUE' } }),
    db.claim.count({
      where: { status: { in: ['REPORTED', 'UNDER_ANALYSIS', 'PENDING_DOCUMENTS', 'APPROVED'] } },
    }),
  ]);
  const expiringTable = expiring.length
    ? [
        '| Apólice | Cliente | Fim da vigência |',
        '| --- | --- | --- |',
        ...expiring.map(
          (p) =>
            `| ${p.policyNumber} | ${p.client.name} | ${formatDateBr(formatDateOnly(p.endDate))} |`,
        ),
      ].join('\n')
    : 'Nenhuma apólice vigente vence nos próximos 30 dias.';

  return [
    {
      title: 'Resumo da carteira',
      turns: [
        [
          'Quantas apólices vigentes temos hoje?',
          `A corretora tem **${activePolicies} apólices vigentes** hoje. Há também **${openClaims} sinistros em andamento** e **${overdue} parcelas vencidas** aguardando pagamento.`,
        ],
        [
          'Quais vencem nos próximos 30 dias?',
          `Estas são as próximas a vencer:\n\n${expiringTable}\n\nVale abrir as renovações delas com antecedência.`,
        ],
      ],
    },
    {
      title: 'Parcelas em atraso',
      turns: [
        [
          'Tem parcela vencida que eu preciso cobrar?',
          overdue > 0
            ? `Sim: **${overdue} parcelas** estão vencidas. Posso listar as mais antigas, com cliente e apólice, se quiser.`
            : 'Não há parcelas vencidas no momento.',
        ],
      ],
    },
  ];
}

/** Conversa concluída: pergunta e resposta gravadas como no fim de um turno. */
async function seedConversation(ctx: RequestContext, script: ChatScript, startedAt: Date) {
  const session = await chat.createSession(
    ctx,
    chatSessionCreateBodySchema.parse({ title: script.title }),
  );
  const db = getTenantPrisma(ctx);
  let at = startedAt.getTime();
  await db.$transaction(async (tx) => {
    for (const [question, answer] of script.turns) {
      for (const [role, content] of [
        ['USER', question],
        ['ASSISTANT', answer],
      ] as const) {
        const message = await chatRepo.createMessage(tx, {
          sessionId: session.id,
          role,
          content,
          status: 'COMPLETE',
        });
        at += 40_000;
        await tx.chatMessage.update({
          where: { id: message.id },
          data: { createdAt: new Date(at) },
        });
      }
    }
    await chatRepo.updateSession(tx, session.id, { lastMessageAt: new Date(at) });
  });
}

export async function seedNotificationsAndChat(
  ctx: RequestContext,
  faker: Faker,
): Promise<{ notifications: number; read: number; chatSessions: number }> {
  const recipients = await loadRecipients(ctx.brokerageId);
  const items = await buildNotifications(ctx, recipients);
  const created = await getTenantPrisma(ctx).$transaction((tx) =>
    insertNotifications(tx, ctx.brokerageId, items),
  );
  const read = await markSomeRead(ctx, faker);

  const scripts = await chatScripts(ctx);
  const users = [recipients.owner, recipients.manager];
  for (const [index, userId] of users.entries()) {
    const userCtx = await resolveUserContext({
      userId,
      brokerageId: ctx.brokerageId,
      requestId: 'seed:chat',
    });
    const startedAt = new Date(Date.now() - faker.number.int({ min: 1, max: 10 }) * DAY_MS);
    await seedConversation(userCtx, scripts[index]!, startedAt);
  }
  return { notifications: created.length, read, chatSessions: users.length };
}
