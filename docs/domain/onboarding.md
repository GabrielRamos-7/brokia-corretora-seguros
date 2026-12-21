# Onboarding, corretora, membros e convites

Regras do PRD (seções 8.1 e 8.2) como estão implementadas em `api/src/modules/brokerages` e
`api/src/modules/users`. Os contratos (schemas Zod) ficam em `packages/shared/src/contracts`.

## Cadastro da corretora

`POST /api/v1/onboarding/signup` é pública e limitada a **5 por hora por IP**.

```mermaid
sequenceDiagram
    autonumber
    participant W as Web
    participant A as API
    participant DB as PostgreSQL
    participant Q as Fila email
    W->>A: POST /onboarding/signup
    A->>A: valida (Zod): CNPJ, senha, termos
    A->>DB: e-mail ou CNPJ já usados? (409)
    A->>A: hash da senha (fora da transação)
    A->>DB: BEGIN
    A->>DB: User (não verificado) + Account 'credential'
    A->>DB: Brokerage + Member owner
    A->>DB: ramos, coberturas, funil do CRM
    A->>DB: AuditLog brokerage.signup
    A->>DB: COMMIT (qualquer falha desfaz tudo)
    A->>Q: e-mail de verificação
    A-->>W: 201 "Conta criada. Verifique seu e-mail…"
```

| Regra        | Implementação                                                                                                                                                              |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CNPJ         | `packages/shared/src/validators/cnpj.ts`: numérico e alfanumérico (12 caracteres `[0-9A-Z]` + 2 DV, valor `charCode − 48`). Gravado sem máscara e em maiúsculas.           |
| Plano        | Só `FREE` (`packages/shared/src/plans.ts`). Outro plano → `422` "Plano indisponível no momento."                                                                           |
| Duplicidade  | E-mail → `409` "E-mail já cadastrado…"; CNPJ → `409` "CNPJ já cadastrado na plataforma." Corrida entre checagem e insert também vira `409`.                                |
| Nome exibido | `name` = nome fantasia ou, sem ele, a razão social. `slug` = nome sem acentos + 6 caracteres aleatórios.                                                                   |
| Dados padrão | `modules/brokerages/default-data.ts`: 10 ramos com IOF, 27 coberturas (uma básica por ramo) e as 7 etapas do funil de vendas (um funil por corretora, sem tabela própria). |
| Verificação  | Depois do commit: `auth.api.sendVerificationEmail` com `callbackURL: '/verify-email?status=success'`. Se falhar, o cadastro vale e o login reenvia.                        |
| Login        | Bloqueado até a verificação (`403 EMAIL_NOT_VERIFIED`).                                                                                                                    |

## Corretora atual

| Rota                               | Quem            | Observação                                                                                                                        |
| ---------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/brokerages/current`   | todos os papéis | Dados cadastrais, plano e status.                                                                                                 |
| `PATCH /api/v1/brokerages/current` | owner, admin    | `cnpj`, `plan` e `status` são recusados (`400`). Campo vazio ou `null` limpa. `tradeName: null` volta o nome para a razão social. |
| `GET /api/v1/plans`                | pública         | Free habilitado; Pro e Enterprise "Em breve".                                                                                     |

## Papéis: quem gerencia quem

| Ação                    | owner                                    | admin                                                      |
| ----------------------- | ---------------------------------------- | ---------------------------------------------------------- |
| Convidar                | qualquer papel, exceto owner             | manager, staff, agent, producer                            |
| Alterar papel           | qualquer membro, exceto si mesmo         | só manager, staff, agent, producer, e só para esses papéis |
| Remover                 | qualquer membro, exceto owner            | só manager, staff, agent, producer                         |
| Transferir titularidade | sim (o alvo vira owner e ele vira admin) | não                                                        |

`manager` só lista membros. As regras ficam em `modules/users/member-rules.ts`; a matriz de
permissões continua sendo `packages/shared/src/auth/permissions.ts`.

Papéis `agent` e `producer` exigem `partnerId`: um cadastro de parceiro (`Partner`) **do tipo do
papel (`AGENT` ou `PRODUCER`), ativo, da corretora e sem usuário**. Tipo errado, cadastro inativo
ou de outra corretora respondem `422`; cadastro já vinculado a outro usuário responde `409`. Os
demais papéis não aceitam `partnerId` (`422`). A mesma verificação vale para convite e alteração
de papel (`assertPartnerAvailable`). Cada usuário tem no máximo um parceiro por corretora.
Sair desses papéis (ou trocar o cadastro) desfaz o vínculo. Remover um membro desfaz o vínculo e
tira a corretora das sessões abertas dele (a próxima requisição de tenant responde
`403 TENANT_REQUIRED`).

## Convites

```mermaid
stateDiagram-v2
    [*] --> pending: POST /invitations
    pending --> pending: reenvio (nova validade de 7 dias)
    pending --> expired: validade vencida
    expired --> pending: reenvio
    pending --> accepted: accept / accept-existing
    pending --> canceled: DELETE
    expired --> canceled: novo convite para o mesmo e-mail
    accepted --> [*]
    canceled --> [*]
