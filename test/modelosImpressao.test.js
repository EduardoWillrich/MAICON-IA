import assert from "node:assert/strict";
import test from "node:test";
import { PDFDocument, PDFName } from "pdf-lib";
import { DatabaseSync } from "node:sqlite";
import { deflateSync } from "node:zlib";
import { exigirSomenteLeitura } from "../server/seguranca.js";
import { amostraModeloImpressao, camposNovosInvalidos, consultarModelosImpressao, htmlParaIa, lerSugestaoImpressao, selectDeImpressao, selecionarLayoutCatalogo } from "../server/porte/modelosImpressao.js";
import { bytesDoPdf } from "../src/pdfRelatorio.ts";
import { organizarDocumento } from "../src/documentoImpressao.ts";
import { criarLayoutsImpressao } from "../server/porte/layoutsImpressao.js";
import { lerArquivoImpressao } from "../server/porte/arquivoImpressao.js";
import { renderizarModeloNativo } from "../server/porte/modeloNativoImpressao.js";

function ambiente({ tipoCarga = 3, modalidade = 2, encontrado = true, catalogoAdicional = [] } = {}) {
  const consultas = [];
  const pool = {
    request() {
      const params = {};
      return {
        input(nome, _tipo, valor) {
          params[nome] = valor;
          return this;
        },
        async query(sql) {
          exigirSomenteLeitura(sql);
          consultas.push({ sql, params });
          if (sql.includes("FROM cad_Relatorio")) {
            return { recordset: [
              { IdRelatorio: 213, Codigo: "OPERACIONAL_IM_R01", Nome: "IM - AVISO DE CHEGADA",
                TemLayout: 1, TemProcesso: 1, CallId: "Aviso de chegada" },
              { IdRelatorio: 202, Codigo: "OPERACIONAL_IM_2019", Nome: "IM - FOLLOW UP",
                TemLayout: 1, TemProcesso: 1, CallId: "Follow-up" },
              { IdRelatorio: 316, Codigo: "FINANCEIRO_R01", Nome: "FIN - PDF POR FATURA",
                TemLayout: 1, TemProcesso: 0, CallId: "Faturas_Selecionadas" },
              ...catalogoAdicional,
            ] };
          }
          if (sql.includes("SELECT TOP 2")) {
            return { recordset: encontrado ? [{ IdLogistica_House: 21 }] : [] };
          }
          assert.equal(params.house, 21);
          if (sql.includes("SELECT H.Tipo_Carga")) {
            return { recordset: [{ Tipo_Carga: tipoCarga, Tipo_Operacao: 2, Modalidade_Processo: modalidade }] };
          }
          if (sql.includes("CAST(GETDATE()")) {
            assert.equal(params.modalidade, modalidade);
            return { recordset: [{
              Numero_Processo: "IM2312-26",
              Cliente: "Empresa de teste",
              Data_Embarque: new Date("2026-11-22T23:45:00Z"),
              Data_Previsao_Embarque: new Date("2026-11-20T00:00:00Z"),
              Data_Previsao_Desembarque: new Date("2026-12-02T00:00:00Z"),
              Modalidade_Pagamento: 2,
              Emitido: new Date("2026-11-30T00:00:00Z"),
            }] };
          }
          if (sql.startsWith("SELECT TOP (2)")) {
            return { recordset: [{ Cliente: "Empresa de teste" }] };
          }
          if (sql.includes("mov_Logistica_Maritima_Container")) {
            return { recordset: [{ Number: "TEST1234567", Gross_Weight: 1234.5, Equipamento: "40 HC" }] };
          }
          if (sql.includes("mov_Logistica_Viagem")) {
            return { recordset: [{ Origem: "Porto A", Destino: "Porto B" }] };
          }
          if (sql.includes("mov_Logistica_Maritima_Equipamento")) {
            return { recordset: [{ Equipamento: "40 HC", Quantidade: 1, Free_Time_House_Destino: 7 }] };
          }
          if (sql.includes("mov_Acompanhamento")) {
            assert.match(sql, /A\.Tipo = 1/);
            return { recordset: [{ Data: new Date("2026-11-25T00:00:00Z"), Descricao: "Em trânsito" }] };
          }
          assert.fail("Consulta não reconhecida");
        },
      };
    },
  };
  return { pool, consultas };
}

const pedido = { numero: "IM2312-26", modelo: "aviso-chegada-im" };
const contexto = { pessoa: 42 };

