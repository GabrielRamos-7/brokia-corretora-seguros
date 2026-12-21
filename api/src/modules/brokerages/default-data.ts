// Dados padrão de toda corretora nova (PRD, seção 7.7), criados na transação do cadastro.
// As alíquotas de IOF são padrões editáveis pela corretora.
import type { Prisma } from '../../generated/prisma/client.js';

interface DefaultLine {
  code: string;
  name: string;
  iofRatePercent: string;
  coverages: Array<{ code: string; name: string; isBasic?: boolean }>;
}

const BASIC_ONLY = [{ code: 'BASICA', name: 'Básica', isBasic: true }];

export const DEFAULT_LINES: readonly DefaultLine[] = [
  {
    code: 'AUTO',
    name: 'Automóvel',
    iofRatePercent: '7.38',
    coverages: [
      { code: 'CASCO', name: 'Casco', isBasic: true },
      { code: 'COLISAO', name: 'Colisão' },
      { code: 'ROUBO_FURTO', name: 'Roubo e Furto' },
      { code: 'DMT', name: 'Danos Materiais a Terceiros' },
      { code: 'DCT', name: 'Danos Corporais a Terceiros' },
      { code: 'APP', name: 'APP' },
      { code: 'VIDROS', name: 'Vidros' },
      { code: 'CARRO_RESERVA', name: 'Carro Reserva' },
      { code: 'ASSIST_24H', name: 'Assistência 24h' },
    ],
  },
  {
    code: 'RESID',
    name: 'Residencial',
    iofRatePercent: '7.38',
    coverages: [
      { code: 'INCENDIO', name: 'Incêndio/Raio/Explosão', isBasic: true },
      { code: 'DANOS_ELETRICOS', name: 'Danos Elétricos' },
      { code: 'ROUBO', name: 'Roubo' },
      { code: 'VENDAVAL', name: 'Vendaval' },
      { code: 'RC_FAMILIAR', name: 'RC Familiar' },
    ],
  },
  { code: 'EMPRES', name: 'Empresarial', iofRatePercent: '7.38', coverages: BASIC_ONLY },
  {
    code: 'VIDA',
    name: 'Vida',
    iofRatePercent: '0.38',
    coverages: [
      { code: 'MORTE', name: 'Morte', isBasic: true },
      { code: 'MORTE_ACIDENTAL', name: 'Morte Acidental' },
      { code: 'IPA', name: 'Invalidez por Acidente' },
      { code: 'DOENCAS_GRAVES', name: 'Doenças Graves' },
    ],
  },
  {
    code: 'VIAGEM',
    name: 'Viagem',
    iofRatePercent: '0.38',
    coverages: [
      { code: 'DESPESAS_MEDICAS', name: 'Despesas Médicas', isBasic: true },
      { code: 'BAGAGEM', name: 'Bagagem' },
      { code: 'CANCELAMENTO', name: 'Cancelamento' },
    ],
  },
  { code: 'RC', name: 'Responsabilidade Civil', iofRatePercent: '7.38', coverages: BASIC_ONLY },
  { code: 'EQUIP', name: 'Equipamentos', iofRatePercent: '7.38', coverages: BASIC_ONLY },
  { code: 'TRANSP', name: 'Transportes', iofRatePercent: '0.38', coverages: BASIC_ONLY },
  { code: 'CONDO', name: 'Condomínio', iofRatePercent: '7.38', coverages: BASIC_ONLY },
  { code: 'FROTA', name: 'Frota', iofRatePercent: '7.38', coverages: BASIC_ONLY },
];

export const DEFAULT_PIPELINE = {
  name: 'Funil de vendas',
  stages: [
    { name: 'Prospecção', color: 'forest-300', kind: 'OPEN' },
    { name: 'Qualificação', color: 'forest-400', kind: 'OPEN' },
    { name: 'Cotação', color: 'forest-500', kind: 'OPEN' },
    { name: 'Proposta enviada', color: 'emerald-400', kind: 'OPEN' },
    { name: 'Negociação', color: 'emerald-600', kind: 'OPEN' },
    { name: 'Fechado — ganho', color: 'emerald-500', kind: 'WON' },
    { name: 'Perdido', color: 'forest-900', kind: 'LOST' },
  ],
} as const;

/**
 * Cria ramos, coberturas e o pipeline do CRM da corretora.
 * PLATFORM-SCOPE: onboarding — transação do cliente base, com brokerageId explícito em cada linha.
 */
export async function createDefaultData(
  tx: Prisma.TransactionClient,
  brokerageId: string,
): Promise<void> {
  const lines = await tx.insuranceLine.createManyAndReturn({
    data: DEFAULT_LINES.map((line) => ({
      brokerageId,
      code: line.code,
      name: line.name,
      iofRatePercent: line.iofRatePercent,
    })),
    select: { id: true, code: true },
  });
  const lineIdByCode = new Map(lines.map((line) => [line.code, line.id]));

  await tx.coverage.createMany({
    data: DEFAULT_LINES.flatMap((line) =>
      line.coverages.map((coverage) => ({
        brokerageId,
        lineId: lineIdByCode.get(line.code)!,
        code: coverage.code,
        name: coverage.name,
        isBasic: coverage.isBasic ?? false,
      })),
    ),
  });

  await tx.pipeline.create({
    data: {
      brokerageId,
      name: DEFAULT_PIPELINE.name,
      stages: {
        create: DEFAULT_PIPELINE.stages.map((stage, index) => ({
          brokerageId,
          name: stage.name,
          color: stage.color,
          kind: stage.kind,
          position: index,
        })),
      },
    },
  });
}
