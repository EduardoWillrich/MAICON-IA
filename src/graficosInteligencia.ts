type Linha = Record<string, string | number | boolean | null>;
type Tabela = { titulo: string; linhas: Linha[]; limite?: number };
type Periodo = { de: string; ate: string };
type Resultado = { linhas?: Linha[]; tabelas?: Tabela[]; limite?: number; periodo?: Periodo };
type Item = { rotulo: string; valores: (number | null)[]; detalhe?: string };
type Visao = {
  nome: string;
  series: readonly string[];
  grupos: { nome: string; itens: Item[] }[];
  unidade?: string;
  teto?: number;
  contagem?: readonly [string, string];
  linhas?: boolean;
};
export type ResultadoGrafico = { titulo: string; visoes: Visao[]; filtro?: string; nota?: string };

const numero = (valor: Linha[string]) => typeof valor === "number" && Number.isFinite(valor) ? valor : null;
const texto = (valor: Linha[string], padrao: string) =>
  typeof valor === "string" && valor.trim() ? valor.trim() : typeof valor === "number" ? String(valor) : padrao;
const compararTexto = new Intl.Collator("pt-BR").compare;
const formatarNumero = new Intl.NumberFormat("pt-BR").format;

function comparar(
  linhas: Linha[],
  nome: string,
  rotulo: string | ((linha: Linha) => string),
  series: readonly string[],
  opcoes: Omit<Visao, "nome" | "series" | "grupos"> & {
    agrupar?: (linha: Linha) => string;
    detalhe?: (linha: Linha) => string;
  } = {},
): Visao {
  const { agrupar, detalhe, ...visual } = opcoes;
  const grupos = new Map<string, Item[]>();
  for (const linha of linhas) {
    const valores = series.map(campo => numero(linha[campo]));
    const grupo = agrupar?.(linha) ?? "";
    if ((agrupar && !grupo) || valores.every(valor => valor === null)) continue;
    const itens = grupos.get(grupo) ?? [];
    itens.push({
      rotulo: typeof rotulo === "string" ? texto(linha[rotulo], "Sem identificação") : rotulo(linha),
      valores,
      detalhe: detalhe?.(linha),
    });
    grupos.set(grupo, itens);
  }
  return { nome, series, grupos: [...grupos].sort(([a], [b]) => compararTexto(a, b))
    .map(([nome, itens]) => ({ nome, itens })), ...visual };
}

function contar(linhas: Linha[], campo: string, nome: string, serie: string, ausente = "Não informado") {
  const totais = new Map<string, number>();
  for (const linha of linhas) {
    const categoria = texto(linha[campo], ausente);
    totais.set(categoria, (totais.get(categoria) ?? 0) + 1);
  }
  const contagens = [...totais].sort(([a, n], [b, m]) => m - n || compararTexto(a, b))
    .map(([categoria, valor]) => ({ categoria, [serie]: valor }));
  return comparar(contagens, nome, "categoria", [serie]);
}

function agenda(linhas: Linha[], periodo?: Periodo) {
  const series = ["Previsões", "Realizações"];
  const totais = new Map<string, Record<string, number>>();
  for (const linha of linhas) {
    for (const [campo, serie] of [["Previsão", series[0]], ["Realizada", series[1]]]) {
      const dia = typeof linha[campo] === "string" ? linha[campo].slice(0, 10) : "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) continue;
      if (periodo && (dia < periodo.de || dia > periodo.ate)) continue;
      const contagem = totais.get(dia) ?? { Previsões: 0, Realizações: 0 };
      contagem[serie]++;
      totais.set(dia, contagem);
    }
  }
  const datas = [...totais].sort(([a], [b]) => a.localeCompare(b));
  return comparar(datas.map(([dia, contagem]) => ({ Dia: dia.split("-").reverse().join("/"), ...contagem })),
    "Agenda por dia com registros", "Dia", series, { unidade: "etapas" });
}

