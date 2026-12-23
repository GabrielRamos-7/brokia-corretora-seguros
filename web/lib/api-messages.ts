// Tradução das mensagens da API para o usuário. A API responde em inglês (mensagens de erro e de
// validação dos contratos); a interface é em pt-BR (RC7). A tradução usa o texto da mensagem, que
// é fixo por regra; o `code` do erro continua sendo a chave estável para a lógica.
//
// Ao criar uma mensagem nova na API ou em `@brokia/shared`, acrescente a tradução aqui. Mensagem
// desconhecida cai no texto genérico (erros) ou em "Valor inválido." (campos).
import { formatMoney } from './format';

const MESSAGES: Record<string, string> = {
  // Administração da plataforma (Sprint 21)
  'You cannot ban yourself.': 'Você não pode bloquear a si mesmo.',
  'The ban end date must be in the future.': 'O fim do bloqueio precisa ser uma data futura.',
  // IA: resumos e chat (Sprint 19)
  'A summary is already being generated for this record.':
    'Já existe um resumo em andamento para este registro.',
  'Wait for the previous answer to finish.': 'Aguarde a resposta anterior terminar.',
  'Chat session not found.': 'Conversa não encontrada.',
  'Message not found.': 'Mensagem não encontrada.',
  // Relatórios e exportações (Sprint 17)
  'Export not found.': 'Exportação não encontrada.',
  'The export has expired. Generate it again.': 'A exportação expirou. Gere o relatório de novo.',
  'The export is not ready yet.': 'A exportação ainda não está pronta.',
  'The export failed. Generate it again.': 'A exportação falhou. Gere o relatório de novo.',
  'The export file is no longer available. Generate it again.':
    'O arquivo da exportação não está mais disponível. Gere o relatório de novo.',
  'Use the CSV format for reports with more than 5,000 rows.':
    'Use o formato CSV para relatórios com mais de 5.000 linhas.',
  'The report has more than 100,000 rows. Narrow the filters to export it.':
    'O relatório tem mais de 100.000 linhas. Refine os filtros para exportar.',
  // CRM (Sprint 15)
  'Stage not found.': 'Etapa não encontrada.',
  'Deal not found.': 'Negociação não encontrada.',
  'Activity not found.': 'Atividade não encontrada.',
  'A stage with this name already exists.': 'Já existe uma etapa com este nome.',
  'Provide all the stages of the pipeline, in the new order.':
    'Envie todas as etapas do funil, na nova ordem.',
  'The same stage was provided more than once.': 'A mesma etapa foi informada mais de uma vez.',
  'The won and lost stages cannot be deleted.':
    'As etapas de ganho e de perda não podem ser excluídas.',
  'The pipeline needs at least one open stage.': 'O funil precisa de ao menos uma etapa aberta.',
  'The stage has deals; choose the open stage that will receive them.':
    'A etapa tem negociações; escolha a etapa aberta que vai recebê-las.',
  'Choose another open stage to receive the deals.':
    'Escolha outra etapa aberta para receber as negociações.',
  'The owner must be a member of this brokerage.': 'O responsável precisa ser membro da corretora.',
  'The owner cannot access this deal.': 'O responsável não tem acesso a esta negociação.',
  'Invalid stage.': 'Etapa inválida.',
  'Provide the client or the lead name.': 'Informe o cliente ou o nome do lead.',
  'The deal has a proposal; its client cannot be changed.':
    'A negociação tem proposta; o cliente não pode ser trocado.',
  'The deal has a proposal and cannot be deleted.':
    'A negociação tem proposta e não pode ser excluída.',
  'A deal cannot be placed after itself.': 'A negociação não pode ficar depois dela mesma.',
  'The previous deal is not in the target stage.':
    'O card de referência não está na etapa de destino.',
  'Only the author can edit this activity.': 'Só o autor pode editar esta atividade.',
  // Comissões e repasses (Sprint 13)
  'Commission not found.': 'Comissão não encontrada.',
  'Only pending commissions can be settled.': 'Só comissões pendentes podem ser liquidadas.',
  'The settlement date cannot be in the future.': 'A data de liquidação não pode ser futura.',
  'Payout not found.': 'Repasse não encontrado.',
  'Only pending payouts can be paid.': 'Só repasses pendentes podem ser pagos.',
  'The commission has not been received from the insurer yet.':
    'A comissão ainda não foi recebida da seguradora.',
  'The payout was changed by another request; reload it and try again.':
    'O repasse foi alterado por outra pessoa; recarregue e tente de novo.',
  'One or more payouts were not found.': 'Um ou mais repasses não foram encontrados.',
  'All payouts in a batch must belong to the same beneficiary.':
    'Todos os repasses do lote precisam ser do mesmo beneficiário.',
  'The batch balance is negative.': 'O saldo do lote é negativo.',
  'Select at least one payout.': 'Selecione ao menos um repasse.',
  'Select at most 200 payouts.': 'Selecione no máximo 200 repasses.',
  'The same payout was provided more than once.': 'O mesmo repasse foi informado mais de uma vez.',
  'Select at least one coverage.': 'Selecione ao menos uma cobertura.',
  'The same coverage was provided more than once.':
    'A mesma cobertura foi informada mais de uma vez.',
  'Use 2 to 10 characters from A-Z, 0-9 and _.': 'Use de 2 a 10 caracteres entre A-Z, 0-9 e _.',
  'Use 2 to 40 characters from A-Z, 0-9 and _.': 'Use de 2 a 40 caracteres entre A-Z, 0-9 e _.',
  'A client with this CPF/CNPJ already exists in this brokerage.':
    'Já existe um cliente com este CPF/CNPJ nesta corretora.',
  'A coverage with this code already exists in this line.':
    'Já existe uma cobertura com este código neste ramo.',
  'A line with this code already exists in this brokerage.':
    'Já existe um ramo com este código nesta corretora.',
  'A line with this name already exists in this brokerage.':
    'Já existe um ramo com este nome nesta corretora.',
  'A producer is always an individual, with a CPF.': 'Produtor é sempre pessoa física, com CPF.',
  'A record with this data already exists.': 'Já existe um registro com estes dados.',
  'Account created. Check your email to activate access.':
    'Conta criada. Verifique seu e-mail para ativar o acesso.',
  'Account created. Sign in to access the brokerage.':
    'Conta criada. Faça login para acessar a corretora.',
  'Account has no password set.': 'Conta sem senha cadastrada.',
  'Activate the record before linking a user.': 'Ative o cadastro antes de vincular um usuário.',
  'Agent or producer not found.': 'Agente ou produtor não encontrado.',
  'An account with this email already exists.': 'Já existe uma conta com este e-mail.',
  'An agent or producer with this CPF/CNPJ already exists in this brokerage.':
    'Já existe um agente ou produtor com este CPF/CNPJ nesta corretora.',
  'An insurer with this CNPJ already exists in this brokerage.':
    'Já existe uma seguradora com este CNPJ nesta corretora.',
  'An insurer with this name already exists in this brokerage.':
    'Já existe uma seguradora com este nome nesta corretora.',
  'Brokerage not found.': 'Corretora não encontrada.',
  'Callback URL is required.': 'URL de retorno obrigatória.',
  'Changing the email is disabled.': 'A troca de e-mail está desativada.',
  'Choose one of your active producers.': 'Escolha um dos seus produtores ativos.',
  'Client not found.': 'Cliente não encontrado.',
  'CNPJ already registered on the platform.': 'CNPJ já cadastrado na plataforma.',
  'Could not start the session. Try again.': 'Não foi possível iniciar a sessão. Tente novamente.',
  'Could not update the user. Try again.': 'Não foi possível atualizar o usuário. Tente novamente.',
  'Could not validate the session. Sign in again.':
    'Não foi possível validar a sessão. Faça login novamente.',
  'Coverage not found.': 'Cobertura não encontrada.',
  'Covered item not found.': 'Item coberto não encontrado.',
  'Email already registered. Sign in or reset your password.':
    'E-mail já cadastrado. Faça login ou recupere sua senha.',
  'Email verification is not available.': 'A confirmação de e-mail não está disponível.',
  'Expired link. Request a new one.': 'Link expirado. Solicite um novo.',
  'Field not allowed.': 'Campo não permitido.',
  'File larger than the 20 MB limit.': 'Arquivo maior que o limite de 20 MB.',
  'File type not allowed.': 'Tipo de arquivo não permitido.',
  'Fill in the required fields.': 'Preencha os campos obrigatórios.',
  'For security, sign in again to continue.': 'Por segurança, faça login novamente para continuar.',
  'For the Agent role, provide an agent record.':
    'Para o papel Agente, informe um cadastro de agente.',
  'For the Producer role, provide a producer record.':
    'Para o papel Produtor, informe um cadastro de produtor.',
  'Host not allowed.': 'Host não permitido.',
  'If this email is registered, you will receive a link to reset your password.':
    'Se este e-mail estiver cadastrado, você receberá um link para redefinir a senha.',
  'Impersonation is disabled.': 'Impersonação desabilitada.',
  'Incorrect password.': 'Senha incorreta.',
  'Insurer not found.': 'Seguradora não encontrada.',
  'Internal error. Try again; if it persists, contact support.':
    'Erro interno. Tente novamente; se persistir, contate o suporte.',
  'Invalid callback URL.': 'URL de retorno inválida.',
  'Invalid chassis number.': 'Chassi inválido.',
  'Invalid CNPJ.': 'CNPJ inválido.',
  'Invalid CPF.': 'CPF inválido.',
  'Invalid data.': 'Dados inválidos.',
  'Invalid date. Use YYYY-MM-DD.': 'Data inválida. Use AAAA-MM-DD.',
  'Invalid email or password.': 'E-mail ou senha inválidos.',
  'Invalid email.': 'E-mail inválido.',
  'Invalid FIPE code.': 'Código FIPE inválido.',
  'Invalid JSON.': 'JSON inválido.',
  'Invalid line.': 'Ramo inválido.',
  'Invalid or expired link. Request a new one.': 'Link inválido ou expirado. Solicite um novo.',
  'Invalid or inactive agent.': 'Agente inválido ou inativo.',
  'Invalid or inactive producer.': 'Produtor inválido ou inativo.',
  'Invalid phone number.': 'Telefone inválido.',
  'Invalid plate.': 'Placa inválida.',
  'Invalid redirect URL.': 'URL de redirecionamento inválida.',
  'Invalid state (UF).': 'UF inválida.',
  'Invalid value.': 'Valor inválido.',
  'Invalid year.': 'Ano inválido.',
  'Invalid zip code.': 'CEP inválido.',
  'Invitation not found.': 'Convite não encontrado.',
  'IOF must be between 0% and 100%.': 'O IOF deve estar entre 0% e 100%.',
  'Line not found.': 'Ramo não encontrado.',
  'Member not found.': 'Membro não encontrado.',
  'Method not allowed.': 'Método não permitido.',
  'Notification not found.': 'Notificação não encontrada.',
  'Only producers can be linked to an agent.': 'Só produtores podem estar ligados a um agente.',
  'Password must be at least 10 characters.': 'A senha deve ter no mínimo 10 caracteres.',
  'Password must be at most 128 characters.': 'A senha deve ter no máximo 128 caracteres.',
  'Plan unavailable at the moment.': 'Plano indisponível no momento.',
  'Provide a percentage with up to 2 decimal places.':
    'Informe um percentual com até 2 casas decimais.',
  'Provide a valid amount with up to 2 decimal places.':
    'Informe um valor válido, com até 2 casas decimais.',
  'Provide at least one field to change.': 'Informe ao menos um campo para alterar.',
  'Provide the agent linked to this user.': 'Informe o agente vinculado a este usuário.',
  'Provide the CPF or CNPJ.': 'Informe o CPF ou CNPJ.',
  'Provide the plate or the chassis number.': 'Informe a placa ou o chassi.',
  'Provide the producer linked to this user.': 'Informe o produtor vinculado a este usuário.',
  'Provide the producer responsible for the client.':
    'Informe o produtor responsável pelo cliente.',
  'Provide the website with http:// or https://.': 'Informe o site com http:// ou https://.',
  'Public sign-up is disabled. Create your account through brokerage registration or an invitation.':
    'Cadastro público desabilitado. Crie sua conta pelo cadastro da corretora ou por um convite.',
  'Record in use; deactivate it instead of deleting.':
    'Registro em uso; inative-o em vez de excluir.',
  'Record not found.': 'Registro não encontrado.',
  'Request origin missing.': 'Origem da requisição ausente.',
  'Request origin not allowed.': 'Origem da requisição não permitida.',
  'Required field.': 'Campo obrigatório.',
  'Route not found.': 'Rota não encontrada.',
  'Select a brokerage to continue.': 'Selecione uma corretora para continuar.',
  'Session expired. Sign in again.': 'Sessão expirada. Faça login novamente.',
  'Sign in to continue.': 'Faça login para continuar.',
  'Sign-in blocked for security. Open Brokia directly.':
    'Login bloqueado por segurança. Acesse o Brokia diretamente.',
  'The agent and producer payout shares cannot add up to more than 100% of the commission.':
    'A soma dos repasses do agente e do produtor não pode ultrapassar 100% da comissão.',
  'The agent has linked producers; move or delete the producers, or deactivate the agent.':
    'Agente com produtores vinculados; mova ou exclua os produtores, ou inative o agente.',
  'The client has linked records; deactivate it instead of deleting.':
    'Cliente possui vínculos; inative-o em vez de excluir.',
  'The covered item is in proposals or policies; deactivate it instead of deleting.':
    'Item coberto está em propostas ou apólices; inative-o em vez de excluir.',
  'The current document does not match the new person type. Provide the new document.':
    'O documento atual não corresponde ao novo tipo de pessoa. Informe o novo documento.',
  'The data sent exceeds the allowed limit.': 'Os dados enviados excedem o limite permitido.',
  'The default commission must be between 0.01% and 100%.':
    'A comissão padrão deve estar entre 0,01% e 100%.',
  'The email cannot be changed.': 'O e-mail não pode ser alterado.',
  'The model year cannot be earlier than the manufacture year.':
    'O ano do modelo não pode ser anterior ao de fabricação.',
  'The owner cannot be removed. Transfer ownership first.':
    'O proprietário não pode ser removido. Transfira a titularidade antes.',
  'The owner role can only change through an ownership transfer.':
    'O papel do proprietário só muda pela transferência de titularidade.',
  'The payout share must be between 0% and 100%.': 'O repasse deve estar entre 0% e 100%.',
  'The portfolio link only applies to the Agent and Producer roles.':
    'O vínculo de carteira só vale para os papéis Agente e Produtor.',
  'The record has clients, proposals, policies, deals or payouts; deactivate it instead of deleting.':
    'Cadastro possui clientes, propostas, apólices, negociações ou repasses; inative-o em vez de excluir.',
  'The return cannot be before the departure.': 'A volta não pode ser antes da ida.',
  'The start date must be on or before the end date.':
    'A data inicial deve ser anterior ou igual à final.',
  'There is already a pending invitation for this email.':
    'Já existe um convite pendente para este e-mail.',
  'This brokerage is suspended. Contact support.':
    'Esta corretora está suspensa. Contate o suporte.',
  'This email already has an account. Sign in to accept the invitation.':
    'Este e-mail já possui conta. Faça login para aceitar o convite.',
  'This email is already part of the brokerage.': 'Este e-mail já faz parte da corretora.',
  'This email is already verified.': 'Este e-mail já foi confirmado.',
  'This invitation has expired or was already used.': 'Este convite expirou ou já foi utilizado.',
  'This invitation was sent to another email.': 'Este convite foi enviado para outro e-mail.',
  'This link has expired.': 'Este link expirou.',
  'This record is already linked to another user.':
    'Este cadastro já está vinculado a outro usuário.',
  'This user is already linked to another record.':
    'Este usuário já está vinculado a outro cadastro.',
  'Too many requests. Try again shortly.': 'Muitas requisições. Tente novamente em instantes.',
  'Unsupported content type.': 'Tipo de conteúdo não suportado.',
  'User is blocked.': 'Usuário bloqueado.',
  'User is blocked. Contact support.': 'Usuário bloqueado. Contate o suporte.',
  'User not found.': 'Usuário não encontrado.',
  'Verify your email before signing in. We sent a new link to your inbox.':
    'Confirme seu e-mail antes de entrar. Enviamos um novo link para a sua caixa de entrada.',
  'You are already part of this brokerage.': 'Você já faz parte desta corretora.',
  'You are already the owner of this brokerage.': 'Você já é o proprietário desta corretora.',
  'You are not part of this brokerage.': 'Você não faz parte desta corretora.',
  'You cannot change your own role.': 'Você não pode alterar o próprio papel.',
  'You cannot remove yourself.': 'Você não pode remover a si mesmo.',
  'You do not have permission for this action.': 'Você não tem permissão para esta ação.',
  'You must accept the terms of use.': 'É preciso aceitar os termos de uso.',
  'Your role does not allow assigning this role.': 'Seu papel não permite atribuir este papel.',
  'Your role does not allow changing this member.': 'Seu papel não permite alterar este membro.',
  'Your role does not allow managing this invitation.':
    'Seu papel não permite gerenciar este convite.',
  'Your role does not allow removing this member.': 'Seu papel não permite remover este membro.',
  'Your user is not linked to a producer record.':
    'Seu usuário não está vinculado a um cadastro de produtor.',
  'Your user is not linked to an agent record.':
    'Seu usuário não está vinculado a um cadastro de agente.',
  'Add at least one item before sending the proposal.':
    'Adicione ao menos um item antes de enviar a proposta.',
  'Attachment not found.': 'Anexo não encontrado.',
  'Claim not found.': 'Sinistro não encontrado.',
  'Installment not found.': 'Parcela não encontrada.',
  'Invalid deal.': 'Negociação inválida.',
  'Invalid or inactive insurer.': 'Seguradora inválida ou inativa.',
  'Invalid or inactive line.': 'Ramo inválido ou inativo.',
  'Only active policies can be cancelled.': 'Só apólices vigentes podem ser canceladas.',
  'Only approved proposals can generate a policy.': 'Só propostas aprovadas podem gerar apólice.',
  'Only draft proposals can be deleted.': 'Só propostas em rascunho podem ser excluídas.',
  'Only draft proposals can be edited.': 'Só propostas em rascunho podem ser editadas.',
  'Only paid installments can be reverted.': 'Só parcelas pagas podem ter o pagamento desfeito.',
  'Only pending or overdue installments can be paid.':
    'Só parcelas pendentes ou vencidas podem ser pagas.',
  'Policy not found.': 'Apólice não encontrada.',
  'Policy number already registered in this brokerage.':
    'Número de apólice já cadastrado nesta corretora.',
  'Proposal item not found.': 'Item da proposta não encontrado.',
  'Proposal not found.': 'Proposta não encontrada.',
  'Provide the commission rate: the insurer has no default commission.':
    'Informe a comissão: a seguradora não tem comissão padrão.',
  'Provide the policy number.': 'Informe o número da apólice.',
  'Remove the items before changing the client or the line of the proposal.':
    'Remova os itens antes de trocar o cliente ou o ramo da proposta.',
  'Send one file in the "file" field.': 'Envie um arquivo no campo "file".',
  'Send only one file per request.': 'Envie um arquivo por vez.',
  'The agent and producer shares add up to more than 100%.':
    'A soma dos repasses do agente e do produtor passa de 100%.',
  'The agent of the proposal must be your own agent record.':
    'O agente da proposta deve ser o seu próprio cadastro de agente.',
  'The agent share must be between 0% and 100%.': 'O repasse do agente deve estar entre 0% e 100%.',
  'The amount must be greater than zero.': 'O valor deve ser maior que zero.',
  'The attachment file is no longer available.': 'O arquivo deste anexo não está mais disponível.',
  'The client is inactive.': 'O cliente está inativo.',
  'The commission must be between 0.01% and 100%.': 'A comissão deve estar entre 0,01% e 100%.',
  'The commission of this installment has already been settled; register a refund endorsement or cancel the policy.':
    'A comissão desta parcela já foi liquidada; registre um endosso de restituição ou o cancelamento da apólice.',
  'The coverage does not belong to the proposal line or is inactive.':
    'A cobertura não pertence ao ramo da proposta ou está inativa.',
  'The covered item does not belong to the proposal client.':
    'O item coberto não pertence ao cliente da proposta.',
  'The covered item is already in the proposal.': 'O item coberto já está na proposta.',
  'The deal already has a proposal.': 'A negociação já tem uma proposta.',
  'The deal is not open.': 'A negociação não está aberta.',
  'The deal must belong to the proposal client.': 'A negociação deve ser do cliente da proposta.',
  'The end date must be after the start date.': 'O fim da vigência deve ser depois do início.',
  'The installment was changed by another request; reload it and try again.':
    'A parcela foi alterada por outra pessoa; recarregue e tente de novo.',
  'The issue date cannot be in the future.': 'A data de emissão não pode ser futura.',
  'The payment date cannot be in the future.': 'A data de pagamento não pode ser futura.',
  'The policy is cancelled; its installments cannot be paid.':
    'A apólice está cancelada; as parcelas dela não podem ser pagas.',
  'The policy is cancelled; its payments cannot be reverted.':
    'A apólice está cancelada; os pagamentos dela não podem ser desfeitos.',
  'The producer share must be between 0% and 100%.':
    'O repasse do produtor deve estar entre 0% e 100%.',
  'The proposal has no items to copy to the policy.':
    'A proposta não tem itens para copiar para a apólice.',
  'The proposal was changed by another request; reload it and try again.':
    'A proposta foi alterada por outra pessoa; recarregue e tente de novo.',
  'The same covered item was provided more than once.':
    'O mesmo item coberto foi informado mais de uma vez.',
  'The term cannot exceed 5 years.': 'A vigência não pode passar de 5 anos.',
  'The validity date cannot be in the past.': 'A validade não pode ser uma data passada.',
  'The validity date has passed; update it before sending.':
    'A validade já passou; atualize-a antes de enviar.',
  'Use 1 to 12 installments.': 'Use de 1 a 12 parcelas.',
  'You can only delete the attachments you uploaded.': 'Você só pode excluir os anexos que enviou.',
  'You can only delete the proposals you created.': 'Você só pode excluir as propostas que criou.',
  'Your producer record has no agent.': 'O seu cadastro de produtor não tem agente.',
  // Endossos, sinistros e renovações (Sprint 11).
  'A coverage cannot be changed and removed at the same time.':
    'Uma cobertura não pode ser alterada e removida ao mesmo tempo.',
  'A premium adjustment needs a premium difference other than 0.':
    'O ajuste de prêmio precisa de uma diferença de prêmio diferente de zero.',
  'An additional charge needs the number of installments and the first due date.':
    'A cobrança adicional precisa da quantidade de parcelas e do primeiro vencimento.',
  'Cadastral endorsements cannot change the premium (use 0).':
    'Endosso cadastral não altera o prêmio (use 0).',
  'Endorsement not found.': 'Endosso não encontrado.',
  'Endorsement number already registered for this policy.':
    'Número de endosso já registrado para esta apólice.',
  'Finished claims cannot be changed.': 'Sinistros encerrados não podem ser alterados.',
  'The occurrence date cannot be after the payment date.':
    'A data da ocorrência não pode ser posterior à data do pagamento.',
  'Invalid occurrence/report dates.': 'Datas de ocorrência/comunicação inválidas.',
  'List at least one changed field.': 'Informe ao menos um campo alterado.',
  'Only active or expired policies can be renewed.':
    'Só apólices vigentes ou vencidas podem ser renovadas.',
  'Only active policies can receive endorsements.': 'Só apólices vigentes recebem endossos.',
  'Only draft endorsements can be edited.': 'Só endossos em rascunho podem ser editados.',
  'Only draft or requested endorsements can be issued.':
    'Só endossos em rascunho ou solicitados podem ser emitidos.',
  'Only pending or in-progress renewals can be changed.':
    'Só renovações pendentes ou em andamento podem ser alteradas.',
  'Provide at least one coverage to add, change or remove.':
    'Informe ao menos uma cobertura para incluir, alterar ou remover.',
  'Provide the endorsement number.': 'Informe o número do endosso.',
  'Renewal not found.': 'Renovação não encontrada.',
  'The claim was changed by another request; reload it and try again.':
    'O sinistro foi alterado por outra pessoa; recarregue e tente de novo.',
  'The coverage does not belong to the policy line or is inactive.':
    'A cobertura não pertence ao ramo da apólice ou está inativa.',
  'The coverage to remove is not in the item.': 'A cobertura a remover não está no item.',
  'The covered item does not belong to the policy client.':
    'O item coberto não pertence ao cliente da apólice.',
  'The endorsement was changed by another request; reload it and try again.':
    'O endosso foi alterado por outra pessoa; recarregue e tente de novo.',
  'The informed item does not belong to this policy.':
    'O item informado não pertence a esta apólice.',
  'The item must keep at least one coverage.': 'O item deve manter ao menos uma cobertura.',
  'The item was not covered on the occurrence date.':
    'O item não estava coberto na data de ocorrência.',
  'The occurrence date is outside the policy term.':
    'A data de ocorrência está fora da vigência da apólice.',
  'The occurrence is after the policy cancellation.':
    'A ocorrência é posterior ao cancelamento da apólice.',
  'The policy must keep at least one active item.': 'A apólice deve manter ao menos um item ativo.',
  'The renewal already has a proposal in progress.':
    'A renovação já tem uma proposta em andamento.',
  'The renewal was changed by another request; reload it and try again.':
    'A renovação foi alterada por outra pessoa; recarregue e tente de novo.',
  'The user cannot access the policy of this renewal.':
    'O usuário não tem acesso à apólice desta renovação.',
  'The user is not a member of this brokerage.': 'O usuário não é membro desta corretora.',
  'This policy already has a renewal.': 'Esta apólice já tem uma renovação.',
  'Write the note.': 'Escreva a nota.',
};