test("aviso FCL usa o house autorizado, prioriza data realizada e inclui free time House", async () => {
  const { pool, consultas } = ambiente();
  const lista = await consultarModelosImpressao(pool, { ...pedido, acao: "modelos-impressao" }, contexto);
  assert.deepEqual(lista.modelos.map(m => [m.id, m.variante]), [[pedido.modelo, "FCL"], ["headcargo-202", "FCL"]]);
  const doc = await consultarModelosImpressao(pool, { ...pedido, acao: "previa-impressao" }, contexto);
  assert.equal(doc.arquivo, "AVISO_CHEGADA_IM2312-26.pdf");
  assert.equal(consultas[0].params.pessoa, 42);
  const porTitulo = new Map(doc.relatorio.secoes.map(s => [s.titulo, s.linhas]));
  assert.deepEqual(porTitulo.get("Equipamentos FCL"), [["40 HC", "1", "7 dias"]]);
  assert.deepEqual(porTitulo.get("Contêineres"), [["TEST1234567", "40 HC", "1.234,500"]]);
  assert.deepEqual(porTitulo.get("Portos de transbordo"), [["Porto A", "Porto B"]]);
  const rota = new Map(porTitulo.get("Rota e carga"));
  assert.equal(rota.get("Embarque"), "Realizado em 22/11/2026");
  assert.equal(rota.get("Desembarque"), "Previsto para 02/12/2026");
});

test("variante geral omite equipamentos FCL e outra modalidade omite o modelo", async () => {
  const geral = ambiente({ tipoCarga: 4 });
  const doc = await consultarModelosImpressao(geral.pool, { ...pedido, acao: "previa-impressao" }, contexto);
  assert.equal(doc.variante, "Geral");
  assert.ok(!doc.relatorio.secoes.some(s => s.titulo === "Equipamentos FCL"));
  assert.ok(!geral.consultas.some(c => c.sql.includes("mov_Logistica_Maritima_Equipamento")));

  const aereo = ambiente({ modalidade: 1 });
  assert.deepEqual(await consultarModelosImpressao(aereo.pool, { ...pedido, acao: "modelos-impressao" }, contexto), { modelos: [] });
  await assert.rejects(consultarModelosImpressao(aereo.pool, { ...pedido, acao: "previa-impressao" }, contexto), { status: 422 });
});

test("nenhum dado de impressão é consultado para processo fora do acesso da conta", async () => {
  const { pool, consultas } = ambiente({ encontrado: false });
  await assert.rejects(consultarModelosImpressao(pool, { ...pedido, acao: "previa-impressao" }, contexto), { status: 404 });
  assert.equal(consultas.length, 1);
});

test("Follow-up usa o modelo do catálogo e inclui apenas a fonte de acompanhamento correspondente", async () => {
  const { pool } = ambiente();
  const doc = await consultarModelosImpressao(pool, { ...pedido, modelo: "headcargo-202", acao: "previa-impressao" }, contexto);
  assert.equal(doc.relatorio.titulo, "IM - FOLLOW UP");
  assert.deepEqual(doc.relatorio.secoes.find(s => s.titulo === "Acompanhamentos").linhas, [["25/11/2026", "Em trânsito"]]);
  await assert.rejects(consultarModelosImpressao(pool, { ...pedido, modelo: "headcargo-316", acao: "previa-impressao" }, contexto), { status: 422 });
});

test("os 12 modelos de Outros da importação marítima aparecem por processo e no editor", async () => {
  const modelosOutros = [
    [398, "IM - PRONTIDÃO DE CARGA"],
    [400, "IM - SOLICITAÇÃO DE DRAFT"],
    [401, "IM - DRAFT PARA APROVAÇÃO"],
    [403, "IM - PREVISÃO DE TRANSBORDO"],
    [414, "IM - PROCESSO LIBERADO PARA FATURAMENTO"],
    [441, " FRETE REVALIDADO"],
    [466, " FRETE REVALIDADO | INGLÊS"],
    [467, "IM - LOI"],
    [468, "IM - CONTRA NOTIFICAÇÃO/CARTA PROTESTO"],
    [469, "IM - TERMOS COLOADERS"],
    [470, "IM - MEMORANDOS"],
    [471, "IM - TERMO ARMADORES"],
  ];
  const catalogoAdicional = modelosOutros.map(([IdRelatorio, Nome]) => ({
    IdRelatorio, Nome, Codigo: "RELATORIO", TemLayout: 1, TemProcesso: 1, CallId: "Outros",
  }));
  const { pool } = ambiente({ catalogoAdicional });
  const lista = await consultarModelosImpressao(pool, { ...pedido, acao: "modelos-impressao" }, contexto);
  assert.deepEqual(lista.modelos.filter(m => m.categoria === "Outros").map(m => m.nome),
    modelosOutros.map(([, nome]) => nome.trim()));
  for (const [id, nome] of modelosOutros) {
    const modelo = await selecionarLayoutCatalogo(pool, { modelo: `headcargo-${id}`, variante: "FCL" });
    assert.equal(amostraModeloImpressao(modelo).relatorio.titulo, nome.trim());
  }
  const frete = await consultarModelosImpressao(pool, { ...pedido, modelo: "headcargo-441", acao: "previa-impressao" }, contexto);
  assert.equal(frete.camposHeadCargo.find(c => c.nome === "PROCESSO_LOGISTICA.Cliente").valor, "Empresa de teste");

  const aereo = ambiente({ modalidade: 1, catalogoAdicional });
  assert.deepEqual(await consultarModelosImpressao(aereo.pool, { ...pedido, acao: "modelos-impressao" }, contexto), { modelos: [] });
});

