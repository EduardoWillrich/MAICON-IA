const normalizar = texto => String(texto ?? "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const categorias = new Map([
  ["capa do processo", "Capa do processo"],
  ["follow-up", "Follow-up"],
  ["booking", "Booking"],
  ["shipping instruction", "Shipping instruction"],
  ["pre-alert", "Pré-alerta"],
  ["load confirmation", "Load confirmation"],
  ["aviso de chegada", "Aviso de chegada"],
]);

const modalidades = {
  "1:1": ["EA", "Exportação aérea"], "1:2": ["EM", "Exportação marítima"],
  "1:3": ["ET", "Exportação terrestre"], "2:1": ["IA", "Importação aérea"],
  "2:2": ["IM", "Importação marítima"], "2:3": ["IT", "Importação terrestre"],
  "3:1": ["AN", "Aéreo nacional"], "3:2": ["MN", "Marítimo nacional"], "3:3": ["TN", "Terrestre nacional"],
};

// Relatórios de "Outros" confirmados na impressão de IM em produção.
// Os dois relatórios de frete (441 e 466) não têm prefixo de modalidade no cadastro.
const outrosImportacaoMaritima = new Set([414, 441, 466, 467, 468, 469, 470, 471]);

export function modalidadeImpressao(tipo) {
  return modalidades[`${tipo?.Tipo_Operacao}:${tipo?.Modalidade_Processo}`];
}

function catalogar(linhas) {
  const registros = new Map();
  for (const linha of linhas) {
    const prefixo = linha.Nome.trim().match(/^([A-Z]{2})\s*-/)?.[1];
    const entrada = registros.get(linha.IdRelatorio) ?? {
      id: linha.IdRelatorio === 213 ? "aviso-chegada-im" : "headcargo-" + linha.IdRelatorio,
      idHeadCargo: linha.IdRelatorio,
      codigo: linha.Codigo.trim(),
      nome: linha.IdRelatorio === 213 ? "Aviso de chegada" : linha.Nome.trim(),
      nomeHeadCargo: linha.Nome.trim(),
      modalidade: outrosImportacaoMaritima.has(linha.IdRelatorio) ? "IM" : ({ NT: "TN", NM: "MN" }[prefixo] ?? prefixo ?? ""),
      chamadas: [],
      temLayout: Boolean(linha.TemLayout),
      temProcesso: Boolean(linha.TemProcesso),
    };
    if (linha.CallId) entrada.chamadas.push(linha.CallId.trim());
    registros.set(linha.IdRelatorio, entrada);
  }
  return [...registros.values()].map(entrada => {
    const chamada = entrada.chamadas.map(normalizar).find(id => categorias.has(id));
    const outros = entrada.chamadas.some(id => normalizar(id) === "outros") &&
      (outrosImportacaoMaritima.has(entrada.idHeadCargo) ||
        /prontidao|envio de draft|solicitacao de draft|draft para|draft apra|confirm.*conexao|transbordo/.test(normalizar(entrada.nome)));
    const categoria = categorias.get(chamada) ?? "Outros";
    const descricao = Object.values(modalidades).find(([codigo]) => codigo === entrada.modalidade)?.[1] ?? "";
    const maritimo = ["IM", "EM", "MN"].includes(entrada.modalidade);
    return {
      ...entrada, categoria, descricao,
      variantes: maritimo
        ? (entrada.id === "aviso-chegada-im" ? ["FCL", "Geral"] : ["FCL", "LCL", "Geral"]) : ["Geral"],
      disponivel: entrada.temLayout && entrada.temProcesso && Boolean(chamada || outros) && Boolean(descricao),
    };
  });
}

export async function consultarCatalogoImpressao(pool) {
  const { recordset } = await pool.request().query(`
    SELECT R.IdRelatorio, R.Codigo, R.Nome,
      R.Fonte_Dados.exist('/Report/Options/Templates/Item[text()]') AS TemLayout,
      R.Fonte_Dados.exist('/Report/DataSet[@IdDataSet=1]') AS TemProcesso,
      X.N.value('(text())[1]', 'nvarchar(120)') AS CallId
    FROM cad_Relatorio R
    OUTER APPLY R.Fonte_Dados.nodes('/Report/Options/Filters/CallId/Item') X(N)
    ORDER BY R.Nome, R.IdRelatorio`);
  return catalogar(recordset);
}
