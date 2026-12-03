import sql from "mssql";
import { FalhaPonte } from "../ponte/sessoes.js";
import { processoAutorizado } from "./processo.js";
import { consultarCatalogoImpressao, modalidadeImpressao } from "./catalogoImpressao.js";
import { obterModeloNativo, renderizarModeloNativo } from "./modeloNativoImpressao.js";
const dataBr = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });
const pesoBr = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const pagamentoHouse = { 1: "Não informado", 2: "Collect", 3: "Prepaid", 4: "Prepaid Abroad" };
const texto = valor => String(valor ?? "").trim() || "—";
const data = valor => valor == null ? "—" : dataBr.format(new Date(valor));
const origemProcesso = `
FROM mov_Logistica_House H
JOIN mov_Logistica_Master M ON M.IdLogistica_Master = H.IdLogistica_Master
LEFT JOIN vis_Cliente Cli ON Cli.IdPessoa = H.IdCliente
LEFT JOIN vis_Cliente Exp ON Exp.IdPessoa = H.IdExportador
LEFT JOIN vis_Cliente Imp ON Imp.IdPessoa = H.IdImportador
LEFT JOIN vis_Cliente Notif ON Notif.IdPessoa = H.IdNotify
LEFT JOIN cad_Origem_Destino Rec ON Rec.IdOrigem_Destino = M.IdLocal_Recebimento
LEFT JOIN cad_Origem_Destino Ori ON Ori.IdOrigem_Destino = M.IdOrigem
LEFT JOIN cad_Origem_Destino Des ON Des.IdOrigem_Destino = M.IdDestino
LEFT JOIN cad_Origem_Destino Fin ON Fin.IdOrigem_Destino = M.IdDestino_Final
LEFT JOIN vis_Companhia_Transporte Arm ON Arm.IdPessoa = M.IdCompanhia_Transporte
LEFT JOIN cad_Mercadoria Prod ON Prod.IdMercadoria = H.IdMercadoria
LEFT JOIN cad_Incoterm Inc ON Inc.IdIncoterm = H.IdIncoterm
LEFT JOIN mov_Logistica_Maritima_Master Mm ON Mm.IdLogistica_Master = M.IdLogistica_Master
LEFT JOIN mov_Logistica_Maritima_House Mh ON Mh.IdLogistica_House = H.IdLogistica_House
LEFT JOIN cad_Navio Nav ON Nav.IdNavio = Mm.IdNavio
LEFT JOIN mov_Logistica_Aerea_Master Am ON Am.IdLogistica_Master = M.IdLogistica_Master
WHERE H.IdLogistica_House = @house`;

