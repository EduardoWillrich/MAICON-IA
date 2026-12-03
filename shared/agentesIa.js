import { botaoDaPergunta } from "../server/intencaoAtividade.js";

export const nomesDosAgentes = {
  operacional: "Operacional", comercial: "Comercial", pricing: "Pricing", documental: "Documental", financeiro: "Financeiro", qualidade: "Qualidade",
};

const normalizar = texto => String(texto ?? "").trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function agenteDoPedido(texto, anterior) {
  const pedido = normalizar(texto).split("\n\ntexto lido da imagem:")[0];
  if (!pedido || botaoDaPergunta(pedido) ||
    /^(?:(?:por favor|agora)[, ]+)?(?:conclua|concluir|cancele|cancelar|abra|preencha|altere|atualize|lance|execute|restaure|envie|salve|avise|alerte|monitore|lembre|memorize|esqueca|guarde)\b/.test(pedido) ||
    /\b(?:e depois|quero que (?:o bot )?|pode|consegue)\s+(?:conclu\w+|cancel\w+|preench\w+|alter\w+|atualiz\w+|lanc\w+|execut\w+|restaur\w+|envi\w+|salv\w+)\b/.test(pedido)) return null;
  if (/\b(?:maicon procedimentos|procedimentos? internos?|procedimentos? de qualidade|padroes? de qualidade|nao conformidades?|(?:dc|pop|pq)[\s._-]*\d{1,4})\b/.test(pedido) ||
    /^(?:procedimentos|(?:onde (?:encontro|encontrar)|como consultar|quais|listar|mostre)\b.*\bprocedimentos)\b/.test(pedido)) return "qualidade";
  if (/\b(?:editor|layout|imprima|imprimir|pdf|modelo de impressao)\b/.test(pedido) &&
    /\b(?:abra|mostre|imprima|edite|ajuste|inclua|inclui|adicione|gere|gerar|crie|monte)\b/.test(pedido)) return null;
  if (/\b(?:documental|documentos? (?:estao )?pendentes?|checklist documental|ce mercante|lacre|vgm|draft|minuta|ce liberado)\b/.test(pedido)) return "documental";
  if (/\b(?:financeiro|faturamento|faturas?|pagamentos?|recebimentos?|cobrancas?|inadimplencia|comissoes?|lucr[oa]s?|conciliacao|faturar)\b/.test(pedido)) return "financeiro";
  if (/\b(?:pricing|precificacao|tarifarios?|free time|vencimento de ofertas?|compar(?:e|ar) (?:as |duas )?ofertas?)\b/.test(pedido)) return "pricing";
  if (/\b(?:comercial|inside|clientes?|propostas?|recompras?|vendedores?|relacionamento)\b/.test(pedido)) return "comercial";
  if (/\b(?:processos?|atividades?|pendencias?|embarques?|desembarques?|carga|conteineres?|navios?|voos?|atrasos?|carteira|gargalos?)\b|\bcomo (?:esta|ta|vai) (?:o )?meu dia\b/.test(pedido)) return "operacional";
  if (/^(?:e\s+)?(?:hoje|ontem|amanha|agora|ness[ea]s?|dess[ea]s?|e (?:o|a|os|as|quais))\b/.test(pedido)) return agenteDoPedido(anterior);
  return null;
}

export function agenteDaConversa(mensagens) {
  const pedidos = mensagens.filter(item => item?.role === "user" &&
    !/^(?:consulte de novo|consulte o banco|nao liste nomes de tabela|consulte o log em mov_)/.test(normalizar(item.content)));
  let anterior;
  let agente = null;
  for (const pedido of pedidos) {
    const direto = agenteDoPedido(pedido.content);
    agente = direto ?? agenteDoPedido(pedido.content, anterior);
    if (!agente || direto) anterior = pedido.content;
  }
  return agente;
}
