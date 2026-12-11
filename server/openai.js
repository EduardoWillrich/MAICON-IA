import { lerStreamChat } from "./streamChat.js";

export const MODELO_OPENAI = "gpt-5.4";

function erroDaResposta(erro, status) {
  let mensagem = "A OpenAI não conseguiu processar a solicitação.";
  if (status === 401) mensagem = "A chave da OpenAI é inválida ou não está configurada.";
  else if (status === 403 || status === 404) mensagem = "O projeto da OpenAI não tem acesso ao GPT-5.4.";
  else if (status === 429) mensagem = erro?.code === "insufficient_quota"
    ? "A cota da OpenAI acabou."
    : "O limite de solicitações da OpenAI foi atingido. Tente novamente em instantes.";
  else if (erro?.code === "context_length_exceeded") mensagem = "A conversa excede a janela de contexto da OpenAI.";
  else if (status >= 500) mensagem = "A OpenAI está indisponível no momento. Tente novamente em instantes.";
  return Object.assign(new Error(mensagem), { status });
}

export async function pedirOpenAI(chave, corpo, aoTexto, sinal) {
  const acesso = String(chave ?? "").trim();
  if (!acesso) throw erroDaResposta(null, 401);
  const mensagens = (Array.isArray(corpo.messages) ? corpo.messages : []).map(({ role, content, tool_call_id, tool_calls }) => ({
    role, content,
    ...(role === "tool" ? { tool_call_id } : {}),
    ...(role === "assistant" && tool_calls?.length ? { tool_calls } : {}),
  }));
  const tools = Array.isArray(corpo.tools) ? corpo.tools : [];
  const maxTokens = Number(corpo.max_tokens);
  const temperatura = Number(corpo.temperature);
  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    signal: sinal,
    redirect: "error",
    headers: { Authorization: `Bearer ${acesso}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODELO_OPENAI,
      messages: mensagens,
      stream: true,
      stream_options: { include_usage: true },
      store: false,
      reasoning_effort: "none",
      temperature: Number.isFinite(temperatura) ? temperatura : 0.3,
      ...(Number.isInteger(maxTokens) && maxTokens > 0 ? { max_completion_tokens: maxTokens } : {}),
      ...(tools.length ? { tools } : {}),
      ...(tools.length && corpo.parallel_tool_calls === false ? { parallel_tool_calls: false } : {}),
      ...(tools.length && corpo.tool_choice ? { tool_choice: corpo.tool_choice } : {}),
      ...(corpo.response_format ? { response_format: corpo.response_format } : {}),
    }),
  });
  if (!resp.ok || !resp.body) {
    const dados = await resp.json().catch(() => ({}));
    throw erroDaResposta(dados?.error, resp.ok ? 502 : resp.status);
  }
  return lerStreamChat(resp, aoTexto, {
    contexto: 1_050_000,
    tratarErro: erroDaResposta,
    mensagemVazia: "O GPT-5.4 não devolveu resposta.",
  });
}