const camposSql = new Map(Object.entries({
  Referencia_House: "H.Numero_Processo", Cliente: "Cli.Nome", Referencia_Cliente: "H.Referencia_Cliente",
  Conhecimento_Master: "M.Numero_Conhecimento", Conhecimento_House: "H.Conhecimentos",
  MAWB: "CASE WHEN M.Modalidade_Processo = 1 THEN M.Numero_Conhecimento END",
  HAWB: "CASE WHEN M.Modalidade_Processo = 1 THEN H.Conhecimentos END",
  Exportador_Correspondencia: "Exp.Correspondencia", Importador_Correspondencia: "Imp.Correspondencia",
  Exportador: "Exp.Nome", Importador: "Imp.Nome", Local_Recebimento: "Rec.Nome",
  Origem: "Ori.Nome", Destino: "Des.Nome", Destino_Final: "Fin.Nome",
  Data_Previsao_Embarque: "M.Data_Previsao_Embarque", Data_Embarque: "M.Data_Embarque",
  Data_Embarque_Previsao: "COALESCE(M.Data_Embarque, M.Data_Previsao_Embarque)",
  Data_Previsao_Desembarque: "M.Data_Previsao_Desembarque", Data_Desembarque: "M.Data_Desembarque",
  Data_Desembarque_Previsao: "COALESCE(M.Data_Desembarque, M.Data_Previsao_Desembarque)",
  Armador: "Arm.Nome", Produto: "Prod.Nome", Incoterm: "Inc.Nome",
  Modalidade_Pagamento_House: "CASE H.Modalidade_Pagamento WHEN 1 THEN 'Não informado' WHEN 2 THEN 'Collect' WHEN 3 THEN 'Prepaid' WHEN 4 THEN 'Prepaid Abroad' END",
  Numero_Booking: "M.Numero_Reserva", Navio: "Nav.Nome", Numero_Viagem: "Mm.Viagem_Navio", Numero_Voo: "Am.Numero_Voo",
  Transit_Time: "M.Transit_Time", Data_Abertura_Processo: "H.Data_Abertura_Processo",
  Data_Previsao_Prontidao_Carga: "H.Data_Previsao_Prontidao_Carga", Quantidade_Volumes: "H.Quantidade_Volumes",
  Metros_Cubicos: "H.Metros_Cubicos", Peso_Bruto: "H.Peso_Bruto", Peso_Liquido: "H.Peso_Liquido",
  Notify_Correspondencia: "Notif.Correspondencia", Ncm_Descricao: "H.Ncm_Descricao",
  Numero_Processo: "H.Numero_Processo", Numero_CE: "Mh.Numero_CE", Containers: "Mh.Containers",
  Containers_Barra: "REPLACE(CONVERT(nvarchar(max), Mh.Containers), ',', '/')",
  Viagem_Voo: "COALESCE(NULLIF(Mm.Viagem_Navio, ''), Am.Numero_Voo)",
  Mercadoria: "Prod.Nome", Companhia_Transporte: "Arm.Nome",
  Data_Atual: "CONVERT(varchar(10), GETDATE(), 103) + ' ' + CONVERT(varchar(8), GETDATE(), 108)",
}));
const nomesSql = new Map([...camposSql.keys()].map(nome => [nome.toLowerCase(), nome]));
const aliasesAereos = new Map([["numero_mawb", "MAWB"], ["numero_hawb", "HAWB"]]);
const marcaCampo = /\{\{\s*([a-z][a-z0-9_]*\.[a-z][a-z0-9_]*)\s*\}\}/gi;

export function camposNovosInvalidos(html, htmlAnterior, disponiveis) {
  const mapeados = disponiveis.filter(campo => campo.mapeado !== false).map(campo => campo.nome.toLowerCase());
  const anteriores = [...htmlAnterior.matchAll(marcaCampo)].map(marca => marca[1].toLowerCase());
  const conhecidos = new Set([...mapeados, ...anteriores]);
  return [...new Set([...html.matchAll(marcaCampo)].map(marca => marca[1].toLowerCase()).filter(nome => !conhecidos.has(nome)))];
}

export function selectDeImpressao(campos, disponiveis) {
  const permitidos = new Set(disponiveis.filter(campo => campo.mapeado !== false).map(campo => campo.nome));
  const nomes = Array.isArray(campos) ? [...new Set(campos)] : [];
  if (!nomes.length || nomes.length > camposSql.size || nomes.some(nome => !permitidos.has(nome))) {
    throw new FalhaPonte("Selecione campos válidos da fonte do modelo para testar o SELECT.", 422);
  }
  const aliases = [...new Set(nomes.map(nome => nomesSql.get(nome.split(".").at(-1).toLowerCase())))];
  const colunas = aliases.map(alias => {
    const expressao = camposSql.get(alias);
    if (!expressao) throw new FalhaPonte("Campo sem expressão SQL mapeada.", 422);
    return `${expressao} AS [${alias}]`;
  });
  return `SELECT TOP (2)\n  ${colunas.join(",\n  ")}${origemProcesso}`;
}

function marco(realizado, previsto) {
  if (realizado != null) return "Realizado em " + data(realizado);
  return previsto == null ? "—" : "Previsto para " + data(previsto);
}

function campos(titulo, itens) {
  return { titulo, colunas: ["Campo", "Valor"], linhas: itens.map(([rotulo, valor]) => [rotulo, texto(valor)]) };
}

