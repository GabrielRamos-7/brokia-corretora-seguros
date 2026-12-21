import { renderLayout, type RenderedEmail } from './layout.js';

export interface VerifyEmailData {
  name: string;
  url: string;
}

export function verifyEmail(data: VerifyEmailData): RenderedEmail {
  const subject = 'Confirme seu e-mail no Brokia';
  const { html, text } = renderLayout({
    preheader: 'Confirme seu e-mail para ativar o acesso ao Brokia.',
    title: 'Confirme seu e-mail',
    paragraphs: [
      `Olá, ${data.name}.`,
      'Falta só um passo para ativar sua conta no Brokia. Clique no botão abaixo para confirmar este endereço de e-mail.',
    ],
    button: { label: 'Confirmar e-mail', url: data.url },
    footnote: 'Se você não criou uma conta no Brokia, ignore este e-mail.',
  });
  return { subject, html, text };
}