test("layouts são versionados por modelo e variante, inclusive ao restaurar o padrão", () => {
  const db = new DatabaseSync(":memory:");
  try {
    const layouts = criarLayoutsImpressao(db);
    const autor = "ti@example.invalid";
    const html = "<section>{{processo}}</section>";
    assert.deepEqual(layouts.salvar(pedido.modelo, "FCL", { html, versao: 0 }, autor), { html, versao: 1 });
    assert.deepEqual(layouts.obter(pedido.modelo, "Geral"), { html: null, versao: 0 });
    assert.throws(() => layouts.salvar(pedido.modelo, "FCL", { html: null, versao: 0 }, autor), { status: 409 });
    assert.deepEqual(layouts.salvar(pedido.modelo, "FCL", { html: null, versao: 1 }, autor), { html: null, versao: 2 });
    assert.throws(() => layouts.salvar(pedido.modelo, "FCL", { html, versao: 1 }, autor), { status: 409 });
  } finally {
    db.close();
  }
});

test("editor do catálogo abre uma amostra sem consultar processo e mantém a variante escolhida", async () => {
  const { pool, consultas } = ambiente();
  const modelo = await selecionarLayoutCatalogo(pool, { modelo: pedido.modelo, variante: "FCL" });
  const amostra = amostraModeloImpressao(modelo);
  assert.equal(amostra.exemplo, true);
  assert.equal(amostra.numero, "PROCESSO DE EXEMPLO");
  assert.equal(amostra.variante, "FCL");
  assert.ok(amostra.relatorio.secoes.some(s => s.titulo === "Equipamentos FCL"));
  assert.equal(consultas.length, 2);
  assert.ok(consultas.every(c => c.sql.includes("FROM cad_Relatorio")));
  await assert.rejects(selecionarLayoutCatalogo(pool, { modelo: pedido.modelo, variante: "LCL" }), { status: 422 });
  await assert.rejects(selecionarLayoutCatalogo(pool, { modelo: "headcargo-316", variante: "Geral" }), { status: 422 });
});

test("editor carrega campos do HeadCargo com nomes de origem e valores reais da consulta", async () => {
  const { pool } = ambiente();
  const doc = await consultarModelosImpressao(pool, { ...pedido, acao: "dados-layout", variante: "FCL" }, contexto);
  assert.equal(doc.camposHeadCargo.find(c => c.nome === "PROCESSO_LOGISTICA.Cliente").valor, "Empresa de teste");
  assert.equal(doc.camposHeadCargo.find(c => c.nome === "PROCESSO_LOGISTICA.Data_Embarque_Previsao").valor, "22/11/2026");
  await assert.rejects(consultarModelosImpressao(pool, { ...pedido, acao: "dados-layout", variante: "Geral" }, contexto), { status: 409 });
});

test("o HTML enviado à IA troca imagens por marcadores e a resposta as restaura", () => {
  const logo = "data:image/png;base64,iVBORw0KGgo=";
  const { htmlAtual, htmlTruncado, imagens } = htmlParaIa(`<!-- topo --><img src="${logo}">   \n<p>Oi</p>`, "ajustar");
  assert.equal(htmlAtual, '<img src="maicon-imagem:0">\n<p>Oi</p>');
  assert.equal(htmlTruncado, false);
  assert.deepEqual(imagens, [logo]);
  const resposta = `Segue:\n\`\`\`json\n${JSON.stringify({ html: '<img src="maicon-imagem:0">', explicacao: "ok" })}\n\`\`\``;
  assert.equal(lerSugestaoImpressao(resposta, [], imagens).html, `<img src="${logo}">`);
  const grande = "<p>x</p>".repeat(10_000);
  assert.throws(() => htmlParaIa(grande, "ajustar"), { status: 413 });
  assert.equal(htmlParaIa(grande, "montar").htmlTruncado, true);
  assert.throws(() => lerSugestaoImpressao("sem json", []), { status: 502 });
});

