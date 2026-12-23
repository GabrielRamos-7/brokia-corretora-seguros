# Autenticação, contexto e permissões

Este documento descreve como a API identifica o usuário, define a corretora (tenant) de cada
operação e decide o que cada papel pode fazer. Regra central: **fechado por padrão**. Sem
sessão, sem corretora ou sem permissão, a operação falha.

## Peças

| Peça                   | Arquivo                                          | Papel                                                                    |
| ---------------------- | ------------------------------------------------ | ------------------------------------------------------------------------ |
| Better Auth            | `api/src/shared/auth/better-auth.ts`             | Login, sessão, verificação de e-mail, redefinição de senha, corretoras   |
| Handler HTTP           | `api/src/core/plugins/auth.ts`                   | Monta `/api/auth/*` com allowlist, rate limits e mensagens em inglês     |
| Hook de contexto       | `api/src/core/hooks/auth-context.ts`             | `requireAuth`, `requireTenant`, `requireSuperadmin`; padrão de `/api/v1` |
| Resolução do contexto  | `api/src/shared/context/resolve-user-context.ts` | Usuário, associação, status da corretora e vínculos (HTTP e jobs)        |
| Permissões             | `packages/shared/src/auth/permissions.ts`        | Matriz papel × recurso × ação (fonte única)                              |
| Autorização no serviço | `api/src/shared/auth/assert-can.ts`              | `assertCan(ctx, recurso, ação)` → `403`                                  |
| Escopo de carteira     | `api/src/shared/auth/portfolio-scope.ts`         | `buildPortfolioScope(ctx)` para agentes e produtores                     |
| Auditoria              | `api/src/shared/audit/audit.service.ts`          | `audit.record` na transação, sem dados sensíveis                         |
| Superadmin             | `api/src/scripts/create-superadmin.ts`           | Bootstrap do primeiro superadmin (senha pelo stdin)                      |

## Sessão

- Login só por e-mail e senha (10 a 128 caracteres, hash scrypt do Better Auth).
- Cadastro público desligado: `POST /api/auth/sign-up/email` responde `400`. Contas nascem pelo
  onboarding da corretora ou pelo aceite de convite.
- E-mail precisa estar verificado. Login sem verificação responde `403 EMAIL_NOT_VERIFIED` e
  reenvia o link (o frontend deve mandar `callbackURL` no login).
- Sessão de 7 dias, renovada a cada 24 h de uso. Cookies `httpOnly`, `SameSite=Lax`, prefixo
  `brokia.`; em produção `Secure` e prefixo `__Secure-`.
- O token da sessão nunca aparece em corpo JSON (é removido das respostas de sign-in e
  get-session): ele vive só no cookie.
- Redefinição de senha: link de uso único válido por 1 hora; a resposta é a mesma exista ou não o
  e-mail; ao redefinir, todas as sessões do usuário são revogadas.
- `cookieCache` de 5 minutos atende só o `get-session` do frontend. O hook da API sempre valida a
  sessão no banco (`disableCookieCache`), então sign-out, banimento e revogação valem na hora.
