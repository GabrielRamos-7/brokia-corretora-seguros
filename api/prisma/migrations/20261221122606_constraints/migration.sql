-- Anexo: exatamente um dono, coerente com owner_type
ALTER TABLE attachments ADD CONSTRAINT attachments_single_owner CHECK (
  (owner_type = 'CLIENT'   AND client_id   IS NOT NULL AND proposal_id IS NULL AND policy_id IS NULL AND claim_id IS NULL) OR
  (owner_type = 'PROPOSAL' AND proposal_id IS NOT NULL AND client_id   IS NULL AND policy_id IS NULL AND claim_id IS NULL) OR
  (owner_type = 'POLICY'   AND policy_id   IS NOT NULL AND client_id   IS NULL AND proposal_id IS NULL AND claim_id IS NULL) OR
  (owner_type = 'CLAIM'    AND claim_id    IS NOT NULL AND client_id   IS NULL AND proposal_id IS NULL AND policy_id IS NULL)
);
-- Vigência coerente
ALTER TABLE proposals ADD CONSTRAINT proposals_dates CHECK (end_date > start_date);
ALTER TABLE policies  ADD CONSTRAINT policies_dates  CHECK (end_date > start_date);
-- Percentuais entre 0 e 100 e soma dos repasses <= 100
ALTER TABLE policies ADD CONSTRAINT policies_percentages CHECK (
  commission_rate_percent > 0 AND commission_rate_percent <= 100 AND
  agent_share_percent >= 0 AND producer_share_percent >= 0 AND
  agent_share_percent + producer_share_percent <= 100
);
ALTER TABLE proposals ADD CONSTRAINT proposals_percentages CHECK (
  commission_rate_percent > 0 AND commission_rate_percent <= 100 AND
  agent_share_percent >= 0 AND producer_share_percent >= 0 AND
  agent_share_percent + producer_share_percent <= 100
);
-- Parcelas: 1 a 12
ALTER TABLE proposals ADD CONSTRAINT proposals_installments CHECK (installments_count BETWEEN 1 AND 12);
-- Sinal das comissões
ALTER TABLE commissions ADD CONSTRAINT commissions_sign CHECK (
  (kind = 'REGULAR' AND amount >= 0) OR (kind = 'REVERSAL' AND amount <= 0)
);
ALTER TABLE commission_splits ADD CONSTRAINT splits_sign CHECK (
  (kind = 'REGULAR' AND amount >= 0) OR (kind = 'REVERSAL' AND amount <= 0)
);
-- Parceiros: só PRODUCER tem agente acima, e PRODUCER é pessoa física
ALTER TABLE partners ADD CONSTRAINT partners_parent CHECK (parent_id IS NULL OR kind = 'PRODUCER');
ALTER TABLE partners ADD CONSTRAINT partners_producer_individual CHECK (kind <> 'PRODUCER' OR type = 'INDIVIDUAL');
