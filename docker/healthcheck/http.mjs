// Healthcheck HTTP dos containers api e web.
// Uso: node http.mjs http://127.0.0.1:3000/health/
// Sai com 0 quando a resposta é 2xx e com 1 em qualquer falha ou após 4 s.
const res = await fetch(process.argv[2], { signal: AbortSignal.timeout(4000) }).catch(() => null);
process.exit(res && res.ok ? 0 : 1);
