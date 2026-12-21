// Tradução das mensagens da API para o usuário. A API responde em inglês (mensagens de erro e de
// validação dos contratos); a interface é em pt-BR (RC7). A tradução usa o texto da mensagem, que
// é fixo por regra; o `code` do erro continua sendo a chave estável para a lógica.
//
// Ao criar uma mensagem nova na API ou em `@brokia/shared`, acrescente a tradução aqui. Mensagem
// desconhecida cai no texto genérico (erros) ou em "Valor inválido." (campos).
const MESSAGES: Record<string, string> = {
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
};

/** Mensagens com valores variáveis. */
const PATTERNS: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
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
