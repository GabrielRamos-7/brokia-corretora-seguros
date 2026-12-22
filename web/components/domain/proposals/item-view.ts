// Item da proposta como as telas o exibem: vale para itens ainda só no formulário (cadastro, que
// vão no corpo do POST) e para os já gravados (edição e detalhe, vindos da API).
import type {
  CoveredItemType,
  ProposalCoverageInput,
  ProposalItemCreateBody,
  ProposalItemResponse,
} from '@brokia/shared';

export interface ItemCoverageView {
  coverageId: string;
  code: string;
  name: string;
  isBasic: boolean;
  insuredAmount: string;
  deductibleAmount?: string | null;
  premiumAmount?: string | null;
}

export interface ItemView {
  /** Chave da lista: id do item gravado ou do item coberto (no formulário). */
  key: string;
  /** Id do item da proposta (só itens já gravados). */
  id?: string;
  coveredItem: {
    id: string;
    type: CoveredItemType;
    description: string;
    identifier: string | null;
  };
  coverages: ItemCoverageView[];
  notes: string | null;
}

export function itemFromResponse(item: ProposalItemResponse): ItemView {
  return {
    key: item.id,
    id: item.id,
    coveredItem: item.coveredItem,
    coverages: item.coverages,
    notes: item.notes,
  };
}

/** Corpo do item para a API (POST com a proposta, POST/PATCH de item). */
export function itemToBody(item: ItemView): ProposalItemCreateBody {
  return {
    coveredItemId: item.coveredItem.id,
    coverages: item.coverages.map((c): ProposalCoverageInput => ({
      coverageId: c.coverageId,
      insuredAmount: c.insuredAmount,
      deductibleAmount: c.deductibleAmount ?? undefined,
      premiumAmount: c.premiumAmount ?? undefined,
    })),
    notes: item.notes,
  };
}
