export function usoDaResposta(contagem, contexto) {
  if (!contagem) return null;
  const entrada = Number(contagem.prompt_tokens) || 0;
  const saida = Number(contagem.completion_tokens) || 0;
  const total = Number(contagem.total_tokens) || entrada + saida;
  const raciocinio = Number(contagem.completion_tokens_details?.reasoning_tokens) || 0;
  return total ? { entrada, saida, total, contexto, ...(raciocinio ? { raciocinio } : {}) } : null;
}

export async function lerStreamChat(resp, aoTexto, { contexto, tratarErro, mensagemVazia }) {
  const leitor = resp.body.getReader();
  const decodificar = new TextDecoder();
  let resto = "";
  let content = "";
  const ferramentas = [];
  let uso = null;
  const ler = (linha) => {
    const texto = String(linha ?? "").trim();
    if (!texto.startsWith("data:")) return;
    const bruto = texto.slice(5).trim();
    if (!bruto || bruto === "[DONE]") return;
    let pedaco;
    try {
      pedaco = JSON.parse(bruto);
    } catch {
      return;
    }
    if (pedaco.error) throw tratarErro(pedaco.error, Number(pedaco.error.code) || 502);
    const delta = pedaco.choices?.[0]?.delta || {};
    const trecho = String(delta.content ?? "");
    if (trecho) {
      content += trecho;
      aoTexto?.(trecho);
    }
    for (const chamada of delta.tool_calls ?? []) {
      const indice = Number.isInteger(chamada.index) ? chamada.index : ferramentas.length;
      while (ferramentas.length <= indice) ferramentas.push({ id: "", nome: "", argumentos: "" });
      const atual = ferramentas[indice];
      if (chamada.id) atual.id = chamada.id;
      if (chamada.function?.name) atual.nome += chamada.function.name;
      if (chamada.function?.arguments) atual.argumentos += chamada.function.arguments;
    }
    uso = usoDaResposta(pedaco.usage, contexto) ?? uso;
  };
  while (true) {
    const { done, value } = await leitor.read();
    if (done) break;
    resto += decodificar.decode(value, { stream: true });
    const linhas = resto.split("\n");
    resto = linhas.pop() ?? "";
    for (const linha of linhas) ler(linha);
  }
  if (resto.trim()) ler(resto);
  const toolsSaida = ferramentas
    .filter((item) => item.nome)
    .map((item, indice) => ({
      id: item.id || `call_${indice}_${item.nome}`,
      type: "function",
      function: { name: item.nome, arguments: item.argumentos || "{}" },
    }));
  if (!content.trim() && !toolsSaida.length) throw Object.assign(new Error(mensagemVazia), { status: 502 });
  return {
    role: "assistant",
    content,
    ...(uso ? { uso } : {}),
    ...(toolsSaida.length ? { tool_calls: toolsSaida } : {}),
  };
}
