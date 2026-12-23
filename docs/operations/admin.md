# Administração da plataforma

Área do superadmin (equipe Brokia) para operar a plataforma sem acesso ao servidor: corretoras,
usuários, leitura de dados de tenant, auditoria global e filas. Regras no PRD, seções 8.20 e 8.21;
rotas na seção 9.19.

## Quem é superadmin

- É o `User.role = 'admin'` do plugin `admin` do Better Auth. Não é membro de corretora e não
  precisa de corretora ativa.
- O primeiro é criado pelo script (a senha é lida do stdin, nunca de argumento):

```bash
pnpm --filter @brokia/api admin:create-superadmin --email voce@exemplo.com --name "Seu Nome"
```

- O seed de demonstração cria `superadmin@brokia.digital` com a `SEED_USER_PASSWORD`.
- Impersonação é desabilitada: os endpoints do plugin não são expostos e uma sessão impersonada é
  recusada pelo hook de autenticação.

## Acesso às rotas

Todas as rotas de `api/src/modules/admin/admin.routes.ts` exigem superadmin: o plugin força
`config.access = 'superadmin'` num hook `onRoute`, então uma rota nova ali nunca fica aberta para
membros de corretora. O hook monta o `PlatformContext` (`request.platformCtx`) e as consultas usam o
cliente base (`// PLATFORM-SCOPE: admin`).

| Situação                        | Resposta |
| ------------------------------- | -------- |
| Sem sessão                      | `401`    |
| Sessão de usuário comum         | `403`    |
| Sessão de superadmin            | `200`    |
| Sessão impersonada ou bloqueada | `403`    |

## Rotas

| Método | Caminho                          | O que faz                                                            |
| ------ | -------------------------------- | -------------------------------------------------------------------- |
| GET    | `/api/v1/admin/metrics`          | Corretoras por status e plano, usuários, apólices vigentes e filas   |
| GET    | `/api/v1/admin/brokerages`       | Lista com busca, filtros, ordenação e contadores                     |
| GET    | `/api/v1/admin/brokerages/:id`   | Detalhe: cadastro, dono, contadores e última atividade (auditado)    |
| PATCH  | `/api/v1/admin/brokerages/:id`   | Suspender/reativar (`status`) e trocar o plano (`plan`)              |
| GET    | `/api/v1/admin/users`            | Lista com busca e filtros (corretora, papel de plataforma, bloqueio) |
| POST   | `/api/v1/admin/users/:id/ban`    | Bloqueia e revoga as sessões                                         |
| POST   | `/api/v1/admin/users/:id/unban`  | Desbloqueia (idempotente)                                            |
| GET    | `/api/v1/admin/entities/:entity` | Leitura de registros de tenant (allowlist, auditada)                 |
| GET    | `/api/v1/admin/audit-logs`       | Auditoria global com filtros                                         |
| GET    | `/api/admin/queues`              | Bull Board (fora do `/api/v1`)                                       |

Os contratos estão em `packages/shared/src/contracts/admin.ts`.

### Métricas

`queues` traz, por fila (`email`, `ai`, `reports`, `maintenance`), os contadores `waiting`,
`active`, `delayed`, `failed` e `completed`. Se o Redis não responder em 3 s, `queues` vem `null` e
o resto das métricas sai normalmente.

### Corretoras

- `q` procura no nome, na razão social e no CNPJ (com ou sem máscara, a partir de 3 caracteres).
- Filtros: `status` (`ACTIVE`, `SUSPENDED`), `plan` (`FREE`, `PRO`, `ENTERPRISE`), `createdFrom` e
  `createdTo` (datas em America/Sao_Paulo). Ordenação: `createdAt`, `name`, `legalName`.
- Contadores da lista: membros, clientes e apólices vigentes. O detalhe acrescenta propostas (sem as
  excluídas), apólices, sinistros, negociações, convites pendentes e membros por papel.

**Suspender** (`{ "status": "SUSPENDED" }`):

- os membros recebem `403 BROKERAGE_SUSPENDED` já na próxima requisição (o hook relê o status da
  corretora a cada requisição);
- a corretora sai dos jobs periódicos, porque o fan-out só lista corretoras `ACTIVE`;
- reativar (`ACTIVE`) devolve o acesso sem mais nada a fazer.

O plano pode ser trocado para qualquer código (inclusive os que ainda aparecem como "Em breve" no
cadastro), sem limites aplicados no MVP. Enviar o mesmo valor que já está gravado não escreve nem
audita nada.

