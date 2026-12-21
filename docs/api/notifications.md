# Notificações

Notificações são gravadas no banco e entregues em tempo real por SSE (PRD, seções 8.19 e 9.18).

```mermaid
flowchart LR
    svc[Serviço ou job] -->|na transação| db[(notifications)]
    svc -->|depois do commit| pub[Redis PUBLISH<br/>canal notifications]
    pub --> hub1[Hub da API 1<br/>1 assinatura]
    pub --> hub2[Hub da API 2<br/>1 assinatura]
    hub1 --> c1[SSE usuário X<br/>corretora A]
    hub2 --> c2[SSE usuário X<br/>corretora A]
```

## Criar uma notificação

```ts
import * as notifications from '../notifications/notifications.service.js';

// Sem transação própria: grava e publica.
await notifications.create(ctx, {
  userId,
  type: 'RENEWAL_DUE',
  title: 'Renovação próxima',
  body: 'A apólice 123 vence em 30 dias.',
  link: `/renewals/${renewalId}`,
  dedupeKey: `renewal-due:${renewalId}:30`,
});

// Dentro de uma transação: grava junto e publica só depois do commit.
const events = await db.$transaction((tx) =>
  notifications.insertNotifications(tx, ctx.brokerageId, [item]),
);
await publishNotifications(events);
```

- **Deduplicação:** `@@unique([brokerageId, userId, dedupeKey])` com `ON CONFLICT DO NOTHING`.
  A mesma chave nunca gera duas notificações e não aborta a transação (jobs periódicos).
- **Publicação:** só depois do commit. Se o Redis falhar, a notificação continua no banco; só a
  entrega em tempo real se perde.

## Rotas

| Método | Caminho                              | Retorno                                  |
| ------ | ------------------------------------ | ---------------------------------------- |
| GET    | `/api/v1/notifications`              | Paginado; `?unreadOnly=true`             |
| GET    | `/api/v1/notifications/unread-count` | `{ count }`                              |
| PATCH  | `/api/v1/notifications/:id/read`     | A notificação (só o dono; outro → `404`) |
| POST   | `/api/v1/notifications/read-all`     | `{ updated }`                            |
| GET    | `/api/v1/notifications/stream`       | `text/event-stream`                      |

Todas exigem sessão e corretora ativa, e só mostram as notificações do próprio usuário na
corretora ativa.

## Stream SSE

```text
retry: 5000

: connected

event: notification
data: {"id":"…","type":"INVITATION_ACCEPTED","title":"Convite aceito","body":"…","link":"/settings/members","readAt":null,"createdAt":"…"}

: ping
```

- Headers: `Content-Type: text/event-stream; charset=utf-8`, `Cache-Control: no-cache, no-transform`,
  `Connection: keep-alive`, `X-Accel-Buffering: no` (`api/src/shared/http/sse.ts`).
- `: ping` a cada **20 s**, para proxies não fecharem a conexão.
- O stream vale para a corretora ativa **no momento da conexão**. Ao trocar de corretora, o
  frontend reconecta.
- Cada instância da API mantém **uma** assinatura Redis (`shared/notifications/notifications.hub.ts`)
  e entrega às conexões do mesmo `userId` **e** `brokerageId`.
- No shutdown, o hook `preClose` encerra todos os streams antes do `server.close()`; sem isso o
  encerramento esperaria cada conexão até o timeout.

Teste rápido (com o cookie de uma sessão):

```bash
curl -N -H "Cookie: brokia.session_token=<valor>" http://localhost:3333/api/v1/notifications/stream
```
