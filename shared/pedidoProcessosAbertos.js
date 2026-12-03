import { aberturaDaPergunta } from "../server/pedidoMeuDia.js";

export function perguntaMeusProcessosAbertos(texto) {
  const { pedido } = aberturaDaPergunta(texto);
  const lista = pedido.replace(/^(?:quais(?: sao)?|liste|mostre(?:-me)?|me mostre|quero ver|ver)\s+/, "")
    .replace(/^os\s+/, "").replace(/,?\s+por favor$/, "");
  return /^(?:meus processos (?:em aberto|abertos)|processos (?:em aberto|abertos) (?:da minha carteira|vinculados a mim|sob minha responsabilidade))$/.test(lista);
}

export function perguntaAtrasosDaCarteira(texto, anterior) {
  const { pedido } = aberturaDaPergunta(texto);
  if (/^(?:quais(?: sao)? (?:as )?)?atividades(?: minhas)? (?:estao |estao em )?(?:atrasadas|atraso) nos meus processos em aberto$/.test(pedido)) return true;
  return perguntaMeusProcessosAbertos(anterior) &&
    /^(?:e )?quais(?: (?:desses|dos meus) processos)? (?:tem|estao com|estao com alguma) atividades? (?:atrasadas?|em atraso)$/.test(pedido);
}
