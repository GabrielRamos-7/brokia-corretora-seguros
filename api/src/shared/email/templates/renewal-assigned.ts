import { formatDateBr, renderLayout, type RenderedEmail } from './layout.js';

export interface RenewalAssignedData {
  name: string;
  clientName: string;
  policyNumber: string;
  insurerName: string;
  /** Fim da vigência da apólice, 'AAAA-MM-DD'. */
  dueDate: string;
  url: string;
}

export function renewalAssigned(data: RenewalAssignedData): RenderedEmail {
  const due = formatDateBr(data.dueDate);
  const subject = `Renovação atribuída a você: apólice ${data.policyNumber}`;
  const { html, text } = renderLayout({
    preheader: `A apólice ${data.policyNumber} de ${data.clientName} vence em ${due}.`,
    title: 'Uma renovação foi atribuída a você',
    paragraphs: [
      `Olá, ${data.name}.`,
      `Você é o responsável pela renovação da apólice ${data.policyNumber} (${data.insurerName}) do cliente ${data.clientName}, com vencimento em ${due}.`,
      'Abra a renovação para iniciar a proposta ou registrar o andamento.',
    ],
    button: { label: 'Abrir renovação', url: data.url },
  });
  return { subject, html, text };
}
