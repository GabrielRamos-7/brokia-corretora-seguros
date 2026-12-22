// Regras das coberturas escolhidas para um item (PRD, seções 8.7.1 e 8.9; D-87). Usadas pelos itens
// de proposta e pelos endossos de inclusão de item e de troca de coberturas.
import type { CoverageSelection, ProposalCoverageInput } from '@brokia/shared';
import { ValidationError } from '../../shared/errors/domain-errors.js';
import { toApi } from '../../shared/money/money.js';
import type { findLineCoverages } from './proposals.repository.js';

export type CoverageCatalog = Awaited<ReturnType<typeof findLineCoverages>>;

/** De quem é o ramo, só para a mensagem de erro. */
type CoverageOwner = 'proposal' | 'policy';

/** A cobertura básica ativa do ramo (se existir) DEVE estar entre as escolhidas. */
export function assertBasicIncluded(catalog: CoverageCatalog, coverageIds: ReadonlySet<string>) {
  const basic = catalog.find((coverage) => coverage.isBasic && coverage.status === 'ACTIVE');
  if (basic && !coverageIds.has(basic.id)) {
    throw new ValidationError(`Include the basic coverage "${basic.name}" of the line.`, {
      coverageId: basic.id,
    });
  }
}

/** Uma cobertura escolhida com o snapshot do catálogo (código, nome e básica). */
export function buildCoverage(
  catalog: CoverageCatalog,
  input: ProposalCoverageInput,
  owner: CoverageOwner = 'proposal',
): CoverageSelection {
  const coverage = catalog.find((candidate) => candidate.id === input.coverageId);
  if (!coverage || coverage.status !== 'ACTIVE') {
    throw new ValidationError(`The coverage does not belong to the ${owner} line or is inactive.`, {
      coverageId: input.coverageId,
    });
  }
  return {
    coverageId: coverage.id,
    code: coverage.code,
    name: coverage.name,
    isBasic: coverage.isBasic,
    insuredAmount: toApi(input.insuredAmount),
    deductibleAmount: input.deductibleAmount != null ? toApi(input.deductibleAmount) : null,
    premiumAmount: input.premiumAmount != null ? toApi(input.premiumAmount) : null,
  };
}

/** Monta o snapshot das coberturas de um item e confere a básica. */
export function buildCoverages(
  catalog: CoverageCatalog,
  inputs: ProposalCoverageInput[],
  owner: CoverageOwner = 'proposal',
): CoverageSelection[] {
  const selections = inputs.map((input) => buildCoverage(catalog, input, owner));
  assertBasicIncluded(catalog, new Set(selections.map((selection) => selection.coverageId)));
  return selections;
}