test("o SELECT proposto usa somente campos mapeados e parâmetros do processo autorizado", async () => {
  const { pool, consultas } = ambiente();
  const campos = ["PROCESSO_LOGISTICA.Cliente"];
  const doc = await consultarModelosImpressao(pool, { ...pedido, acao: "dados-layout", variante: "FCL" }, contexto);
  assert.throws(() => selectDeImpressao(["Cliente; SELECT 1"], doc.camposHeadCargo), { status: 422 });
  const sugestao = lerSugestaoImpressao(JSON.stringify({ explicacao: "Consulte o cliente.", campos: [...campos, "ForaDoModelo"], select: "SELECT 1" }), doc.camposHeadCargo);
  assert.deepEqual(sugestao.campos, campos);
  assert.match(sugestao.select, /Cli\.Nome AS \[Cliente\]/);
  const html = "<p>{{processo}} · {{PROCESSO_LOGISTICA.Cliente}} · {{INVENTADO.Campo}}</p>";
  const aPartirDoHtml = lerSugestaoImpressao(JSON.stringify({ html, campos: [] }), doc.camposHeadCargo);
  assert.deepEqual(aPartirDoHtml.campos, campos);
  assert.match(aPartirDoHtml.select, /Cli\.Nome AS \[Cliente\]/);
  assert.doesNotMatch(aPartirDoHtml.select, /INVENTADO/);
  assert.match(sugestao.select, /WHERE H\.IdLogistica_House = @house/);
  const teste = await consultarModelosImpressao(pool, { ...pedido, acao: "testar-select-layout", variante: "FCL", campos }, contexto);
  assert.deepEqual(teste.linha, { Cliente: "Empresa de teste" });
  assert.equal(consultas.at(-1).params.house, 21);
  assert.equal(teste.select, sugestao.select);
});

test("o PDF do aviso aceita correspondência com quebras de linha do HeadCargo", async () => {
  const { pool } = ambiente();
  const doc = await consultarModelosImpressao(pool, { ...pedido, acao: "previa-impressao" }, contexto);
  doc.relatorio.secoes[0].linhas.find(([campo]) => campo === "Exportador")[1] = "Exportador Ltda.\r\nRua de Teste, 10";
  const bytes = await bytesDoPdf(doc.relatorio, "", { ...doc, homologacao: false });
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getTitle(), "Aviso de chegada");
  assert.ok(pdf.getPageCount() > 0);
  assert.ok(pdf.context.enumerateIndirectObjects().some(([, objeto]) =>
    objeto.dict?.get(PDFName.of("Subtype"))?.toString() === "/Image"));
});

test("a prévia de um RTM usa seus textos, layout e variáveis", () => {
  const curta = s => Buffer.concat([Buffer.of(Buffer.byteLength(s, "latin1")), Buffer.from(s, "latin1")]);
  const propriedade = (nome, valor) => Buffer.concat([
    curta(nome), typeof valor === "number" ? Buffer.of(2, valor) : Buffer.concat([Buffer.of(6), curta(valor)]),
  ]);
  const objeto = (classe, nome, propriedades, filhos = []) => Buffer.concat([
    curta(classe), curta(nome), ...Object.entries(propriedades).map(v => propriedade(...v)), Buffer.of(0), ...filhos, Buffer.of(0),
  ]);
  const faixa = objeto("TppDetailBand", "Detalhe", { mmHeight: 100 }, [
    objeto("TppLabel", "Titulo", { mmTop: 0, Caption: "DECLARAÇÃO DE ORIGINAIS", "Font.Height": 16 }),
    objeto("TppRichText", "Texto", { mmTop: 25, mmHeight: 25, mmWidth: 100, RichText: "{\\rtf1 Texto da carta}" }),
    objeto("TppDBText", "Data", { mmTop: 30, mmWidth: 20, DataField: "Data_Atual", DataPipeline: "pplProcesso_Logistica" }),
    objeto("TppDBText", "Outro", { mmTop: 60, DataField: "Numero_CE", Visible: "True" }),
  ]);
  const estrutura = lerArquivoImpressao(deflateSync(Buffer.concat([Buffer.from("TPF0"), objeto("TppReport", "Relatorio", {}, [faixa])])));
  const nome = "PROCESSO_LOGISTICA.Data_Atual";
  const previa = renderizarModeloNativo(estrutura, new Map([[nome.toLowerCase(), { nome, rotulo: "Data atual", valor: "30/11/2026" }]]));
  assert.match(previa.conteudoPadrao, /DECLARAÇÃO DE ORIGINAIS/);
  assert.match(previa.conteudoPadrao, /<section class="conline-bloco conline-bloco-nativo"><h2>Documento<\/h2>/);
  assert.match(previa.conteudoPadrao, /Texto da carta/);
  assert.ok(previa.conteudoPadrao.includes(`<dl class="conline-campos"><div><dt>Data atual</dt><dd>{{${nome}}}</dd>`));
  assert.deepEqual(previa.pendenciasNativas, ["PROCESSO_LOGISTICA.Numero_CE"]);
  assert.equal(previa.camposHeadCargo.find(c => c.nome === nome).valor, "30/11/2026");
});

