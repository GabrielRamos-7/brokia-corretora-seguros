/**
 * Caminho interno seguro para `?next=` (evita redirecionamento aberto): só caminhos relativos
 * da própria aplicação, nunca `//host` nem esquemas.
 */
export function safeNextPath(value: string | null | undefined, fallback = '/dashboard'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return fallback;
  }
  if (value.startsWith('/api/') || value === '/login') return fallback;
  return value;
}
