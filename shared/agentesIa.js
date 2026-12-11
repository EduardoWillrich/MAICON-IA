import { botaoDaPergunta } from "../server/intencaoAtividade.js";

export const nomesDosAgentes = {
  operacional: "Operacional", comercial: "Comercial", pricing: "Pricing", documental: "Documental", financeiro: "Financeiro", qualidade: "Qualidade", pessoal: "Pessoal", catalogo: "Catálogo HeadCargo",
};

const normalizar = texto => String(texto ?? "").trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const chamaPessoal = texto => /^(?:oi[,! ]+|ola[,! ]+)?maicon pessoal\b/i.test(texto);
const setorNomeado = /^(?:maicon|agente)\s+(operacional|comercial|pricing|documental|financeiro|qualidade|procedimentos)\b[\s,:–-]*/;
const mencionaPrazo = /^(?:(?:e|para|em|no|na|ate|desde|so|apenas|na verdade)[, ]+)*(?:hoje|ontem|amanha|agora|esta semana|nesta semana|semana (?:passada|que vem)|(?:este|neste|desse) mes|mes (?:passado|que vem)|\d{1,2}\/\d{1,2})\b/;
const referenciaCurta = /^(?:e\s+)?(?:[a-z]{1,4}\d{2,6}-\d{2}(?:\s+teste)?|(?:do|no|para o)\s+[a-z]{1,4}\d{2,6}-\d{2})[?!.]*$/;
const continuaComReferencia = /^(?:(?:e\s+)?(?:ness[ea]s?|nest[ea]s?|dess[ea]s?|dest[ea]s?|(?:do|da|no|na|para)\s+(?:mesm[oa]|ess[ea]|est[ea]))|e (?:o|a|os|as|quais))\b/;

export function modoPessoal(mensagens) {
  for (const item of [...mensagens].reverse()) {
    if (item?.role !== "user") continue;
    const texto = normalizar(item.content);
    if (/^(?:sair|saia|encerre) (?:do |o )?modo pessoal\b/.test(texto)) return false;
    if (chamaPessoal(texto)) return true;
  }
  return false;
}

export function pedidoPendenciasFinanceiras(texto, visao) {
  if (visao !== "financeiro") return null;
  const pedido = String(texto ?? "").trim().split(/\n\ntexto lido da imagem:/i)[0];
  const consulta = pedido.match(/\b(?:pend[eê]ncias(?:\s+financeiras)?|(?:faturas|t[ií]tulos)\s+em\s+aberto)\s+d[oea]\s+cliente\b\s*[:–-]?\s*(.*)$/i);
  if (!consulta) return null;
  const cliente = consulta[1].replace(/[?!]+$/, "").replace(/^["“]|["”]$/g, "").trim();
  return { cliente };
}

export function agenteDoPedido(texto, anterior) {
  const fala = normalizar(texto).split("\n\ntexto lido da imagem:")[0];
  if (chamaPessoal(fala)) return "pessoal";
  const setor = fala.match(setorNomeado)?.[1];
  const pedido = setor ? fala.replace(setorNomeado, "") : fala;
  if ((!pedido && !setor) || botaoDaPergunta(pedido) ||
    /^(?:(?:por favor|agora)[, ]+)?(?:conclua|concluir|cancele|cancelar|abra|preencha|altere|atualize|lance|execute|restaure|envie|salve|avise|alerte|monitore|lembre|memorize|esqueca|guarde)\b/.test(pedido) ||
    /\b(?:e depois|quero que (?:o bot )?|pode|consegue)\s+(?:conclu\w+|cancel\w+|preench\w+|alter\w+|atualiz\w+|lanc\w+|execut\w+|restaur\w+|envi\w+|salv\w+)\b/.test(pedido)) return null;
  const qualidade = setor === "qualidade" || setor === "procedimentos" ||
    /\b(?:procedimentos? internos?|procedimentos? de qualidade|padroes? de qualidade|nao conformidades?|(?:dc|pop|pq)[\s._-]*\d{1,4})\b/.test(pedido) ||
    /^(?:procedimentos|(?:onde (?:encontro|encontrar)|como consultar|quais|listar|mostre)\b.*\bprocedimentos)\b/.test(pedido);
  if (/\b(?:abra|mostre|imprima|edite|ajuste|inclua|inclui|adicione|gere|gerar|crie|monte)\b/.test(pedido) &&
    (/\b(?:editor|layout|modelo de impressao)\b/.test(pedido) || (!qualidade && /\b(?:imprima|imprimir|pdf)\b/.test(pedido)))) return null;
  if (setor) return setor === "procedimentos" ? "qualidade" : setor;
  if (qualidade) return "qualidade";
  if (/\b(?:documental|documentos? (?:estao )?pendentes?|checklist documental|ce mercante|lacre|vgm|draft|minuta|ce liberado|conhecimento de embarque)\b/.test(pedido)) return "documental";
  if (/\b(?:financeiro|faturamento|faturas?|pagamentos?|recebimentos?|cobrancas?|inadimplencia|comissoes?|lucr[oa]s?|conciliacao|faturar|contas? a (?:pagar|receber))\b/.test(pedido)) return "financeiro";
  if (/\barmador(?:es)?\b/.test(pedido) && /\b(?:cotac(?:ao|oes)|e-?mails?|rotas?|embarques?|desembarques?|origem|destino|atendem|atenderam|portos?|para|entre)\b/.test(pedido)) return "pricing";
  if (/\b(?:pricing|precificacao|tarifarios?|free time|vencimento de ofertas?|compar(?:e|ar) (?:as |duas )?ofertas?|cotac(?:ao|oes) (?:de frete|maritimas?|aereas?))\b/.test(pedido)) return "pricing";
  if (/\b(?:comercial|comerciais|inside|propostas?|recompras?|vendedores?|relacionamento|carteira de clientes)\b/.test(pedido)) return "comercial";
  if ((mencionaPrazo.test(pedido) && pedido.length <= 90) || referenciaCurta.test(pedido) || continuaComReferencia.test(pedido)) {
    const contexto = agenteDoPedido(anterior);
    if (contexto && !/\b(?:embarques?|desembarques?|navios?|conteineres?|voos?)\b/.test(pedido)) return contexto;
  }
  if (/\b(?:processos?|atividades?|pendencias?|embarques?|desembarques?|carga|conteineres?|navios?|voos?|atrasos?|carteira|gargalos?)\b|\bcomo (?:esta|ta|vai) (?:o )?meu dia\b/.test(pedido)) return "operacional";
  if (/\bclientes?\b/.test(pedido) && !continuaComReferencia.test(pedido)) return "comercial";
  return null;
}

export function agenteDaConversa(mensagens) {
  if (modoPessoal(mensagens)) return "pessoal";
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