### Usuários

- `q` procura no nome e no e-mail; `brokerageId` filtra por associação; `role=admin` lista os
  superadmins; `banned=true` lista bloqueios em vigor (bloqueio vencido conta como desbloqueado).
- Cada item traz as associações (corretora e papel) e o número de sessões válidas.

**Bloquear** (`{ "reason": "...", "expiresAt": "2027-01-31T23:59:59-03:00" }`):

- grava `banned`, `banReason` e `banExpires` e apaga todas as sessões do usuário, na mesma transação
  da auditoria. É a mesma escrita do `banUser` do plugin `admin`;
- sem `expiresAt` (ou com `null`) o bloqueio não tem fim; data no passado → `422`;
- bloquear a si mesmo → `422`;
- o usuário perde o acesso na hora (a API valida a sessão no banco a cada requisição) e não consegue
  entrar de novo: o Better Auth recusa o login com `403`.

**Desbloquear** limpa os três campos. Num usuário sem bloqueio não muda nada e não audita.

### Entidades (somente leitura)

`entity` precisa estar na allowlist:

`clients`, `proposals`, `policies`, `endorsements`, `claims`, `renewals`, `commissions`, `deals`,
`agents`, `producers`, `insurers`. Qualquer outro valor → `400`.

| Filtro        | Regra                                                                          |
| ------------- | ------------------------------------------------------------------------------ |
| `brokerageId` | Corretora; inexistente devolve página vazia                                    |
| `q`           | Número, nome, título ou cliente, conforme a entidade                           |
| `status`      | Status da entidade (aceita minúsculas); inválido → `400`                       |
| `from`, `to`  | Período sobre a data de criação (America/Sao_Paulo)                            |
| Negociações   | Sem coluna de status: `OPEN`, `WON` e `LOST` são derivados de `wonAt`/`lostAt` |

Cada item tem só campos de resumo: `reference` (número, nome ou título), `description` (cliente,
seguradora, tipo), `status`, `amount`, `date` e a corretora. Documentos aparecem só com os 4 últimos
dígitos; observações, contatos e dados do item segurado não saem. Para investigar a fundo, use a
auditoria e o Bull Board.

### Auditoria global

Mesmos filtros do log da corretora (`action`, `entityType`, `entityId`, `actorUserId`, `from`,
`to`) mais `brokerageId`. Cada item traz a corretora (`null` nas ações de plataforma, como
`admin.user.ban`).

## Telas

A área fica em `web/app/(admin)/admin/*`, com moldura própria (`components/admin/admin-shell.tsx`):
a mesma barra lateral da aplicação com os itens de `admin-nav.ts`, pílula "Plataforma" e "Voltar à
corretora" na barra superior. O layout lê `/me` no servidor: sem sessão vai para
`/login?next=/admin`, quem não é superadmin vai para `/dashboard`. As páginas têm `noindex` e o
`robots.txt` também exclui `/admin`.