- Impersonação desligada: os endpoints respondem `403` e sessões impersonadas são recusadas.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário (web)
    participant A as /api/auth/* (core/plugins/auth.ts)
    participant BA as Better Auth
    participant DB as PostgreSQL
    participant W as worker

    U->>A: POST /api/auth/sign-in/email
    A->>A: allowlist + rate limit (10/min por IP)
    A->>BA: Request (IP do cliente no header interno)
    BA->>DB: confere senha, cria Session
    BA->>DB: hook: corretora ativa = associação mais recente
    BA->>DB: hook: AuditLog auth.login
    BA-->>A: 200 + Set-Cookie
    A-->>U: 200 (sem token no corpo) + cookies
    Note over BA,W: Verificação e redefinição enfileiram e-mails (email.send)
```

## Endpoints do Better Auth expostos

Só os endpoints abaixo chegam ao Better Auth; qualquer outro caminho em `/api/auth/*` responde
`404`. A lista fica em `AUTH_ALLOWLIST` e é a mesma usada para montar o OpenAPI (tag
"Autenticação" em `/api/docs`).

| Método | Caminho                             | Rate limit         |
| ------ | ----------------------------------- | ------------------ |
| POST   | `/api/auth/sign-in/email`           | 10/min por IP      |
| POST   | `/api/auth/sign-out`                | global             |
| GET    | `/api/auth/get-session`             | global             |
| POST   | `/api/auth/request-password-reset`  | 5 a cada 15 min/IP |
| GET    | `/api/auth/reset-password/{token}`  | global             |
| POST   | `/api/auth/reset-password`          | global             |
| GET    | `/api/auth/verify-email`            | global             |
| POST   | `/api/auth/send-verification-email` | 5 a cada 15 min/IP |
| POST   | `/api/auth/change-password`         | global             |
| POST   | `/api/auth/organization/set-active` | global             |
| GET    | `/api/auth/organization/list`       | global             |

Erros de `/api/auth/*` trazem o formato do Better Auth (`code`, `message`, lido pelo
`better-auth/react`) e o envelope padrão da API (`error`), com a mesma mensagem, em inglês (o web traduz pelo `code`):

```json
{
  "code": "INVALID_EMAIL_OR_PASSWORD",
  "message": "Invalid email or password.",
  "error": {
    "code": "INVALID_EMAIL_OR_PASSWORD",
    "message": "Invalid email or password.",
    "details": null
  }
}
```

## Contexto de cada requisição em `/api/v1`

Toda rota de `/api/v1` passa pelo hook `onRequest` registrado em `registerAuthContext`. O nível de
acesso vem do `config` da rota:

| `config` da rota           | Exige                                                | Monta                 |
| -------------------------- | ---------------------------------------------------- | --------------------- |
| (nada)                     | sessão + corretora ativa + associação + não suspensa | `request.ctx`         |
| `{ access: 'session' }`    | só sessão válida (ex.: `/me`)                        | `request.authSession` |
| `{ access: 'superadmin' }` | sessão com `User.role = 'admin'`                     | `request.platformCtx` |
| `{ public: true }`         | nada (declaração explícita)                          | —                     |

```mermaid
flowchart TD
    R[Requisição /api/v1] --> P{config.public?}
    P -- sim --> H[Handler]
    P -- não --> S{Sessão válida no banco?}
    S -- não --> E401[401 UNAUTHENTICATED]
    S -- sim --> B{Usuário bloqueado ou sessão impersonada?}
    B -- sim --> E403[403 FORBIDDEN]
    B -- não --> A{config.access}
    A -- session --> H
    A -- superadmin --> SA{User.role = admin?}
    SA -- não --> E403
    SA -- sim --> H
    A -- tenant --> T{activeBrokerageId e Member?}
    T -- não --> TR[403 TENANT_REQUIRED]
    T -- sim --> SU{Corretora suspensa?}
    SU -- sim --> BS[403 BROKERAGE_SUSPENDED]
    SU -- não --> CTX[request.ctx] --> H
```

- O `brokerageId` vem **sempre** de `session.activeBrokerageId`. Valores enviados em body, query ou
  header são ignorados.
- Papel, associação, vínculos de agente/produtor e status da corretora são relidos do banco a cada
  requisição.
- A troca de corretora é feita por `POST /api/auth/organization/set-active`, que confere a
  associação. Na criação da sessão, a corretora ativa é a associação mais recente do usuário.
- `requestId`, `userId` e `brokerageId` entram nos logs via `setLogContext` (só para logs, nunca para
  decidir acesso).

## Papéis e permissões

A matriz da seção 2.3 do PRD está codificada em `packages/shared/src/auth/permissions.ts` com
`createAccessControl` do Better Auth. O mesmo objeto é usado:

1. pelo plugin `organization` do Better Auth;
2. por `assertCan(ctx, recurso, ação)` em cada serviço (`403` quando o papel não tem a ação);
3. pelo frontend, via `permissions` de `GET /api/v1/me`, só para esconder botões.

"Própria" na matriz significa: o papel tem a ação e o serviço restringe os registros pelo escopo de
carteira. Regras por registro ("só as que criou", "admin não altera o dono") ficam nos serviços.

| Papel                                                  | Escopo de carteira                                           |
| ------------------------------------------------------ | ------------------------------------------------------------ |
| `owner`, `admin`, `manager`, `staff` e jobs (`system`) | `all`                                                        |
| `agent`                                                | `agent` (sem `Partner` AGENT ativo vinculado → `none`)       |
| `producer`                                             | `producer` (sem `Partner` PRODUCER ativo vinculado → `none`) |

Registro fora do tenant ou do escopo responde `404`, nunca `403`, para não revelar que existe.

## Superadmin

- É o `User.role = 'admin'` do plugin `admin` do Better Auth; não depende de corretora.
- Acessa o Bull Board (`/api/admin/queues`) e as rotas `/api/v1/admin/*` (Sprint 21). Outros
  usuários recebem `403`; sem sessão, `401`. Detalhes em
  [Administração da plataforma](../operations/admin).
- O primeiro é criado pelo script (a senha é lida do stdin, nunca de argumento):

```bash
pnpm --filter @brokia/api admin:create-superadmin --email voce@exemplo.com --name "Seu Nome"
```

Se o e-mail já tem conta, o script só promove o usuário (a senha não muda). A ação é auditada.

## Documentação da API

`/api/docs` e `/api/docs/openapi.json` são públicos em desenvolvimento e exigem sessão válida em
produção (`401` sem sessão). Com `API_DOCS_ENABLED=false` a rota não existe.

O Better Auth recusa com `403 INVALID_ORIGIN` todo `POST` cuja origem não esteja em
`BETTER_AUTH_TRUSTED_ORIGINS`. Em desenvolvimento os docs rodam em `http://localhost:3333`, então essa
origem entra na lista (já está no `.env.example`) para o "Test Request" do Scalar funcionar. Em
produção os docs ficam no mesmo domínio do app e nada muda.

## Auditoria

- `audit.record(tx, ctx, { action, entityType, entityId, before, after })` grava na mesma
  transação da mutação; `changes` guarda só os campos alterados.
- Chaves sensíveis (senha, tokens, `storageKey`, `secret`, conteúdo) são sempre substituídas por
  `[REDACTED]`.
- Login gera `auth.login`; troca e redefinição de senha geram `auth.password_change` e
  `auth.password_reset` (hook `databaseHooks.account.update.after`, só o fato, nunca o hash).
- Ações de plataforma usam `audit.recordPlatform` ou `audit.recordSuperadmin`; leituras de dados de
  tenant pelo superadmin geram `admin.read`.
- Logs do Better Auth passam pelo pino só com nome e primeira linha de cada erro: erros do Prisma
  trazem os dados da operação (como o token da sessão) e nunca vão para o log.
