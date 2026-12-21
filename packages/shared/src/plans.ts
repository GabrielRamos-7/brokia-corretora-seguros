// Planos (PRD, seção 8.1 e D-47): dados estáticos, sem limites aplicados no MVP. Só o Free é
// habilitado; Pro e Enterprise aparecem como "Em breve".

export const PLAN_CODES = ['FREE', 'PRO', 'ENTERPRISE'] as const;
export type PlanCode = (typeof PLAN_CODES)[number];

export interface Plan {
  code: PlanCode;
  name: string;
  /** Preço já formatado para exibição. */
  priceLabel: string;
  enabled: boolean;
  /** Selo exibido quando o plano não está disponível. */
  badge: string | null;
  highlights: string[];
}

export const PLANS: readonly Plan[] = [
  {
    code: 'FREE',
    name: 'Free',
    priceLabel: 'R$ 0/mês',
    enabled: true,
    badge: null,
    highlights: ['Usuários ilimitados no MVP', 'Todos os módulos', 'IA com limites de uso'],
  },
  {
    code: 'PRO',
    name: 'Pro',
    priceLabel: 'R$ 149/mês',
    enabled: false,
    badge: 'Em breve',
    highlights: ['Suporte prioritário', 'Relatórios avançados'],
  },
  {
    code: 'ENTERPRISE',
    name: 'Enterprise',
    priceLabel: 'Sob consulta',
    enabled: false,
    badge: 'Em breve',
    highlights: ['SLA dedicado', 'Integrações'],
  },
];

export function isPlanEnabled(code: PlanCode): boolean {
  return PLANS.some((plan) => plan.code === code && plan.enabled);
}
