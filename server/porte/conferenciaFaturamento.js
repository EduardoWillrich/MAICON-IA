const tipos = [
  { lado:"Custo", valorOferta:"custoOferta", moedaOferta:"moedaCustoOferta", valorProcesso:"Custo no processo", moedaProcesso:"Moeda de custo", diferenca:"Diferença de custo" },
  { lado:"Cobrança", valorOferta:"cobrancaOferta", moedaOferta:"moedaCobrancaOferta", valorProcesso:"Cobrança no processo", moedaProcesso:"Moeda da cobrança", diferenca:"Diferença de cobrança" },
];

export function pedidoConferenciaFaturamento(mensagens) {
  const perguntas = mensagens.filter(m => m.role === "user" && typeof m.content === "string")
    .slice(-2).map(m => m.content.split("\n\nTexto lido da imagem:")[0].trim());
  const atual = perguntas.at(-1) || "";
  const intencao = /\b(?:antes de faturar|antes do faturamento|posso faturar|podemos faturar|pront[oa] (?:para|pra) faturar|pr[ée][- ]?faturamento)\b/i;
  const pediu = texto => intencao.test(texto) || (/\b(?:compar|confer|revis|diverg)\w*/i.test(texto) && /\btaxas?\b/i.test(texto) && /\b(?:oferta|cota[çc][aã]o|cotad[ao]s?)\b/i.test(texto) && /\b(?:processo|embarque|lan[çc]ad[oa]s?)\b/i.test(texto));
  const numeros = texto => [...new Set((texto.match(/\b[a-z]{1,4}\d{2,6}-\d{2}(?: teste)?\b/gi) || []).map(n=>n.toUpperCase()))];
  const anteriores = perguntas.at(-2) || "";
  const citados = numeros(atual);
  const soNumero = citados.length === 1 && atual.replace(/[.!?]$/,"").toUpperCase() === citados[0];
  if (!pediu(atual) && !(soNumero && pediu(anteriores))) return null;
  if (!citados.length && /\b(?:ess[ea]|est[ea]|dess[ea]|dest[ea]|ness[ea]|nest[ea]) (?:processo|embarque)\b/i.test(atual)) citados.push(...numeros(anteriores));
  return {numero:citados.length === 1 ? citados[0] : ""};
}

export function textoConferencia(resultado,numero) {
  const tabela = resultado.tabelas.find(t => t.titulo === "O que revisar antes de faturar");
  if (!tabela?.linhas.length) return resultado.resposta;
  const colunas = Object.keys(tabela.linhas[0]);
  const celula = valor => String(valor).replace(/\|/g,"\\|").replace(/\s+/g," ").trim();
  const linhas = tabela.linhas.slice(0,30).map(l => `| ${colunas.map(c=>celula(l[c])).join(" | ")} |`);
  const partes = [resultado.resposta,"",`| ${colunas.join(" | ")} |`,`| ${colunas.map(()=>"---").join(" | ")} |`,...linhas];
  if (tabela.linhas.length > linhas.length) partes.push("",`Exibindo ${linhas.length} de ${tabela.linhas.length} pontos. [Ver conferência completa](/inteligencia?ferramenta=custos&processo=${encodeURIComponent(numero)})`);
  return partes.join("\n");
}

function valorComMoeda(valor, moeda) {
  if (valor == null) return "—";
  const numero = Number(valor).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:6});
  return moeda ? `${moeda} ${numero}` : `${numero} (sem moeda)`;
}

export function conferirTaxas(linhas, processo) {
  const revisoes = [];
  const detalhes = [];
  for (const linha of linhas) {
    const {lancamento,cotacao,vinculos,custoOferta,cobrancaOferta,moedaCustoOferta,moedaCobrancaOferta,...detalhe} = linha;
    detalhes.push(detalhe);
    function registrar(lado,motivo,oferta="—",lancado="—",diferenca="—") {
      revisoes.push({Taxa:linha.Taxa,Tipo:lado,Revisar:motivo,Cotado:oferta,Lançado:lancado,Diferença:diferenca});
    }
    let temValor = false;
    for (const tipo of tipos) {
      const cotado = linha[tipo.valorOferta], lancado = linha[tipo.valorProcesso];
      const moedaO = linha[tipo.moedaOferta], moedaP = linha[tipo.moedaProcesso];
      if (cotado == null && lancado == null) continue;
      temValor = true;
      const delta = linha[tipo.diferenca];
      let motivo;
      if (!lancamento) motivo = "Cotada sem lançamento vinculado";
      else if (!cotacao) motivo = "Lançada sem cotação vinculada disponível";
      else if (vinculos > 1) motivo = "Conferir rateio entre lançamentos da mesma taxa cotada";
      else if (cotado == null) motivo = "Valor ausente na oferta";
      else if (lancado == null) motivo = "Valor ausente no processo";
      else if (!moedaO || !moedaP) motivo = "Moeda não informada";
      else if (moedaO !== moedaP || delta == null) motivo = "Moedas diferentes";
      else if (Number(delta) !== 0) motivo = "Valor divergente";
      if (motivo) registrar(tipo.lado,motivo,valorComMoeda(cotado,moedaO),valorComMoeda(lancado,moedaP),
        motivo === "Valor divergente" ? valorComMoeda(delta,moedaP) : "—");
      if (vinculos > 1) detalhe[tipo.diferenca] = null;
      if (!lancamento) {
        detalhe[tipo.moedaProcesso] = moedaO;
        detalhe[tipo.lado === "Custo" ? "Custo cotado" : "Cobrança cotada"] = cotado;
      }
    }
    if (!temValor) {
      const origem = !lancamento ? "Cotada sem lançamento vinculado" : !cotacao ? "Lançada sem cotação vinculada disponível" : "Sem valores para comparar";
      registrar("Taxa",origem);
    }
    if (linha["Ocorrências iguais"] > 1) registrar("Taxa","Possível lançamento duplicado");
  }
  let resposta;
  if (!processo.IdOferta_Frete) resposta = "O processo não tem oferta vinculada para conferir os valores.";
  else if (!linhas.length) resposta = "Não encontrei taxas no processo nem taxas visíveis na oferta vinculada para conferir.";
  else if (revisoes.length) resposta = `Encontrei ${revisoes.length} ${revisoes.length === 1 ? "ponto" : "pontos"} para revisar antes de faturar.`;
  else resposta = "Os valores e as moedas das taxas conferidas coincidem com a oferta vinculada.";
  return {resposta:`${processo.Numero_Processo} · ${resposta}`,revisoes,detalhes};
}
