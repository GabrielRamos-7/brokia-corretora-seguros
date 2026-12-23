// Planos da landing (PRD, seção 12.4: `GET /plans` no build, revalidado a cada hora). Se a API
// não responder (ex.: o `next build` da imagem roda sem ela), usa a lista estática de
// @brokia/shared, que é a mesma fonte da API.
import 'server-only';
import { cacheLife } from 'next/cache';
import { PLANS, type PlanResponse } from '@brokia/shared';
import { env } from '@/config/env';

export async function getPlans(): Promise<PlanResponse[]> {
  'use cache';
  cacheLife('hours');
  try {
    const response = await fetch(`${env.API_INTERNAL_URL}/api/v1/plans`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const plans = (await response.json()) as PlanResponse[];
    if (Array.isArray(plans) && plans.length > 0) return plans;
  } catch {
    // API fora do ar ou ausente no build: segue com a lista estática.
  }
  return PLANS.map((plan) => ({ ...plan, highlights: [...plan.highlights] }));
}
