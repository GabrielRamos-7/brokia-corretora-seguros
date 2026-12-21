import { formatDateBr, renderLayout, type RenderedEmail } from './layout.js';

export interface InvitationData {
  inviterName: string;
  brokerageName: string;
  /** Papel já traduzido para exibição (ex.: "Produtor"). */
  roleLabel: string;
  url: string;
  /** Data de validade do convite, 'AAAA-MM-DD'. */
  expiresAt: string;
}

export function invitation(data: InvitationData): RenderedEmail {
  const subject = `Convite para a corretora ${data.brokerageName} no Brokia`;
  const { html, text } = renderLayout({
    preheader: `${data.inviterName} convidou você para a equipe da ${data.brokerageName}.`,
    title: 'Você recebeu um convite',
    paragraphs: [
      `${data.inviterName} convidou você para participar da corretora ${data.brokerageName} no Brokia, com o papel ${data.roleLabel}.`,
      'Clique no botão abaixo para aceitar. Se ainda não tem conta, você vai criar sua senha no mesmo passo.',
    ],
    button: { label: 'Aceitar convite', url: data.url },
    footnote: `Este convite vale até ${formatDateBr(data.expiresAt)}. Se você não esperava este convite, ignore este e-mail.`,
  });
  return { subject, html, text };
}
