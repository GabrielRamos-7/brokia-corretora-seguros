# Cadastros

Clientes, seguradoras, ramos, coberturas, agentes, produtores e itens cobertos (PRD, seções 8.3 a
8.6 e 9.4 a 9.7). São a base de propostas, apólices, comissões e CRM.

Cada módulo segue as quatro camadas (`routes`, `schemas`, `service`, `repository`). Os contratos
ficam em `packages/shared/src/contracts/`:

| Arquivo                   | Contratos                                                             |
| ------------------------- | --------------------------------------------------------------------- |
| `clients.ts`              | Clientes e o resumo de IA do detalhe                                  |
| `insurers.ts`             | Seguradoras                                                           |
| `lines.ts`                | Ramos e catálogo de coberturas                                        |
| `partners.ts`             | Agentes e produtores                                                  |
| `covered-items.ts`        | Itens cobertos                                                        |
| `covered-item-details.ts` | Schema de `details` por tipo de item e o cálculo do `identifier`      |
| `coverages.ts`            | Coberturas **contratadas** de um item (JSON da proposta e da apólice) |

## Permissões

| Recurso                         | Ler                                                        | Criar e editar        | Excluir                      |
| ------------------------------- | ---------------------------------------------------------- | --------------------- | ---------------------------- |
| Clientes                        | Todos (com escopo)                                         | Todos (com escopo)    | Owner, admin, manager        |
| Seguradoras, ramos e coberturas | Todos                                                      | Owner, admin, manager | Owner, admin, manager        |
| Agentes e produtores            | Owner, admin, manager, staff; agente e produtor com escopo | Owner, admin, manager | Owner, admin, manager        |
| Itens cobertos                  | Todos (com escopo)                                         | Todos (com escopo)    | Owner, admin, manager, staff |

Seguradoras, ramos e coberturas usam a mesma permissão `insurer` (D-73). A exclusão de parceiros
usa a ação `deactivate` da permissão `partner`, a única de remoção que a matriz tem.

## Escopo de carteira

Agente e produtor só enxergam a própria carteira. Registro fora dela responde `404`, nunca `403`.

```mermaid
flowchart LR
    A[Agente] -->|parentId| P1[Produtor 1]
    A -->|parentId| P2[Produtor 2]
    P1 -->|producerId| C1[Clientes]
    P2 -->|producerId| C2[Clientes]
    C1 --> I1[Itens cobertos]
    C2 --> I2[Itens cobertos]
    D[Produtor direto da corretora] --> C3[Clientes]
```

| Recurso        | `agent`                                  | `producer`                |
| -------------- | ---------------------------------------- | ------------------------- |
| Clientes       | `producer.parentId = agentId`            | `producerId = producerId` |
| Itens cobertos | o mesmo filtro, aplicado ao cliente dono | idem                      |
| Parceiros      | o próprio cadastro e os produtores dele  | só o próprio cadastro     |

Sem vínculo (usuário `agent` ou `producer` sem cadastro ativo), o escopo é vazio: as listas voltam
sem registros e a criação de clientes responde `403`. Inativar o cadastro tem o mesmo efeito para o
usuário vinculado; reativar devolve o acesso.

## Clientes