export async function consultarModelosImpressao(pool, pedido, contexto, temLayoutConline) {
  const house = await processoAutorizado(pool, pedido.numero, contexto);
  const req = () => pool.request().input("house", sql.Int, house.IdLogistica_House);
  const { recordset: [tipo] } = await req().query(`
    SELECT H.Tipo_Carga, M.Tipo_Operacao, M.Modalidade_Processo
    FROM mov_Logistica_House H
    JOIN mov_Logistica_Master M ON M.IdLogistica_Master = H.IdLogistica_Master
    WHERE H.IdLogistica_House = @house`);
  const modalidade = modalidadeImpressao(tipo);
  const maritimo = tipo?.Modalidade_Processo === 2;
  const fcl = maritimo && tipo.Tipo_Carga === 3;
  const catalogo = modalidade ? await consultarCatalogoImpressao(pool) : [];
  const modelos = catalogo.filter(modelo => modelo.disponivel && modelo.modalidade === modalidade[0] &&
    (modelo.id !== "aviso-chegada-im" || [1, 2, 3, 4, 5, 6].includes(tipo.Tipo_Carga)))
    .map(modelo => ({
      ...modelo, descricao: modalidade[1],
      variante: fcl ? "FCL" : maritimo && tipo.Tipo_Carga === 4 && modelo.id !== "aviso-chegada-im" ? "LCL" : "Geral",
    }));
  if (pedido.acao === "modelos-impressao") {
    return { modelos };
  }
  const modelo = modelos.find(item => item.id === pedido.modelo);
  if (!modelo) {
    throw new FalhaPonte("Este modelo de impressão não está disponível para o processo.", 422);
  }
  if (["dados-layout", "testar-select-layout"].includes(pedido.acao) && pedido.variante !== modelo.variante) {
    throw new FalhaPonte(`O processo usa a variante ${modelo.variante}. Abra essa variante no editor para consultar seus dados.`, 409);
  }
  Object.assign(modelo, await obterModeloNativo(pool, modelo, pedido.template, temLayoutConline));
  if (pedido.acao === "selecionar-impressao") return { modelo };

  const { categoria } = modelo;
  const follow = categoria === "Follow-up";
  const draft = categoria === "Outros" && /draft/i.test(modelo.nome);
  const [cabecalho, conteineres, transbordos, equipamentos, acompanhamentos] = await Promise.all([
    req().input("operacao", sql.Int, tipo.Tipo_Operacao).input("modalidade", sql.Int, tipo.Modalidade_Processo).query(`
      SELECT H.Numero_Processo, H.Referencia_Cliente, H.Conhecimentos AS Conhecimento_House,
        H.Modalidade_Pagamento, M.Numero_Conhecimento AS Conhecimento_Master,
        M.Data_Embarque, M.Data_Previsao_Embarque, M.Data_Desembarque, M.Data_Previsao_Desembarque,
        Cli.Nome AS Cliente, Exp.Correspondencia AS Exportador, Imp.Correspondencia AS Importador,
        Rec.Nome AS Local_Recebimento, Ori.Nome AS Origem, Des.Nome AS Destino, Fin.Nome AS Destino_Final,
        Arm.Nome AS Armador, Prod.Nome AS Produto, Inc.Nome AS Incoterm, CAST(GETDATE() AS date) AS Emitido,
        H.Data_Abertura_Processo, H.Peso_Bruto, H.Peso_Liquido, H.Quantidade_Volumes, H.Metros_Cubicos,
        H.Ncm_Descricao, H.Data_Previsao_Prontidao_Carga, M.Numero_Reserva, M.Transit_Time,
        Nav.Nome AS Navio, Mm.Viagem_Navio, Am.Numero_Voo, Notif.Correspondencia AS Notify,
        Exp.Nome AS Nome_Exportador, Imp.Nome AS Nome_Importador,
        Mh.Numero_CE, Mh.Containers, ${camposSql.get("Containers_Barra")} AS Containers_Barra,
        ${camposSql.get("Viagem_Voo")} AS Viagem_Voo, ${camposSql.get("Data_Atual")} AS Data_Atual
      ${origemProcesso} AND M.Tipo_Operacao = @operacao AND M.Modalidade_Processo = @modalidade`),
    maritimo && !draft ? req().query(`
      SELECT C.Number, C.Gross_Weight, E.Descricao AS Equipamento
      FROM mov_Logistica_Maritima_Container C
      LEFT JOIN cad_Equipamento_Maritimo E ON E.IdEquipamento_Maritimo = C.IdEquipamento_Maritimo
      WHERE C.IdLogistica_House = @house
      ORDER BY C.Number, E.Descricao, C.Gross_Weight`) : null,
    !draft ? req().query(`
      SELECT O.Nome AS Origem, D.Nome AS Destino
      FROM mov_Logistica_Viagem V
      LEFT JOIN cad_Origem_Destino O ON O.IdOrigem_Destino = V.IdOrigem
      LEFT JOIN cad_Origem_Destino D ON D.IdOrigem_Destino = V.IdDestino
      WHERE V.IdLogistica_House = @house AND V.Tipo_Viagem = 5
      ORDER BY V.Sequencia, V.IdLogistica_Viagem`) : null,
    fcl && !draft ? req().query(`
      SELECT M.Quantidade, M.Free_Time_House_Destino, E.Descricao AS Equipamento
      FROM mov_Logistica_Maritima_Equipamento M
      LEFT JOIN cad_Equipamento_Maritimo E ON E.IdEquipamento_Maritimo = M.IdEquipamento_Maritimo
      WHERE M.IdLogistica_House = @house
      ORDER BY E.Descricao, M.Quantidade, M.Free_Time_House_Destino`) : null,
    follow ? req().query(`
      SELECT A.Data, A.Descricao
      FROM mov_Logistica_House H
      JOIN mov_Acompanhamento A ON A.IdProjeto_Atividade = H.IdProjeto_Atividade
      WHERE H.IdLogistica_House = @house AND A.Tipo = 1
      ORDER BY A.Data DESC, A.IdAcompanhamento DESC`) : null,
  ]);
  const [c] = cabecalho.recordset;
  if (cabecalho.recordset.length !== 1) {
    throw new FalhaPonte("Não foi possível confirmar os dados do aviso. Atualize o processo e tente novamente.", 409);
  }
  const resultado = montarRelatorioImpressao(modelo, c, {
    transbordos: transbordos?.recordset, conteineres: conteineres?.recordset,
    equipamentos: equipamentos?.recordset, acompanhamentos: acompanhamentos?.recordset,
  });
  if (pedido.acao === "testar-select-layout") {
    const consulta = selectDeImpressao(pedido.campos, resultado.camposHeadCargo);
    return testarSelectDeImpressao(pool, house.IdLogistica_House, consulta);
  }
  return resultado;
}