| Tela                     | O que faz                                                                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/admin`                 | Métricas: corretoras (destaque), usuários, sessões ativas, bloqueados, suspensas, apólices vigentes, novas; planos; contadores das filas                     |
| `/admin/brokerages`      | Busca (nome, razão social, CNPJ), filtros de status, plano e período de cadastro, ordenação por nome ou data                                                 |
| `/admin/brokerages/[id]` | Cadastro, volume, dono e equipe por papel; "Suspender"/"Reativar" com confirmação; troca de plano; atalhos para usuários, entidades e auditoria da corretora |
| `/admin/users`           | Busca, filtros de papel na plataforma e bloqueio; bloquear (motivo obrigatório, data final opcional) e desbloquear. Sem ação na própria linha                |
| `/admin/entities`        | Escolha da entidade (11 da allowlist), busca, status da entidade, período e corretora. Cada consulta gera `admin.read`                                       |
| `/admin/audit-logs`      | Auditoria global com filtros de ação, entidade, período, corretora, ator e registro; detalhe com antes e depois                                              |
| Filas (Bull Board)       | Item da barra lateral que abre `/api/admin/queues` em outra aba                                                                                              |

- **Filtro por corretora.** As telas aceitam `?brokerageId=` (vindo do detalhe da corretora) e
  mostram um chip com o nome e um botão para limpar.
- **Superadmin sem corretora.** O `/dashboard` redireciona para `/admin`; a escolha de corretora
  mostra "Conta da plataforma" com o atalho para a administração. Com corretoras, o menu do usuário
  tem "Administração".
- **Corretora suspensa.** Qualquer `403 BROKERAGE_SUSPENDED` (consulta ou ação) invalida o `/me` no
  `QueryClient`, e a área logada troca para a tela "Corretora suspensa" sem recarregar.
- **Auditoria da corretora.** `/settings/audit` usa a mesma tabela e o mesmo detalhe
  (`components/domain/audit/*`) sobre `GET /audit-logs`, para quem tem `auditLog:read` (dono e
  admin). Os rótulos das ações e entidades ficam em `web/lib/audit.ts`; uma ação nova da API precisa
  entrar em `AUDIT_ACTIONS` e ganhar tradução.

## O que é auditado

| Ação                                                    | Quando                                                                              |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `admin.read`                                            | Detalhe de corretora e cada consulta de entidades (com filtros, total e devolvidos) |
| `admin.brokerage.suspend`, `admin.brokerage.reactivate` | Mudança de status                                                                   |
| `admin.brokerage.plan_change`                           | Mudança de plano                                                                    |
| `admin.user.ban`, `admin.user.unban`                    | Bloqueio (com o número de sessões revogadas) e desbloqueio                          |

Todas com `actorType = 'superadmin'`, IP, user agent e `requestId`. As ações com corretora aparecem
também no log da própria corretora (`GET /api/v1/audit-logs`), então o dono vê quando a equipe
Brokia consultou ou alterou os dados dela.

Na Sprint 21 a cobertura de auditoria dos módulos foi revista. Entraram:

| Ação                                                                | Onde                                                               |
| ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `ai_summary.request`                                                | Pedido de resumo com IA aceito (na transação da reserva)           |
| `chat_session.create`, `chat_session.rename`, `chat_session.delete` | Sessões de chat, só com o id (o título pode ser texto da mensagem) |
| `auth.password_change`, `auth.password_reset`                       | Hook `databaseHooks.account.update.after` do Better Auth           |
| `installment.mark_overdue`                                          | Também quando o seed marca parcelas vencidas                       |

Ficam de fora, de propósito: marcar notificações como lidas (estado pessoal, não negócio), as
mensagens do chat (o conteúdo nunca é auditado), e as transições internas dos jobs de resumo e de
exportação (o pedido já é auditado e o resultado vira notificação).

## Filas e manutenção

- **Bull Board** em `/api/admin/queues`, com as mesmas regras de acesso.
- **`sessions.cleanup`** (scheduler `sessions-cleanup`, `0 3 * * *`): apaga sessões com
  `expiresAt` vencido e verificações expiradas (links de verificação de e-mail e de redefinição de
  senha). Rodar de novo não apaga nada além do que já venceu.

## Seed de demonstração

`pnpm db:seed` (exige `SEED_USER_PASSWORD`; em produção, também `ALLOW_PRODUCTION_SEED=true`) cria,
em banco limpo e em cerca de 3 minutos:

| Por corretora (Alfa, Beta, Gama)                                                                        |
| ------------------------------------------------------------------------------------------------------- |
| 10 usuários (owner, admin, manager, staff, 2 agentes, 4 produtores)                                     |
| 2 agentes e 6 produtores, 8 seguradoras (1 inativa)                                                     |
| 120 clientes (70% PF), 200 itens de todos os tipos com uma frota de 8 veículos                          |
| ~190 propostas em todos os status, ~115 apólices (vigentes, vencidas, canceladas, renovadas, a iniciar) |
| Parcelas pagas, pendentes e vencidas                                                                    |
| ~25 endossos de todos os tipos e status, 40 sinistros, ~30 renovações em todos os status                |
| Comissões liquidadas, pendentes e canceladas, estornos e repasses pagos                                 |
| 60 negociações (8 ganhas, 6 perdidas) com atividades                                                    |
| ~50 notificações (parcela vencida, renovação, boas-vindas, convite), parte lidas                        |
| 2 conversas de chat (dono e gerente)                                                                    |

Mais o superadmin `superadmin@brokia.digital`. Datas vão de 18 meses atrás a 6 meses à frente.
Se a "Alfa Corretora" já existe, o seed só completa as etapas que faltam em cada corretora de
demonstração (banco criado por uma sprint anterior) e, se não falta nada, termina sem alterar nada.
