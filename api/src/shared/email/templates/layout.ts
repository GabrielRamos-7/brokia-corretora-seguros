// Layout comum dos e-mails: tabelas e estilos inline com os tokens do design system "Spectra"
// (web/design-system/.../design-system.html). Clientes de e-mail ignoram <style> e classes.

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

/** Tokens do design system usados nos e-mails (PRD, seção 10.2). */
export const EMAIL_TOKENS = {
  background: '#f2f8f6', // forest-50
  card: '#ffffff',
  cardBorder: '#e1efe8', // forest-100
  text: '#0a1814', // forest-950
  muted: '#2f6a52', // forest-600
  link: '#059669', // emerald-600
  buttonFrom: '#d1fae5', // emerald-100
  buttonTo: '#34d399', // emerald-400
  buttonText: '#022c22', // emerald-950
  radiusCard: '24px', // rounded-3xl
  radiusButton: '12px', // rounded-xl
  fontDisplay:
    "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  fontBody: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
} as const;

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escapa texto vindo de dados (nomes, corretoras) antes de entrar no HTML. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c] ?? c);
}

/** Aceita só links http(s) absolutos nos botões. */
export function safeUrl(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('URL de e-mail deve usar http ou https.');
  }
  return url.toString();
}

/** 'AAAA-MM-DD' → 'DD/MM/AAAA'. */
export function formatDateBr(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

export interface LayoutInput {
  /** Texto curto exibido pelo cliente de e-mail antes de abrir a mensagem. */
  preheader: string;
  title: string;
  /** Parágrafos em texto puro (são escapados). */
  paragraphs: string[];
  button: { label: string; url: string };
  /** Observação final em texto puro (ex.: validade do link). */
  footnote?: string;
}

export function renderLayout(input: LayoutInput): { html: string; text: string } {
  const t = EMAIL_TOKENS;
  const url = safeUrl(input.button.url);
  const paragraphs = input.paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 16px 0;font-family:${t.fontBody};font-size:15px;line-height:24px;color:${t.text};">${escapeHtml(p)}</p>`,
    )
    .join('');
  const footnote = input.footnote
    ? `<p style="margin:24px 0 0 0;font-family:${t.fontBody};font-size:13px;line-height:20px;color:${t.muted};">${escapeHtml(input.footnote)}</p>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(input.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:${t.background};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(input.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${t.background};">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td style="padding:0 8px 24px 8px;font-family:${t.fontDisplay};font-size:20px;font-weight:500;letter-spacing:-0.02em;color:${t.text};">Brokia</td></tr>
<tr><td style="background-color:${t.card};border:1px solid ${t.cardBorder};border-radius:${t.radiusCard};padding:40px 32px;">
<h1 style="margin:0 0 24px 0;font-family:${t.fontDisplay};font-size:28px;line-height:34px;font-weight:300;letter-spacing:-0.02em;color:${t.text};">${escapeHtml(input.title)}</h1>
${paragraphs}
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 0 0;">
<tr><td style="border-radius:${t.radiusButton};background-color:${t.buttonTo};background-image:linear-gradient(to right, ${t.buttonFrom}, ${t.buttonTo});">
<a href="${escapeHtml(url)}" target="_blank" rel="noopener" style="display:inline-block;padding:14px 28px;font-family:${t.fontBody};font-size:15px;font-weight:500;color:${t.buttonText};text-decoration:none;border-radius:${t.radiusButton};">${escapeHtml(input.button.label)}</a>
</td></tr>
</table>
<p style="margin:24px 0 0 0;font-family:${t.fontBody};font-size:13px;line-height:20px;color:${t.muted};">Se o botão não funcionar, copie e cole este endereço no navegador:<br><a href="${escapeHtml(url)}" style="color:${t.link};word-break:break-all;">${escapeHtml(url)}</a></p>
${footnote}
</td></tr>
<tr><td style="padding:24px 8px 0 8px;font-family:${t.fontBody};font-size:12px;line-height:18px;color:${t.muted};">Você recebeu este e-mail porque há uma conta ou convite do Brokia associado a este endereço. Se não reconhece esta mensagem, ignore-a.</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    input.title,
    '',
    ...input.paragraphs.flatMap((p) => [p, '']),
    `${input.button.label}: ${url}`,
    ...(input.footnote ? ['', input.footnote] : []),
    '',
    '—',
    'Brokia',
  ].join('\n');

  return { html, text };
}
