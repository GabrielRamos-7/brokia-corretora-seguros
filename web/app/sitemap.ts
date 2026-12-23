// sitemap.xml (PRD, seção 12.4): só as páginas públicas indexáveis. As telas autenticadas e a
// área do superadmin ficam fora (e bloqueadas no robots.txt).
import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/signup`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${SITE_URL}/login`, changeFrequency: 'yearly', priority: 0.5 },
  ];
}
