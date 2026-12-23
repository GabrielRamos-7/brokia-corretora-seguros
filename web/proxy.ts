// Proteção de rotas (PRD, seção 12.4). No Next 16 o antigo middleware.ts chama-se proxy.ts.
// Valida a sessão JUNTO À API (não basta o cookie existir). A API continua validando tudo:
// o proxy só melhora a experiência (defesa em profundidade).
import { NextResponse, type NextRequest } from 'next/server';
import { env } from './config/env';

const PUBLIC = [
  /^\/$/,
  /^\/login$/,
  /^\/signup(\/.*)?$/,
  /^\/forgot-password$/,
  /^\/reset-password$/,
  /^\/verify-email$/,
  /^\/invite\/[^/]+$/,
  /^\/healthz$/,
  // Arquivos de metadados da landing (SEO): públicos e estáticos.
  /^\/sitemap\.xml$/,
  /^\/robots\.txt$/,
  /^\/opengraph-image(-\w+)?(\.\w+)?$/,
];

interface SessionPayload {
  session?: unknown;
  user?: { role?: string | null };
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC.some((r) => r.test(pathname))) return NextResponse.next();

  const res = await fetch(`${env.API_INTERNAL_URL}/api/auth/get-session`, {
    headers: { cookie: request.headers.get('cookie') ?? '' },
    cache: 'no-store',
  }).catch(() => null);
  const data = res?.ok ? ((await res.json().catch(() => null)) as SessionPayload | null) : null;

  if (!data?.session) {
    const url = new URL('/login', request.url);
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }
  if (pathname.startsWith('/admin') && data.user?.role !== 'admin') {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }
  return NextResponse.next();
}

// `api/` fica fora: em desenvolvimento os rewrites passam por aqui e as rotas da API têm a própria
// autenticação (em produção o Traefik nem envia /api/* para o web).
export const config = {
  matcher: ['/((?!api/|_next/static|_next/image|favicon.ico|fonts/|images/).*)'],
};
