// Mensagens de validação dos formulários (PRD, seção 5.5): locale pt-BR do Zod 4 e, por cima,
// textos mais diretos para os casos comuns. Mensagens definidas nos próprios schemas (ex.: "CNPJ
// inválido.") têm precedência e não passam por aqui.
import { z } from 'zod';

let configured = false;

export function configureZod() {
  if (configured) return;
  configured = true;
  z.config(z.locales.ptBR());
  z.config({
    customError: (issue) => {
      if (issue.code === 'invalid_type' && issue.input === undefined) return 'Campo obrigatório.';
      if (issue.code === 'too_small' && issue.origin === 'string') {
        return Number(issue.minimum) <= 1
          ? 'Campo obrigatório.'
          : `Informe ao menos ${issue.minimum} caracteres.`;
      }
      if (issue.code === 'too_big' && issue.origin === 'string') {
        return `Use no máximo ${issue.maximum} caracteres.`;
      }
      if (issue.code === 'invalid_format' && issue.format === 'email') return 'E-mail inválido.';
      return undefined; // segue o locale pt-BR
    },
  });
}