export async function testarSelectDeImpressao(pool, idHouse, select) {
  const { recordset } = await pool.request().input("house", sql.Int, idHouse).query(select);
  if (recordset.length !== 1) throw new FalhaPonte("O SELECT não retornou um único registro do processo.", 409);
  return { select, linha: recordset[0] };
}

function montarRelatorioImpressao(modelo, c, { transbordos = [], conteineres = [], equipamentos = [], acompanhamentos = [] } = {}) {
  const { categoria, variante } = modelo;
  const aviso = categoria === "Aviso de chegada";
  const follow = categoria === "Follow-up";
  const shipping = categoria === "Shipping instruction";
  const draft = categoria === "Outros" && /draft/i.test(modelo.nome);
  const camposHeadCargo = [
    ["Referencia_House", "Processo", c.Numero_Processo],
    ["Cliente", "Cliente", c.Cliente],
    ["Referencia_Cliente", "Referência do cliente", c.Referencia_Cliente],
  ];
  camposHeadCargo.push(
    ["Conhecimento_Master", "Conhecimento Master", c.Conhecimento_Master],
    ["Conhecimento_House", "Conhecimento House", c.Conhecimento_House],
    ["MAWB", "MAWB · número do conhecimento master aéreo", ["EA", "IA", "AN"].includes(modelo.modalidade) ? c.Conhecimento_Master : null],
    ["HAWB", "HAWB · número do conhecimento house aéreo", ["EA", "IA", "AN"].includes(modelo.modalidade) ? c.Conhecimento_House : null],
    ["Exportador_Correspondencia", "Correspondência do exportador", c.Exportador],
    ["Importador_Correspondencia", "Correspondência do importador", c.Importador],
    ["Exportador", "Exportador", c.Nome_Exportador],
    ["Importador", "Importador", c.Nome_Importador],
    ["Local_Recebimento", "Local de recebimento", c.Local_Recebimento],
    ["Origem", "Origem", c.Origem], ["Destino", "Destino", c.Destino],
    ["Destino_Final", "Destino final", c.Destino_Final],
    ["Data_Previsao_Embarque", "Previsão de embarque", data(c.Data_Previsao_Embarque)],
    ["Data_Embarque", "Embarque realizado", data(c.Data_Embarque)],
    ["Data_Embarque_Previsao", "Embarque (realizado ou previsto)", data(c.Data_Embarque ?? c.Data_Previsao_Embarque)],
    ["Data_Previsao_Desembarque", "Previsão de desembarque", data(c.Data_Previsao_Desembarque)],
    ["Data_Desembarque", "Desembarque realizado", data(c.Data_Desembarque)],
    ["Data_Desembarque_Previsao", "Desembarque (realizado ou previsto)", data(c.Data_Desembarque ?? c.Data_Previsao_Desembarque)],
    ["Armador", "Armador", c.Armador], ["Produto", "Produto", c.Produto],
    ["Incoterm", "Incoterm", c.Incoterm], ["Modalidade_Pagamento_House", "Condição de pagamento", pagamentoHouse[c.Modalidade_Pagamento]],
    ["Numero_Booking", "Booking", c.Numero_Reserva],
    ["Navio", "Navio", c.Navio], ["Numero_Viagem", "Viagem", c.Viagem_Navio],
    ["Numero_Voo", "Voo", c.Numero_Voo], ["Transit_Time", "Transit time", c.Transit_Time],
    ["Data_Abertura_Processo", "Abertura", data(c.Data_Abertura_Processo)],
    ["Data_Previsao_Prontidao_Carga", "Previsão de prontidão", data(c.Data_Previsao_Prontidao_Carga)],
    ["Quantidade_Volumes", "Volumes", c.Quantidade_Volumes], ["Metros_Cubicos", "Cubagem (m³)", c.Metros_Cubicos],
    ["Peso_Bruto", "Peso bruto (kg)", c.Peso_Bruto == null ? null : pesoBr.format(c.Peso_Bruto)],
    ["Peso_Liquido", "Peso líquido (kg)", c.Peso_Liquido == null ? null : pesoBr.format(c.Peso_Liquido)],
    ["Notify_Correspondencia", "Correspondência do notify", c.Notify], ["Ncm_Descricao", "NCM", c.Ncm_Descricao],
    ["Numero_Processo", "Número do processo", c.Numero_Processo], ["Numero_CE", "Número do CE Mercante", c.Numero_CE],
    ["Containers", "Contêineres", c.Containers], ["Containers_Barra", "Contêineres separados por barra", c.Containers_Barra],
    ["Viagem_Voo", "Viagem ou voo", c.Viagem_Voo], ["Mercadoria", "Mercadoria", c.Produto],
    ["Companhia_Transporte", "Companhia de transporte", c.Armador], ["Data_Atual", "Data e hora de emissão", c.Data_Atual],
  );
  const secoes = [
    campos("Identificação", [
      ["Processo", c.Numero_Processo], ["Cliente", c.Cliente], ["Referência do cliente", c.Referencia_Cliente],
      ...(draft ? [] : [
        ["Conhecimento Master", c.Conhecimento_Master], ["Conhecimento House", c.Conhecimento_House],
        ["Exportador", follow ? c.Nome_Exportador : c.Exportador], ["Importador", follow ? c.Nome_Importador : c.Importador],
      ]),
    ]),
  ];
  if (!draft) secoes.push(campos("Rota e carga", [
      ["Local de recebimento", c.Local_Recebimento], ["Origem", c.Origem],
      ["Destino", c.Destino], ["Destino final", c.Destino_Final],
      ["Embarque", marco(c.Data_Embarque, c.Data_Previsao_Embarque)],
      ["Desembarque", marco(c.Data_Desembarque, c.Data_Previsao_Desembarque)],
      ["Armador", c.Armador], ["Produto", c.Produto], ["Incoterm", c.Incoterm],
      ["Condição de pagamento", pagamentoHouse[c.Modalidade_Pagamento]],
  ]));
  if (!aviso && !draft) secoes.push(campos("Dados do embarque", [
    ["Booking", c.Numero_Reserva], ["Navio", c.Navio],
    ["Viagem", c.Viagem_Navio], ["Voo", c.Numero_Voo], ["Transit time", c.Transit_Time],
    ["Abertura", data(c.Data_Abertura_Processo)], ["Prontidão", data(c.Data_Previsao_Prontidao_Carga)],
    ["Volumes", c.Quantidade_Volumes], ["Cubagem (m³)", c.Metros_Cubicos],
    ["Peso bruto (kg)", c.Peso_Bruto == null ? null : pesoBr.format(c.Peso_Bruto)],
    ...(shipping ? [["Notify", c.Notify], ["NCM", c.Ncm_Descricao], ["Peso líquido (kg)", c.Peso_Liquido]] : []),
  ]));
  if (transbordos.length) secoes.push({
    titulo: "Portos de transbordo", colunas: ["Origem", "Destino"],
    linhas: transbordos.map(v => [texto(v.Origem), texto(v.Destino)]),
  });
  if (conteineres.length) secoes.push({
    titulo: "Contêineres", colunas: ["Número", "Equipamento", "Peso bruto (kg)"],
    linhas: conteineres.map(v => [texto(v.Number), texto(v.Equipamento),
      v.Gross_Weight == null ? "—" : pesoBr.format(v.Gross_Weight)]),
  });
  if (equipamentos.length) secoes.push({
    titulo: "Equipamentos FCL", colunas: ["Tipo de equipamento", "Quantidade", "Free time House no destino"],
    linhas: equipamentos.map(v => [texto(v.Equipamento), texto(v.Quantidade),
      v.Free_Time_House_Destino == null ? "—" : v.Free_Time_House_Destino + " dias"]),
  });
  if (acompanhamentos.length) secoes.push({
    titulo: "Acompanhamentos", colunas: ["Data", "Descrição"],
    linhas: acompanhamentos.map(v => [data(v.Data), texto(v.Descricao)]),
  });
  const numero = c.Numero_Processo.trim();
  const prefixoArquivo = modelo.id === "aviso-chegada-im" ? "AVISO_CHEGADA" : modelo.nomeHeadCargo
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "").toUpperCase();
  const resultado = {
    numero, variante, descricao: modelo.descricao, emitido: data(c.Emitido), modelo: modelo.id,
    template: modelo.template, modelosNativos: modelo.modelosNativos,
    arquivo: `${prefixoArquivo}_${numero.replace(/[^A-Za-z0-9-]/g, "_")}.pdf`,
    camposHeadCargo: camposHeadCargo.map(([nome, rotulo, valor]) => ({
      nome: `PROCESSO_LOGISTICA.${nome}`, rotulo, valor: texto(valor),
    })),
    relatorio: { titulo: modelo.nome, secoes },
  };
  if (!modelo.estrutura) return resultado;
  const valores = new Map();
  const fontes = ["PROCESSO_LOGISTICA", "PROCESSO_LOGISTICA_2_0", "DADOS_CONTRATO"];
  for (const fonte of fontes) {
    for (const campo of resultado.camposHeadCargo) {
      const nome = `${fonte}.${campo.nome.split(".").at(-1)}`;
      valores.set(nome.toLowerCase(), { ...campo, nome });
    }
  }
  const nativo = renderizarModeloNativo(modelo.estrutura, valores);
  const nomeTemplate = modelo.nomeTemplate.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const nomeGenerico = /^(?:padrao|ingles|original(?: \d+)?|copia de \(original\)(?: \d+)?)$/i.test(nomeTemplate);
  const tituloDocumento = modelo.template.startsWith("original-") || nomeGenerico ? modelo.nome : modelo.nomeTemplate;
  const nomeArquivo = nomeTemplate.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");
  const catalogoCampos = new Map(resultado.camposHeadCargo.map(campo => [campo.nome.toLowerCase(), campo]));
  for (const campo of nativo.camposHeadCargo) {
    if (campo.mapeado !== false || !catalogoCampos.has(campo.nome.toLowerCase())) catalogoCampos.set(campo.nome.toLowerCase(), campo);
  }
  return { ...resultado, ...nativo, camposHeadCargo: [...catalogoCampos.values()], tituloDocumento, template: modelo.template, modelosNativos: modelo.modelosNativos,
    arquivo: nomeArquivo ? `${nomeArquivo}_${numero.replace(/[^A-Za-z0-9-]/g, "_")}.pdf` : resultado.arquivo,
    relatorio: { titulo: modelo.nomeTemplate, secoes: [] } };
}

