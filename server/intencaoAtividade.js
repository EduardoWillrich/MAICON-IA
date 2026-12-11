const normalizar = (v) => String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function botaoDaPergunta(texto) {
  const t = normalizar(texto);
  if (!/atividad/.test(t)) return "";
  const verbos = [
    ["desbloqueie|desbloqueia|desbloquear", "DESBLOQUEAR"], ["bloqueie|bloqueia|bloquear", "BLOQUEAR"],
    ["cancele|cancela|cancelar", "CANCELAR"], ["conclua|conclui|concluir", "CONCLUIR"],
    ["restaure|restaura|restaurar|reative|reativa|reativar", "RESTAURAR"],
    ["encerre|encerra|encerrar", "ENCERRAR"], ["reabra|reabre|reabrir", "REABRIR"],
    ["inicie|inicia|iniciar", "INICIAR"], ["retome|retoma|retomar", "RETOMAR"],
    ["pause|pausa|pausar", "PAUSAR"], ["libere|libera|liberar", "LIBERAR"],
  ];
  for (const [verbo, botao] of verbos) {
    const comando = new RegExp(`(?:^|[;.!?]|\\be\\s+(?:depois\\s+)?)(?:\\s*(?:por favor|agora)[,:]?\\s*)?(?:${verbo})\\b`);
    const pedido = new RegExp(`\\b(?:pode|poderia|quero|preciso|gostaria|mande|manda|peca)\\s+(?:que\\s+)?(?:(?:o|a)\\s+)?(?:bot\\s+)?(?:para\\s+)?(?:${verbo})\\b`);
    if ((comando.test(t) || pedido.test(t)) && !new RegExp(`\\b(?:nao|sem)\\s+(?:${verbo})\\b`).test(t)) return botao;
  }
  return "";
}

export function consultaDeAtividade(texto) {
  const t = normalizar(texto);
  return /atividad/.test(t) && !botaoDaPergunta(t) && /\b(?:leia|ler|consulte|consultar|mostre|mostrar|veja|ver|diga|qual|quais|como|o que falta|o que precis[ao]|o que devo|o que tem que|sem alterar|sem concluir)\b/.test(t);
}

export function situacaoPedidaDasAtividades(texto, anterior = "") {
  const pedido = normalizar(texto).split("\n\ntexto lido da imagem:")[0];
  const continuacao = /^\s*(?:e\s+)?(?:as\s+)?(?:concluidas?|pendentes?|abertas?|canceladas?|atrasadas?|nao (?:concluidas?|realizadas?|iniciadas?)|em (?:andamento|espera))[?!.\s]*$/.test(pedido) &&
    /\batividades\b/.test(normalizar(anterior));
  if ((!/\batividades\b/.test(pedido) && !continuacao) || botaoDaPergunta(pedido)) return "";
  const filtros = [
    ["nao_concluidas", /\bnao concluidas?\b/], ["nao_realizadas", /\bnao realizadas?\b/],
    ["nao_iniciadas", /\b(?:ainda )?nao iniciadas?\b/], ["concluidas", /(?<!nao )\b(?:concluidas?|finalizadas?|terminadas?)\b/],
    ["canceladas", /\bcanceladas?\b/], ["atrasadas", /\batrasadas?\b/],
    ["andamento", /\bem andamento\b/], ["espera", /\bem espera\b/], ["pendentes", /\b(?:pendentes?|abertas?)\b/],
  ].filter(([, expressao]) => expressao.test(pedido));
  if (filtros.length) return filtros.length === 1 ? filtros[0][0] : "";
  return /\btodas as atividades\b/.test(pedido) ? "todas" : "";
}

export function pedidoOrientacaoAtividades(texto, anterior) {
  const pedido = normalizar(texto).split("\n\ntexto lido da imagem:")[0];
  if (!consultaDeAtividade(pedido) || !/\batividades\b/.test(pedido) ||
    !/\b(?:o que (?:falta|precis[ao]|devo|tem que)|como|quais (?:sao )?os (?:passos|requisitos))\b.*\b(?:concluir|finalizar|encerrar)\b/s.test(pedido) ||
    /\b(?:documental|do comercial|do inside|do operacional|do financeiro|do setor)\b/.test(pedido)) return null;
  const ultimo = normalizar(anterior);
  const referencia = /\b(?:essas|estas|dessas|destas) atividades\b/.test(pedido) && /\b(?:atividades?|pendencias?)\b/.test(ultimo) ? ultimo : "";
  const numeros = (valor) => [...new Set(valor.match(/\b[a-z]{1,4}\d{2,6}-\d{2}(?: teste)?\b/g) || [])];
  const processos = numeros(pedido);
  const citados = processos.length ? processos : numeros(referencia);
  if (citados.length > 1) return null;
  const recorte = (valor) => /\batrasad[ao]s?\b/.test(valor) ? "atrasadas" : /\bhoje\b/.test(valor) ? "hoje" : "abertas";
  const escopo = recorte(pedido);
  return { numero: citados[0]?.toUpperCase() || "", escopo: escopo === "abertas" ? recorte(referencia) : escopo };
}