```

`expired` não é gravado: é um convite `pending` com `expiresAt` vencido.

| Regra                      | Implementação                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Um pendente por e-mail     | `409`. Pedidos simultâneos são serializados por um advisory lock do PostgreSQL (`pg_advisory_xact_lock`) por corretora + e-mail.                       |
| E-mail que já é membro     | `409` "Este e-mail já faz parte da corretora."                                                                                                         |
| E-mail                     | Fila `email`, template `invitation`, link `APP_URL/invite/<id>`. O id (UUID aleatório) é o segredo do link.                                            |
| Reenvio                    | `202 { jobId, status: 'PENDING' }`; renova a validade. Convite aceito ou cancelado → `410`.                                                            |
| Cancelamento               | `204`; repetir é idempotente; convite aceito → `410`.                                                                                                  |
| Página pública             | `GET /invitations/:id/public`: nome da corretora, e-mail mascarado (`jo***@ex***.com`), papel, validade e `hasAccount`. 60 por hora por IP.            |
| Aceite com conta nova      | `POST /invitations/:id/accept` (pública, **10 por hora por IP**): cria o usuário já verificado, a associação e o vínculo. E-mail com conta → `409`.    |
| Aceite com conta existente | `POST /invitations/:id/accept-existing` (sessão, sem tenant): e-mail da sessão igual ao do convite (`403` se não). A corretora vira a ativa da sessão. |
| Convite usado ou vencido   | `410` "Este convite expirou ou já foi utilizado."                                                                                                      |
| Concorrência no aceite     | O convite só passa a `accepted` se ainda estiver pendente e válido (`updateMany` condicional); o segundo aceite recebe `410`.                          |
| Notificação                | Quem convidou recebe `INVITATION_ACCEPTED` (se ainda for membro), publicada depois do commit.                                                          |

## Acesso aos dados

`Brokerage`, `Member`, `Invitation`, `User` e `Session` não têm tenant (PRD, seção 7.6). Os
serviços usam o `basePrisma` com o comentário `// PLATFORM-SCOPE:` e **sempre** filtram pelo
`brokerageId` do contexto (rotas autenticadas) ou pelo id do convite (rotas públicas). Parceiros
(agentes e produtores), notificações e auditoria entram na mesma transação, com o `brokerageId` explícito.

## Auditoria

| Ação                                                 | Quando                        |
| ---------------------------------------------------- | ----------------------------- |
| `brokerage.signup`                                   | Cadastro                      |
| `brokerage.update`                                   | `PATCH /brokerages/current`   |
| `invitation.create` / `resend` / `cancel` / `accept` | Ciclo do convite              |
| `member.update_role`                                 | Alteração de papel ou vínculo |
| `member.transfer_ownership`                          | Transferência de titularidade |
| `member.remove`                                      | Remoção                       |

`GET /api/v1/audit-logs` (owner e admin) lista a auditoria da corretora ativa, com filtros por
ação, entidade, ator e período (`from`/`to` em datas de America/Sao_Paulo).