export async function selecionarLayoutCatalogo(pool, { modelo: id, variante, template }, temLayoutConline) {
  const modelo = (await consultarCatalogoImpressao(pool)).find(m => m.id === id && m.disponivel);
  if (!modelo || !modelo.variantes.includes(variante)) {
    throw new FalhaPonte("Selecione um modelo gerável e uma variante disponível.", 422);
  }
  const modeloComVariante = { ...modelo, variante };
  return { ...modeloComVariante, ...await obterModeloNativo(pool, modeloComVariante, template, temLayoutConline) };
}

export function amostraModeloImpressao(modelo) {
  const maritimo = ["IM", "EM", "MN"].includes(modelo.modalidade);
  const draft = modelo.categoria === "Outros" && /draft/i.test(modelo.nome);
  const resultado = montarRelatorioImpressao(modelo, {
    Numero_Processo: "PROCESSO DE EXEMPLO", Referencia_Cliente: "REF-EXEMPLO",
    Cliente: "Cliente de exemplo", Exportador: "Exportador de exemplo", Importador: "Importador de exemplo",
    Nome_Exportador: "Exportador de exemplo", Nome_Importador: "Importador de exemplo",
    Conhecimento_Master: "MASTER-EXEMPLO", Conhecimento_House: "HOUSE-EXEMPLO",
    Local_Recebimento: "Origem de exemplo", Origem: "Shanghai", Destino: "Itajaí", Destino_Final: "Destino de exemplo",
    Produto: "Mercadoria de exemplo", Modalidade_Pagamento: 2, Incoterm: "FOB",
    Armador: "Transportadora de exemplo", Navio: maritimo ? "Navio de exemplo" : "",
    Viagem_Navio: maritimo ? "123E" : "", Numero_Voo: modelo.modalidade.endsWith("A") || modelo.modalidade === "AN" ? "EX101" : "",
    Numero_Reserva: "BOOKING-EXEMPLO", Transit_Time: 30, Peso_Bruto: 1500, Peso_Liquido: 1450,
    Quantidade_Volumes: 10, Metros_Cubicos: 12, Notify: "Contato de exemplo", Ncm_Descricao: "Descrição de exemplo",
    Data_Abertura_Processo: "2026-01-10", Data_Previsao_Prontidao_Carga: "2026-01-12",
    Data_Embarque: "2026-01-15", Data_Previsao_Desembarque: "2026-02-14", Emitido: "2026-01-20",
    Data_Atual: "20/01/2026 10:00:00", Numero_CE: "CE-EXEMPLO", Containers: "DEMO1234567",
    Containers_Barra: "DEMO1234567", Viagem_Voo: "123E",
  }, {
    transbordos: maritimo && !draft ? [{ Origem: "Porto de exemplo", Destino: "Porto de conexão" }] : [],
    conteineres: maritimo && !draft ? [{ Number: "DEMO1234567", Equipamento: "40 HC", Gross_Weight: 1500 }] : [],
    equipamentos: modelo.variante === "FCL" && !draft ? [{ Equipamento: "40 HC", Quantidade: 1, Free_Time_House_Destino: 7 }] : [],
    acompanhamentos: modelo.categoria === "Follow-up" ? [{ Data: "2026-01-15", Descricao: "Embarque de exemplo." }] : [],
  });
  return { ...resultado, exemplo: true };
}