/** Mensagens com valores variáveis. */
const PATTERNS: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
  [
    /^The pipeline can have at most (\d+) stages\.$/,
    (m) => `O funil pode ter no máximo ${m[1]} etapas.`,
  ],
  [/^Choose one of the colors: .+\.$/, () => 'Escolha uma das cores da paleta.'],
  [
    /^The settlement date cannot be before the competence date \((\d{4})-(\d{2})-(\d{2})\)\.$/,
    (m) => `A data de liquidação não pode ser anterior à competência (${m[3]}/${m[2]}/${m[1]}).`,
  ],
  [
    /^The percentage must be between (.+) and 100\.$/,
    (m) => `O percentual deve estar entre ${m[1]} e 100.`,
  ],
  [
    /^The line already has the basic coverage "(.+)"\. Unmark it before marking another\.$/,
    (m) => `O ramo já tem a cobertura básica "${m[1]}". Desmarque-a antes de marcar outra.`,
  ],
  [
    /^The user must be a brokerage member with the (Agent|Producer) role\.$/,
    (m) =>
      `O usuário precisa ser membro da corretora com o papel ${m[1] === 'Agent' ? 'Agente' : 'Produtor'}.`,
  ],
  [/^Invalid sort\./, () => 'Ordenação inválida.'],
  [/^Invalid status for \w+\./, () => 'Status inválido para este tipo de registro.'],
  [
    /^Invalid status transition: \w+ → \w+\.$/,
    () => 'Esta mudança de status não é possível no estado atual do registro.',
  ],
  [
    /^Include the basic coverage "(.+)" of the line\.$/,
    (m) => `Inclua a cobertura básica "${m[1]}" do ramo.`,
  ],
  [/^The covered item "(.+)" is inactive\.$/, (m) => `O item coberto "${m[1]}" está inativo.`],
  [
    /^The covered item "(.+)" is inactive or no longer belongs to the client\.$/,
    (m) => `O item coberto "${m[1]}" está inativo ou não pertence mais ao cliente.`,
  ],
  [
    /^The coverage "(.+)" of "(.+)" is no longer active in the line\.$/,
    (m) => `A cobertura "${m[1]}" de "${m[2]}" não está mais ativa no ramo.`,
  ],
  [
    /^The proposal has no (agent|producer): the (?:agent|producer) share must be 0\.$/,
    (m) =>
      m[1] === 'agent'
        ? 'A proposta não tem agente: o repasse do agente deve ser 0.'
        : 'A proposta não tem produtor: o repasse do produtor deve ser 0.',
  ],
  [
    /^The cancellation date must be within the policy term \((\d{4})-(\d{2})-(\d{2}) to (\d{4})-(\d{2})-(\d{2})\)\.$/,
    (m) =>
      `A data de cancelamento deve estar dentro da vigência (${m[3]}/${m[2]}/${m[1]} a ${m[6]}/${m[5]}/${m[4]}).`,
  ],
  [
    /^The refund cannot exceed the net premium of the paid installments \((.+)\)\.$/,
    (m) =>
      `A restituição não pode passar do prêmio líquido das parcelas pagas (${formatMoney(m[1] ?? '')}).`,
  ],
  [
    /^The effective date must be within the policy term \((\d{4})-(\d{2})-(\d{2}) to (\d{4})-(\d{2})-(\d{2})\)\.$/,
    (m) =>
      `A data de efeito deve estar dentro da vigência (${m[3]}/${m[2]}/${m[1]} a ${m[6]}/${m[5]}/${m[4]}).`,
  ],
  [
    /^The refund cannot exceed the paid net premium of the policy \((.+) available\)\.$/,
    (m) =>
      `A restituição não pode passar do prêmio líquido pago da apólice (${formatMoney(m[1] ?? '')} disponíveis).`,
  ],
  [
    /^The item "(.+)" is already active in the policy\.$/,
    (m) => `O item "${m[1]}" já está ativo na apólice.`,
  ],
  [/^The item "(.+)" is not active\.$/, (m) => `O item "${m[1]}" não está ativo.`],
  [
    /^The paid amount cannot exceed the approved amount \((.+)\)\.$/,
    (m) => `O valor pago não pode passar do valor aprovado (${formatMoney(m[1] ?? '')}).`,
  ],
  [
    /^The payment date must be between the occurrence date \((\d{4})-(\d{2})-(\d{2})\) and today\.$/,
    (m) => `A data do pagamento deve ficar entre a ocorrência (${m[3]}/${m[2]}/${m[1]}) e hoje.`,
  ],
];

/** Tradução conhecida da mensagem ou `undefined`. */
export function translateApiMessage(message: string): string | undefined {
  const exact = MESSAGES[message];
  if (exact) return exact;
  for (const [pattern, build] of PATTERNS) {
    const match = message.match(pattern);
    if (match) return build(match);
  }
  return undefined;
}

/** Tradução conhecida ou o próprio texto (mensagens que já nascem em pt-BR no web). */
export function translateKnownMessage(message: string): string {
  return translateApiMessage(message) ?? message;
}
