// Grafo do chat (PRD, seção 11.3): agent ↔ tools, sem checkpointer (o histórico vem do
// PostgreSQL). O agente recebe só as tools que o papel do usuário pode usar; todas são somente
// leitura e passam pelos services com o RequestContext do usuário (escopo de carteira incluído).
// Depois de 8 chamadas de tool no turno o agente tem de responder com o que já consultou.
import { AIMessage, HumanMessage, type BaseMessage } from '@langchain/core/messages';
import { END, MessagesAnnotation, START, StateGraph } from '@langchain/langgraph';
import { ToolNode } from '@langchain/langgraph/prebuilt';
import type { RequestContext } from '../../../shared/context/request-context.js';
import { createChatModel } from '../model.js';
import { buildChatTools, toolLabel } from '../tools/index.js';
import type { ToolCallRecord } from '../tools/registry.js';

export const CHAT_MAX_TOOL_CALLS = 8;
export const CHAT_RECURSION_LIMIT = 20;
export const CHAT_TIMEOUT_MS = 60_000;
const CHAT_MAX_OUTPUT_TOKENS = 2_048;

const TOOL_LIMIT_NOTE =
  'Limite de consultas deste turno atingido. Responda agora com as informações já obtidas e, se faltar algo, diga o que não foi possível consultar.';

export interface ChatGraphHooks {
  /** Chamada de tool pedida pelo modelo (vira o evento SSE `tool`). */
  onToolStart?: (name: string, label: string) => void;
  /** Métrica de cada execução de tool (nome, sucesso, duração; nunca o conteúdo). */
  onToolCall?: (record: ToolCallRecord) => void;
}

export interface ChatUsage {
  inputTokens: number;
  outputTokens: number;
  toolCalls: number;
}

/** Monta o grafo compilado para um turno. `usage` acumula os tokens de todas as chamadas. */
export function buildChatGraph(ctx: RequestContext, hooks: ChatGraphHooks = {}) {
  const tools = buildChatTools(ctx, hooks.onToolCall);
  const model = createChatModel({ maxOutputTokens: CHAT_MAX_OUTPUT_TOKENS, streaming: true });
  const withTools = tools.length > 0 ? model.bindTools(tools) : model;
  const usage: ChatUsage = { inputTokens: 0, outputTokens: 0, toolCalls: 0 };

  const agent = async (
    state: typeof MessagesAnnotation.State,
    config?: Parameters<typeof model.invoke>[1],
  ) => {
    const limitReached = usage.toolCalls >= CHAT_MAX_TOOL_CALLS;
    const messages: BaseMessage[] = limitReached
      ? [...state.messages, new HumanMessage(TOOL_LIMIT_NOTE)]
      : state.messages;
    // Mesmo modelo com tools (o histórico tem chamadas de tool); passado o limite, os novos
    // pedidos de tool são descartados e vale só o texto.
    const response = await withTools.invoke(messages, config);

    if (response.usage_metadata) {
      usage.inputTokens += response.usage_metadata.input_tokens ?? 0;
      usage.outputTokens += response.usage_metadata.output_tokens ?? 0;
    }
    // Sem tools depois do limite: descarta pedidos de tool que ainda venham.
    const calls = limitReached ? [] : (response.tool_calls ?? []);
    usage.toolCalls += calls.length;
    for (const call of calls) hooks.onToolStart?.(call.name, toolLabel(call.name));
    if (limitReached && response.tool_calls?.length) {
      const text = typeof response.content === 'string' ? response.content : response.text;
      return {
        messages: [
          new AIMessage({
            id: response.id,
            content: text || 'Não consegui concluir a consulta dentro do limite deste turno.',
          }),
        ],
      };
    }
    return { messages: [response] };
  };

  const route = (state: typeof MessagesAnnotation.State) => {
    // Com streaming a resposta pode ser um AIMessageChunk (não herda de AIMessage).
    const last = state.messages.at(-1);
    const calls = last && 'tool_calls' in last ? (last as AIMessage).tool_calls : undefined;
    return (calls?.length ?? 0) > 0 ? 'tools' : END;
  };

  const graph = new StateGraph(MessagesAnnotation)
    .addNode('agent', agent)
    .addNode('tools', new ToolNode(tools))
    .addEdge(START, 'agent')
    .addConditionalEdges('agent', route, ['tools', END])
    .addEdge('tools', 'agent')
    .compile();

  return { graph, usage };
}
