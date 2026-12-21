import { renderLayout, type RenderedEmail } from './layout.js';

export interface ResetPasswordData {
  name: string;
  url: string;
}

export function resetPassword(data: ResetPasswordData): RenderedEmail {
  const subject = 'Redefinição de senha do Brokia';
  const { html, text } = renderLayout({
    preheader: 'Use o link para criar uma nova senha. Ele vale por 1 hora.',
    title: 'Redefina sua senha',
    paragraphs: [
      `Olá, ${data.name}.`,
      'Recebemos um pedido para redefinir a senha da sua conta no Brokia. Clique no botão abaixo para criar uma nova senha.',
    ],
    button: { label: 'Criar nova senha', url: data.url },
    footnote:
      'O link vale por 1 hora e só pode ser usado uma vez. Se você não pediu a redefinição, ignore este e-mail: sua senha continua a mesma.',
  });
  return { subject, html, text };
}