test("documentos nativos longos mantêm parágrafos e campos em fluxo com título identificável", () => {
  const paragrafo = "As condições deste documento são aplicáveis ao embarque informado. ".repeat(6).trim();
  const doc = amostraModeloImpressao({
    id: "headcargo-441", nome: "FRETE REVALIDADO", nomeHeadCargo: "FRETE REVALIDADO",
    categoria: "Outros", modalidade: "IM", variante: "FCL", template: "nativo-569", nomeTemplate: "Padrão",
    estrutura: { props: { DataPipeline: "pplPROCESSO_LOGISTICA" }, filhos: [
      { classe: "TppDetailBand", props: {}, filhos: [
        { classe: "TppMemo", props: { mmTop: 8000, mmHeight: 205000, mmWidth: 170000, "Lines.Strings": [paragrafo] } },
        { classe: "TppDBText", props: { mmTop: 15000, mmHeight: 4200, mmWidth: 20000, DataField: "Cliente" } },
      ] },
    ] },
  });
  assert.equal(doc.tituloDocumento, "FRETE REVALIDADO");
  assert.match(doc.conteudoPadrao, /class="conline-texto-nativo"/);
  assert.ok(doc.conteudoPadrao.includes(paragrafo));
  assert.match(doc.conteudoPadrao, /<dt>Cliente<\/dt><dd>\{\{PROCESSO_LOGISTICA.Cliente\}\}<\/dd>/);
  assert.deepEqual(doc.pendenciasNativas, []);
  assert.equal(doc.camposHeadCargo.find(c => c.nome === "PROCESSO_LOGISTICA.MAWB").valor, "—");
  assert.ok(doc.camposHeadCargo.some(c => c.nome === "PROCESSO_LOGISTICA.Referencia_Cliente"));
  const proposta = lerSugestaoImpressao(JSON.stringify({ html: "<p>MAWB {{PROCESSO_LOGISTICA.Numero_MAWB}}</p>" }), doc.camposHeadCargo);
  assert.equal(proposta.html, "<p>MAWB {{PROCESSO_LOGISTICA.MAWB}}</p>");
  assert.deepEqual(proposta.campos, ["PROCESSO_LOGISTICA.MAWB"]);
  assert.match(proposta.select, /CASE WHEN M\.Modalidade_Processo = 1 THEN M\.Numero_Conhecimento END AS \[MAWB\]/);
  const anterior = "{{NATIVA.Campo}}";
  assert.deepEqual(camposNovosInvalidos(`${anterior}${proposta.html}{{PROCESSO_LOGISTICA.AwbInventado}}`, anterior, doc.camposHeadCargo),
    ["processo_logistica.awbinventado"]);
});

test("Shipping Instruction destaca as três partes e separa os dados de carga", () => {
  const relatorio = { titulo: "IM - SHIPPING INSTRUCTION", secoes: [
    { titulo: "Identificação", colunas: ["Campo", "Valor"], linhas: [["Exportador", "A"], ["Importador", "B"], ["Cliente", "X"]] },
    { titulo: "Dados", colunas: ["Campo", "Valor"], linhas: [["Notify", "C"], ["Peso bruto (kg)", "500"], ["Origem", "Shanghai"]] },
  ] };
  const [partes, identificacao, dados, carga] = organizarDocumento(relatorio);
  assert.deepEqual(partes.linhas, [["Shipper", "A"], ["Consignee", "B"], ["Notify", "C"]]);
  assert.deepEqual(identificacao.linhas, [["Cliente", "X"]]);
  assert.deepEqual(dados.linhas, [["Origem", "Shanghai"]]);
  assert.deepEqual(carga.linhas, [["Peso bruto (kg)", "500"]]);
  assert.equal(relatorio.secoes[0].linhas.length, 3);
});