const limiteHtmlIa = 60_000;

export function htmlParaIa(html, modo) {
  const imagens = [];
  const compacto = String(html ?? "")
    .replace(/data:image\/[a-z+.-]+;base64,[a-z0-9+/=\s]+/gi, uri => `maicon-imagem:${imagens.push(uri.replace(/\s+/g, "")) - 1}`)
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/[ \t]+$/gm, "")
    .trim();
  if (compacto.length <= limiteHtmlIa) return { htmlAtual: compacto, htmlTruncado: false, imagens };
  if (modo === "ajustar") {
    throw new FalhaPonte("O rascunho é grande demais para a IA ajustar de uma vez. Peça para montar a partir do modelo ou reduza o HTML.", 413);
  }
  return { htmlAtual: compacto.slice(0, limiteHtmlIa), htmlTruncado: true, imagens };
}

function lerJsonDaIa(conteudo) {
  const bruto = String(conteudo ?? "").trim().replace(/^```(?:json)?\s*|\s*```$/gi, "");
  try {
    return JSON.parse(bruto);
  } catch {
    const inicio = bruto.indexOf("{");
    const fim = bruto.lastIndexOf("}");
    if (inicio < 0 || fim <= inicio) throw new FalhaPonte("A IA devolveu uma sugestão em formato inválido. Tente novamente.", 502);
    try {
      return JSON.parse(bruto.slice(inicio, fim + 1));
    } catch {
      throw new FalhaPonte("A IA devolveu uma sugestão em formato inválido. Tente novamente.", 502);
    }
  }
}

