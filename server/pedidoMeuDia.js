export function aberturaDaPergunta(texto) {
  const chave = String(texto ?? "").normalize("NFD").replace(/\p{M}/gu, "")
    .toLowerCase().replace(/\s+/g, " ").trim();
  const saudacao = chave.match(/^(?:(?:oi|ola)[\s,.!?;:–—-]+)?(bom dia|boa tarde|boa noite|oi|ola)\b/);
  const cumprimento = saudacao?.[1] || "";
  let pedido = chave.slice(saudacao?.[0].length ?? 0).replace(/^[\s,.!?;:–—-]+/, "");
  const tudoBem = /^(?:tudo (?:bem|bom|certo)(?: com voce)?|como (?:voce esta|vai|esta))(?=$|[,.!?;:–—-]|\s+(?:e\s+)?o que\b)/.exec(pedido);
  if (tudoBem) pedido = pedido.slice(tudoBem[0].length).replace(/^[\s,.!?;:–—-]+/, "");
  if (saudacao || tudoBem) pedido = pedido.replace(/^e\s+/, "");
  pedido = pedido.replace(/[\s.!?]+$/, "");
  return { cumprimento, perguntouComoEsta: Boolean(tudoBem), pedido };
}

export function perguntaMeuDia(texto) {
  const { pedido } = aberturaDaPergunta(texto);
  return /^(?:como (?:esta|ta|vai) (?:o )?meu dia|o que (?:eu )?preciso fazer hoje|o que temos (?:pra|para) hoje|o que (?:tem|tenho) (?:pra|para) hoje|qual (?:e )?a minha agenda de hoje)$/.test(pedido);
}