- **Documento:** CPF para pessoa física e CNPJ (numérico ou alfanumérico) para jurídica, gravado
  sem máscara. Único por corretora (`409` "A client with this CPF/CNPJ already exists in this
  brokerage."); o mesmo documento pode existir em outra corretora.
- **Campos por tipo (D-101):** `birthDate` só em PF; `tradeName` e `stateRegistration` só em PJ.
  O campo do outro tipo é aceito e gravado como `null`.
- **`type` e `document` não mudam:** o `PATCH` recusa os dois com `400`.
- **Produtor responsável** (`resolveResponsibleProducer`, reusado por propostas e negociações):

  | Papel      | Regra                                                             |
  | ---------- | ----------------------------------------------------------------- |
  | `producer` | sempre o produtor do próprio usuário (o valor enviado é ignorado) |
  | `agent`    | obrigatório e precisa ser um produtor ativo do agente (`422`)     |
  | demais     | opcional; se vier, produtor ativo da corretora (`422`)            |

  Ao editar, um produtor que não mudou não é revalidado (pode ter ficado inativo depois).

- **Inativação:** `status: INACTIVE` impede novas propostas e negociações (regra aplicada nesses
  módulos).
- **Exclusão:** só sem itens cobertos, propostas, apólices, sinistros, negociações e anexos (`409`
  "The client has linked records; deactivate it instead of deleting."). A auditoria guarda o snapshot `before`.
- **Detalhe:** traz o agente do produtor, os contadores de vínculos e `aiSummary` (gerado na
  Sprint 19; `null` até lá).

## Seguradoras

- `name` único por corretora, sem diferenciar maiúsculas; `cnpj` opcional, válido e único.
- `defaultCommissionRatePercent` entre 0,01 e 100, em string com 2 casas (`"15.50"`).
- Exclusão só sem propostas, apólices e negociações (`409` "Record in use; deactivate it instead of
  deleting.").

## Ramos e coberturas

- **Ramo:** `code` de 2 a 10 caracteres `[A-Z0-9_]` (minúsculas são convertidas) e `name` únicos
  por corretora; `iofRatePercent` entre 0 e 100.
- **Cobertura:** pertence a um ramo (que não muda depois); `code` único dentro do ramo.
- **Cobertura básica:** cada ramo tem **uma** cobertura básica ativa (`isBasic`), que todo item de
  proposta do ramo deve incluir. Marcar uma segunda responde `422`; para trocar, desmarque a atual.
- **Inativos** somem dos seletores de novas propostas e continuam nos registros antigos.
- **Exclusão:**
  - ramo só sem propostas, apólices e negociações; o catálogo de coberturas do ramo é removido
    junto;
  - cobertura só se nenhum item de proposta ou de apólice a contratou (busca no JSON
    `coverages` com `array_contains`).

## Agentes e produtores

Uma tabela `Partner` com `kind` `AGENT` ou `PRODUCER` (D-89), exposta em `/api/v1/partners`.

- **Hierarquia:** `parentId` só em produtor e aponta para um agente ativo da corretora; sem ele, o
  produtor trabalha direto para a corretora. O banco garante que só `PRODUCER` tem pai.
- **Tipo e documento:** produtor é sempre pessoa física (`422` para PJ). Documento opcional, CPF ou
  CNPJ conforme o tipo (formato inválido → `400`) e único entre todos os parceiros da corretora
  (`409`). Trocar o tipo revalida o documento atual.
- **Limite de 100%:** `agente.commissionSharePercent + produtor.commissionSharePercent ≤ 100`,
  validado ao criar ou editar o produtor, ao trocar o agente dele, ao reativá-lo e ao editar o
  percentual do agente (contra o maior percentual entre os produtores ativos dele). Violação →
  `422` "The agent and producer payout shares cannot add up to more than 100% of the commission."
- **Percentuais não retroagem:** mudar valores não altera propostas, apólices, comissões ou
  repasses existentes.
- **Vínculo de usuário:** pelo aceite de convite (módulo de membros) ou por `PATCH { userId }`, com
  um membro da corretora de papel correspondente (`agent`/`producer`, senão `422`) e ainda sem
  vínculo (`409`). `userId: null` desfaz o vínculo. Cadastro inativo não recebe vínculo.
- **Exclusão:** agente com produtores → `409`; parceiro com clientes, propostas, apólices,
  negociações ou repasses → `409`.
- **Detalhe de agente:** traz a lista dos produtores dele.

## Itens cobertos

- **Dono e tipo imutáveis:** `clientId` e `type` não mudam (`PATCH` recusa com `400`). O cliente
  precisa estar no escopo de quem cadastra (`404`).
- **`details` por tipo (D-100):** obrigatório só o que identifica o item; os demais campos são
  opcionais, mas têm o formato validado quando vêm. Campos desconhecidos → `400`.

  | Tipo        | Obrigatório            | Outros campos                                                         |
  | ----------- | ---------------------- | --------------------------------------------------------------------- |
  | `VEHICLE`   | placa **ou** chassi    | marca, modelo, anos de fabricação e modelo, código FIPE, uso          |
  | `PROPERTY`  | CEP e número           | logradouro, complemento, bairro, cidade, UF, tipo de imóvel, ocupação |
  | `TRAVEL`    | destino                | ida, volta (não antes da ida), número de viajantes                    |
  | `LIFE`      | nome e CPF do segurado | data de nascimento                                                    |
  | `EQUIPMENT` | descrição              | marca, número de série, valor estimado                                |
  | `CARGO`     | descrição              | origem, destino, valor estimado                                       |
  | `LIABILITY` | descrição              | atividade                                                             |
  | `OTHER`     | descrição              | —                                                                     |

  Placa aceita os formatos antigo e Mercosul, com ou sem hífen; chassi tem 17 caracteres sem I, O e
  Q. Valores em dinheiro são strings decimais.

- **`identifier`:** gerado pela API para busca: placa sem hífen (ou chassi), `CEP+número` ou CPF da
  vida; `null` nos demais tipos. A busca `q` procura na descrição e no início do identificador.
- **Edição:** `details` substitui os detalhes inteiros e é validado pelo schema do tipo do item. A
  mudança aparece em todas as propostas e apólices do item; o histórico fica na auditoria.
- **Exclusão:** só se o item não estiver em nenhuma proposta ou apólice (`409`).

## Auditoria

Toda mutação grava `AuditLog` na mesma transação, só com os campos alterados:
`client.*`, `insurer.*`, `line.*`, `coverage.*`, `partner.*` e `covered_item.*` (`create`,
`update`, `delete`).

## Documentação das rotas

Todas as rotas têm `tags` e `summary` em inglês no `/api/docs`. Os erros próprios de cada recurso
(`409`, `422` e o `404` do cliente nos itens cobertos) são declarados na rota com
`errorResponses()` (`shared/http/error-responses.ts`). O plugin do Swagger completa os comuns:
`400` em rotas com entrada, `401` e `403` fora das rotas públicas, `404` em rotas com `:id`, `429`
em todas, `204` nas exclusões e as descrições dos status em inglês.

## Seed de demonstração

`pnpm db:seed` (ou `node dist/scripts/seed.js` em produção, com `ALLOW_PRODUCTION_SEED=true`) cria,
com `faker.seed(20261220)`:

- o superadmin `superadmin@brokia.digital`;
- 3 corretoras (Alfa Corretora, Beta Seguros, Gama Proteção) com 10 usuários cada, no padrão
  `<papel>@<corretora>.demo.brokia.digital`: `owner`, `admin`, `manager`, `staff`, `agent1`,
  `agent2` e `producer1` a `producer4`;
- por corretora: 8 seguradoras (1 inativa), 2 agentes (PF com usuário e PJ sem usuário),
  6 produtores (4 com usuário), 120 clientes (70% PF, alguns inativos, 5 CPFs repetidos entre as
  corretoras) e 200 itens cobertos de todos os tipos, incluindo uma frota de 8 veículos.

O usuário `agent2` de cada corretora fica sem cadastro vinculado, para demonstrar o escopo vazio.
Todos usam a senha de `SEED_USER_PASSWORD` (obrigatória, nunca versionada) e têm o e-mail
verificado; nenhum e-mail é enviado. Corretoras e usuários são criados com o cliente base; os
cadastros passam pelos serviços com o contexto de sistema. Se a Alfa Corretora já existe, o seed
termina sem alterar nada. As próximas sprints estendem o seed com propostas, apólices, comissões e
CRM.
