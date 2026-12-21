# Erros e idioma

A API responde **em inglês**: mensagens de erro, validações dos contratos e a documentação das
rotas em `/api/docs` (tags, resumos, descrições e status). A interface do Brokia é em pt-BR, então
o web traduz as mensagens antes de mostrá-las.

## Formato

Toda resposta de erro de `/api/v1` segue o envelope único:

```json
{
  "error": {
    "code": "CONFLICT",
    "message": "A client with this CPF/CNPJ already exists in this brokerage.",
    "details": null
  }
}
```

| Campo     | Uso                                                                                             |
| --------- | ----------------------------------------------------------------------------------------------- |
| `code`    | Chave estável para a lógica do cliente (`NOT_FOUND`, `CONFLICT`, `BUSINESS_RULE_VIOLATION`...)  |
| `message` | Texto em inglês, fixo por regra                                                                 |
| `details` | Em `400 VALIDATION_ERROR`, lista `{ path, message }` por campo (`body.`, `query.` ou `params.`) |

Os códigos e os status estão na tabela da seção 5.5 do PRD. As respostas de `/api/auth/*` (Better
Auth) trazem o `code` do Better Auth e o mesmo envelope.

## O que fica em português

Só o que é conteúdo do produto, não erro nem documentação:

- e-mails (`shared/email/templates`) e textos de notificações;
- rótulos de exibição (`ROLE_LABELS`, tipos de pessoa e de item, planos);
- dados padrão de cada corretora (ramos, coberturas e etapas do funil) e dados do seed;
- logs, mensagens de CLI e comentários do código.

## Como o web mostra os erros

`web/lib/api-messages.ts` traduz as mensagens da API para pt-BR, pelo texto da mensagem:

- `toApiError` traduz `error.message` e cada mensagem de `details`; mensagem desconhecida vira o
  texto genérico ("Não foi possível concluir. Tente novamente.") e, em campo, "Valor inválido.";
- o componente `Field` traduz as mensagens dos contratos de `@brokia/shared` quando um formulário
  usa o mesmo schema da API (mensagem que já nasce em pt-BR no web passa sem alteração);
- erros do Better Auth continuam traduzidos pelo `code` em `web/lib/auth-errors.ts`.

::: warning Ao criar uma mensagem nova
Escreva em inglês na API (ou em `@brokia/shared`) e acrescente a tradução em
`web/lib/api-messages.ts`. Mensagens com valores variáveis entram em `PATTERNS`, com expressão
regular.
:::

## Documentação das rotas

Todas as rotas têm `tags` e `summary` em inglês. Os erros próprios de cada recurso (`409`, `422`...)
são declarados na rota com `errorResponses()` (`shared/http/error-responses.ts`); o plugin do
Swagger completa os comuns (`400`, `401`, `403`, `404`, `429`), o `204` das exclusões e as
descrições dos status.