export function lerSugestaoImpressao(conteudo, disponiveis, imagens = []) {
  const sugestao = lerJsonDaIa(conteudo);
  const ids = new Map(disponiveis.filter(campo => campo.mapeado !== false).map(campo => [campo.nome.toLowerCase(), campo.nome]));
  const resolverNome = nome => {
    const chave = nome.toLowerCase().trim();
    const [fonte, campo] = chave.split(".");
    const alias = aliasesAereos.get(campo);
    return ids.get(chave) ?? (fonte === "processo_logistica" && alias ? ids.get(`${fonte}.${alias.toLowerCase()}`) : undefined);
  };
  const html = typeof sugestao?.html === "string"
    ? sugestao.html.trim().replace(marcaCampo, (marca, nome) => {
      const campo = resolverNome(nome);
      return campo ? `{{${campo}}}` : marca;
    }).replace(/maicon-imagem:(\d+)/g, (marca, i) => imagens[Number(i)] ?? marca) : "";
  const explicacao = typeof sugestao?.explicacao === "string" ? sugestao.explicacao.trim().slice(0, 2500) : "";
  if ((!html && !explicacao) || html.length > 250_000) {
    throw new FalhaPonte("A IA não devolveu uma sugestão utilizável.", 502);
  }
  const nomesNoHtml = [...html.matchAll(marcaCampo)].map(marca => marca[1]);
  const declarados = Array.isArray(sugestao.campos) ? sugestao.campos : [];
  const campos = [...new Set([...nomesNoHtml, ...declarados]
    .map(nome => typeof nome === "string" ? resolverNome(nome) : null).filter(Boolean))];
  return { html, explicacao, campos, select: campos.length ? selectDeImpressao(campos, disponiveis) : "" };
}