function medidasDeCarga(linhas: Linha[], series: string[]) {
  return [
    comparar(linhas.filter(l => l.Campo === "Volumes"), "Volumes", "Campo", series, { unidade: "volumes" }),
    comparar(linhas.filter(l => l.Campo === "Cubagem (m³)"), "Cubagem", "Campo", series, { unidade: "m³" }),
    comparar(linhas.filter(l => l.Campo === "Peso bruto (kg)" || l.Campo === "Peso líquido (kg)"),
      "Pesos", "Campo", series, { unidade: "kg" }),
  ];
}

function resultado(acao: string, r: Resultado): ResultadoGrafico | undefined {
  const linhas = r.linhas ?? r.tabelas?.flatMap(t => t.linhas) ?? [];
  switch (acao) {
    case "custos":
      return { titulo: "Gráficos da conferência de custos", filtro: "Moeda", visoes: [
        comparar(linhas, "Custos", "Taxa", ["Custo cotado", "Custo no processo"],
          { agrupar: l => texto(l["Moeda de custo"], ""), contagem: ["taxa", "taxas"], linhas: true }),
        comparar(linhas, "Cobranças", "Taxa", ["Cobrança cotada", "Cobrança no processo"],
          { agrupar: l => texto(l["Moeda da cobrança"], ""), contagem: ["taxa", "taxas"], linhas: true }),
        comparar(linhas, "Faturas", "Fatura", ["Total da fatura"],
          { agrupar: l => texto(l.Moeda, ""), contagem: ["fatura", "faturas"], linhas: true }),
      ] };
    case "simulador":
      return { titulo: "Folga antes e depois do atraso", visoes: [
        comparar(linhas, "Folga por prazo", "Marco", ["Folga atual (dias)", "Folga simulada (dias)"], { unidade: "dias" }),
      ] };
    case "documentos":
      return { titulo: "Situação do checklist documental", visoes: [
        contar(linhas, "Estado", "Documentos por situação", "Documentos"),
      ] };
    case "gargalos":
      return { titulo: "Prazos e duração das atividades", visoes: [
        comparar(linhas, "Prazos", "Atividade", ["Abertas hoje", "Com prazo vencido"], { unidade: "atividades" }),
        comparar(linhas, "Duração média", "Atividade", ["Dias médios de execução"], {
          unidade: "dias",
          detalhe: l => `${formatarNumero(numero(l["Com duração registrada"]) ?? 0)} com duração registrada`,
        }),
      ] };
    case "transportadoras": {
      const agrupar = (l: Linha) => `${texto(l.Origem, "Origem não informada")} → ${texto(l.Destino, "Destino não informado")} · ${texto(l.Modalidade, "Sem modalidade")}`;
      const detalhe = (l: Linha) => {
        const n = numero(l["Trechos com previsão e chegada"]);
        return n === null ? "" : `${formatarNumero(n)} ${n === 1 ? "trecho" : "trechos"} na amostra`;
      };
      return { titulo: "Desempenho por rota", filtro: "Rota e modalidade", visoes: [
        comparar(linhas, "Pontualidade", "Transportadora", ["Pontualidade %"], { unidade: "%", teto: 100, agrupar, detalhe }),
        comparar(linhas, "Tempo em trânsito", "Transportadora", ["Dias médios em trânsito"], { unidade: "dias", agrupar, detalhe }),
      ] };
    }
    case "atrasos-clientes": {
      const taxas = linhas.map(l => {
        const avaliados = numero(l["Processos avaliados"]);
        const atrasados = numero(l["Processos com atraso"]);
        return { ...l, "Percentual com atraso": avaliados && atrasados !== null ? 100 * atrasados / avaliados : null };
      });
      return { titulo: "Volume e taxa de atraso", visoes: [
        comparar(linhas, "Processos", "Cliente", ["Processos avaliados", "Processos com atraso"]),
        comparar(taxas, "Percentual", "Cliente", ["Percentual com atraso"], {
          unidade: "%", teto: 100,
          detalhe: l => `${formatarNumero(numero(l["Processos avaliados"]) ?? 0)} na amostra`,
        }),
      ] };
    }
    case "plantao":
      return { titulo: "Distribuição dos processos listados", visoes: [
        contar(linhas, "Situação", "Por situação", "Processos"),
        contar(linhas, "Responsável", "Por responsável", "Processos", "Sem responsável informado"),
      ] };
    case "devolucoes":
      return { titulo: "Contêineres por situação de devolução", visoes: [
        contar(linhas, "Situação", "Devoluções", "Contêineres"),
      ] };
    case "janelas":
      return { titulo: "Coletas e entregas em gráficos", visoes: [
        contar(linhas, "Situação", "Por situação", "Etapas"),
        agenda(linhas, r.periodo),
        comparar(linhas, "Diferença de prazo", l => `${texto(l.Processo, "Processo")} · ${texto(l.Etapa, "Etapa")}`,
          ["Diferença (dias)"], { unidade: "dias corridos" }),
      ] };
    case "peso_aereo":
      return { titulo: "Pesos da oferta e do embarque", visoes: [
        comparar(linhas, "Pesos", "Campo", ["Oferta", "Processo"], { unidade: "kg" }),
      ] };
    case "oferta_embarque":
      return { titulo: "Divergências e medidas incompletas da oferta", visoes: [
        ...medidasDeCarga(linhas, ["Oferta", "Processo"]),
        comparar(linhas.filter(l => !["Volumes", "Cubagem (m³)", "Peso bruto (kg)", "Peso líquido (kg)", "Origem", "Destino"]
          .includes(String(l.Campo))), "Equipamentos", "Campo", ["Oferta", "Processo"], { unidade: "equipamentos" }),
      ] };
    case "vgm_lacre":
      return { titulo: "Conferência dos contêineres listados", visoes: [
        contar(linhas, "Situação do VGM", "VGM", "Contêineres"),
        contar(linhas, "Situação do lacre", "Lacres", "Contêineres"),
      ] };
    case "itens_carga": {
      const resumo = r.tabelas?.find(t => t.titulo === "Totais dos itens e do processo")?.linhas ?? [];
      const itens = r.tabelas?.find(t => t.titulo === "Itens de embalagem")?.linhas ?? [];
      const rotulo = (l: Linha) => `Item ${texto(l.Item, "sem número")}`;
      return { titulo: "Volumes, cubagem e pesos da carga", visoes: [
        ...medidasDeCarga(resumo, ["Itens", "Processo"]),
        comparar(itens, "Volumes por item", rotulo, ["Volumes"], { unidade: "volumes" }),
        comparar(itens, "Cubagem por item", rotulo, ["Cubagem (m³)"], { unidade: "m³" }),
        comparar(itens, "Pesos por item", rotulo, ["Peso líquido (kg)", "Peso bruto (kg)"], { unidade: "kg" }),
      ] };
    }
  }
}

export function graficosDoResultado(acao: string, r: Resultado): ResultadoGrafico | undefined {
  const primeiraLinha = r.linhas?.[0];
  const tipo = acao === "relatorio" && primeiraLinha
    ? "Pontualidade %" in primeiraLinha ? "transportadoras"
      : "Processos com atraso" in primeiraLinha ? "atrasos-clientes" : "gargalos"
    : acao;
  const grafico = resultado(tipo, r);
  if (!grafico || acao === "custos") return grafico;
  const visoes = grafico.visoes.filter(visao => visao.grupos.length > 0);
  if (!visoes.length) return;
  const atingiuLimite = (r.limite != null && (r.linhas?.length ?? 0) >= r.limite)
    || r.tabelas?.some(t => t.limite != null && t.linhas.length >= t.limite);
  return { ...grafico, visoes, nota: atingiuLimite ? "Gráficos baseados nos registros exibidos nas tabelas desta consulta." : undefined };
}
