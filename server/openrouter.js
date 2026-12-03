import { lerStreamChat, usoDaResposta } from "./streamChat.js";

export const MODELO_RESPOSTA = "nemotron-3.5-lightning";
export const MODELO_OPENROUTER = "nvidia/nemotron-3.5-lightning:free";

export function modelosOpenRouter() {
  return [MODELO_OPENROUTER];
}

export function modeloDaEtapa() {
  return modelosOpenRouter()[0];
}

function erroHttp(mensagem, status) {
  const erro = new Error(mensagem || "O OpenRouter não respondeu.");
  if (status) erro.status = status;
  return erro;
}

function erroDaResposta(erro, status) {
  const origem = erro?.metadata?.limit_source;
  if (status === 429) {
    const mensagem = origem === "upstream_provider_shared_pool" || erro?.metadata?.provider_name
      ? "O provedor do modelo está temporariamente no limite de capacidade. Tente novamente em instantes."
      : "O limite de solicitações do OpenRouter foi atingido. Tente novamente quando a cota for renovada.";
    return erroHttp(mensagem, status);
  }
  if (status >= 500 || erro?.message === "Provider returned error") {
    return erroHttp("O provedor de IA está indisponível no momento. Tente novamente em instantes.", status);
  }
  return erroHttp(erro?.message || `O OpenRouter respondeu ${status}.`, status);
}

export async function pedirOpenRouter(chave, corpo, aoTexto, sinal) {
  const acesso = String(chave ?? "").trim();
  if (!acesso) throw erroHttp("A chave do OpenRouter não está configurada.", 401);
  const tools = Array.isArray(corpo?.tools) ? corpo.tools : [];
  const maxTokens = Number(corpo?.max_tokens);
  const temperatura = Number(corpo?.temperature);
  const requisitar = (stream) => fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    signal: sinal,
    headers: {
      Authorization: `Bearer ${acesso}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODELO_OPENROUTER,
      messages: Array.isArray(corpo?.messages) ? corpo.messages : [],
      stream,
      reasoning: { enabled: false },
      temperature: Number.isFinite(temperatura) ? temperatura : 0.3,
      ...(Number.isInteger(maxTokens) && maxTokens > 0 ? { max_tokens: maxTokens } : {}),
      ...(tools.length ? { tools } : {}),
      ...(tools.length && corpo.tool_choice ? { tool_choice: corpo.tool_choice } : {}),
      ...(corpo?.response_format ? { response_format: corpo.response_format } : {}),
    }),
  });
  const resp = await requisitar(true);
  if (!resp.ok || !resp.body) {
    const dados = await resp.json().catch(() => ({}));
    if (resp.status === 429 && dados?.error?.metadata?.provider_name && !sinal?.aborted) {
      const segunda = await requisitar(false);
      const dadosSegunda = await segunda.json().catch(() => ({}));
      if (!segunda.ok || dadosSegunda.error) {
        throw erroDaResposta(dadosSegunda.error, Number(dadosSegunda.error?.code) || segunda.status);
      }
      const { content, tool_calls } = dadosSegunda.choices?.[0]?.message ?? {};
      if (!String(content ?? "").trim() && !tool_calls?.length) throw erroHttp("O modelo gratuito não devolveu resposta.", 502);
      if (content) aoTexto?.(content);
      const uso = usoDaResposta(dadosSegunda.usage, 1000000);
      return { role: "assistant", content: content || "", ...(uso ? { uso } : {}), ...(tool_calls?.length ? { tool_calls } : {}) };
    }
    throw erroDaResposta(dados.error, Number(dados.error?.code) || resp.status);
  }
  return lerStreamChat(resp, aoTexto, {
    contexto: 1000000,
    tratarErro: erroDaResposta,
    mensagemVazia: "O modelo gratuito não devolveu resposta.",
  });
}
