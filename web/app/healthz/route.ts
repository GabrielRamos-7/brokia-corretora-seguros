// Healthcheck do container web (PRD, seção 12.1): único Route Handler permitido; não acessa dados.
export function GET() {
  return new Response('ok', {
    status: 200,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
  });
}
