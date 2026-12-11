import { situacaoPedidaDasAtividades } from "../server/intencaoAtividade.js";

export function pedidoOperacional(mensagens) {
  const perguntas = mensagens.filter(m => m?.role === "user" && typeof m.content === "string")
    .slice(-3).map(m => m.content.split("\n\nTexto lido da imagem:")[0].trim());
  const atual = perguntas.at(-1) || "";
  const anterior = perguntas.at(-2) || "";
  const normalizar = texto => texto.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
  const pedeOrigem = texto => /\batividades?\b/.test(texto) && /\bacompanhamentos?\b/.test(texto) &&
    /\b(?:ger\w+|origin\w+|vinculad\w+|veio|criou|provem)\b/.test(texto);
  const numeros = texto => [...new Set((texto.toUpperCase().match(/\b[A-Z]{1,4}\d{2,6}-\d{2}(?: TESTE)?\b/g) || []))];
  const numero = texto => { const encontrados = numeros(texto); return encontrados.length === 1 ? encontrados[0] : ""; };
  const nomePdf = texto => texto.match(/["“]([^"”]+\.pdf)["”]/i)?.[1];
  const continuacao = Boolean(numero(atual)) && atual.replace(/[.!?]$/,"").toUpperCase() === numero(atual);
  const escolheuDraft = Boolean(nomePdf(atual)) && /\bdraft\b/i.test(anterior);
  const pergunta = continuacao || escolheuDraft ? anterior : atual;
  const busca = normalizar(pergunta);
  const processo = numero(atual) || numero(pergunta) || (/\b(?:esse|este|desse|deste|nesse|neste) (?:processo|embarque)\b|mudar de novo/.test(busca) ? numero(anterior) : "");
  const dataNaMensagem = atual.match(/\b\d{2}\/\d{2}(?:\/\d{4})?\b/)?.[0];
  const trechoNaMensagem = atual.match(/["“]([^"”]{3,})["”]/)?.[1];
  const anteriorSoNumero = numero(anterior) && anterior.replace(/[.!?]$/,"").toUpperCase() === numero(anterior);
  const perguntaDaNota = anteriorSoNumero ? perguntas.at(-3) || "" : anterior;
  const respondendoSobreNota = pedeOrigem(normalizar(perguntaDaNota)) && (/^(?:dia\s+)?\d{2}\/\d{2}(?:\/\d{4})?[.! ]*$/i.test(atual) ||
    /^["“][^"”]+["”][.! ]*$/.test(atual));
  if (pedeOrigem(busca) || respondendoSobreNota) {
    const respostas = mensagens.slice(0, mensagens.findLastIndex(item => item?.role === "user"));
    const contexto = respostas.findLast(item => ["user", "assistant"].includes(item?.role) && numeros(String(item.content ?? "")).length);
    const ultimoTexto = respostas.findLast(item => item?.role === "assistant" && item.content)?.content ?? "";
    const datas = [...String(ultimoTexto).matchAll(/^\s*\*\*(\d{2}\/\d{2}\/\d{4})\*\*/gm)];
    const data = dataNaMensagem || pergunta.match(/\b\d{2}\/\d{2}(?:\/\d{4})?\b/)?.[0];
    const referencia = trechoNaMensagem || pergunta.match(/["“]([^"”]{3,})["”]/)?.[1];
    const recente = /\b(?:ultimo|mais recente)\b/.test(busca) || (!data && !referencia && !continuacao &&
      /(?:último|ultimo|mais recente).*acompanhamento|acompanhamento.*(?:último|ultimo|mais recente)/i.test(anterior));
    return {
      acao: "fontes", modo: "origemAcompanhamento",
      numero: numeros(atual).length ? numero(atual) : numeros(pergunta).length ? numero(pergunta) : numero(String(contexto?.content ?? "")),
      referencia, data: data || (!recente && datas.length === 1 ? datas[0][1] : undefined), recente,
    };
  }
  const situacao = situacaoPedidaDasAtividades(pergunta, anterior);
  const doProcesso = numeros(pergunta).length || continuacao ||
    /\b(?:(?:desse|deste|nesse|neste|do|no) processo)\b/.test(busca) || !/\batividades\b/.test(busca);
  if (situacao && doProcesso && !/\b(?:o que falta|requisitos?|por que|motivo|historico|acompanhamento)\b/.test(busca)) {
    const contexto = mensagens.slice(0, mensagens.findLastIndex(item => item?.role === "user"))
      .findLast(item => ["user", "assistant"].includes(item?.role) && numeros(String(item.content ?? "")).length);
    return {
      acao: "atividadesSituacao",
      numero: numeros(atual).length ? numero(atual) : numeros(pergunta).length ? numero(pergunta) : numero(String(contexto?.content ?? "")),
      situacao, somenteTotal: /\b(?:quantas|quantidade|total de)\b/.test(busca) && !/\b(?:liste|mostre|traga)\b/.test(busca),
      periodo: pergunta,
    };
  }
  if (!/\b(?:nao|pare|cancel\w*|desativ\w*|remov\w*|exclu\w*)\b/.test(busca) &&
      /\b(?:avis[ea]|alert[ea]|notifiqu[ea]|acompanh[ea]|monitor[ea])\b/.test(busca) &&
      /(?:previsao|eta|data).*chegada|\beta\b/.test(busca)) {
    return {acao:"alertaChegada",numero:numeros(atual).length ? numero(atual) : processo || numero(anterior)};
  }
  if (/\bdraft\b/.test(busca) && /\b(?:bate|conf[ei]r\w*|compar\w*|diverg\w*)\b/.test(busca)) return {acao:"documentos",modo:"draft",numero:processo,referencia:nomePdf(atual) || nomePdf(pergunta)};
  if (/\b(?:cliente|importador|exportador)\b/.test(busca) && /\b(?:respond\w*|respost\w*|retorno|rascunho|avis\w*)\b/.test(busca) && /atras|entrega/.test(busca)) return {acao:"fontes",modo:"retornoEntrega",numero:processo};
  if (/passagem (?:de )?(?:turno|plantao|carteira)|sair de ferias|vou (?:tirar|entrar de) ferias/.test(busca)) return {acao:"plantao",modo:"minhaCarteira",pergunta};
  if (/cheg|desembarc/.test(busca) && /sem (?:confirmacao|liberacao|validacao) documental|pendencias? documentais|documentacao pendente/.test(busca)) {
    const dias = busca.match(/proxim[oa]s?\s+(\d+|um|dois|tres|quatro|cinco|seis|sete)\s+dias?/);
    const porExtenso = {um:1,dois:2,tres:3,quatro:4,cinco:5,seis:6,sete:7};
    return {acao:"documentos",modo:"filaChegadas",dias:dias ? porExtenso[dias[1]] ?? Number(dias[1]) : 3,
      modalidade:/maritim/.test(busca)?"M":/aere/.test(busca)?"A":/rodoviari|terrestr/.test(busca)?"T":undefined};
  }
  return null;
}

export function textoOperacional(resultado) {
  const partes = [resultado.resposta || resultado.titulo];
  const celula = valor => (valor instanceof Date ? valor.toISOString().slice(0,10).split("-").reverse().join("/") : String(valor ?? "—"))
    .replace(/\|/g,"\\|").replace(/\s+/g," ").trim();
  for (const tabela of resultado.tabelas || [{linhas:resultado.linhas}]) {
    if (!tabela.linhas?.length) continue;
    const colunas = Object.keys(tabela.linhas[0]);
    partes.push(`| ${colunas.join(" | ")} |\n| ${colunas.map(()=>"---").join(" | ")} |\n` +
      tabela.linhas.map(l=>`| ${colunas.map(c=>celula(l[c])).join(" | ")} |`).join("\n"));
  }
  if (resultado.nota) partes.push(resultado.nota);
  return partes.join("\n\n");
}
