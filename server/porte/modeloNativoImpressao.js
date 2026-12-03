import sql from "mssql";
import { FalhaPonte } from "../ponte/sessoes.js";
import { lerArquivoImpressao } from "./arquivoImpressao.js";

const idLayoutConline = "layout-conline";
export const chaveLayoutImpressao = (modelo, template) => template && template !== idLayoutConline ? `${modelo}:${template}` : modelo;

export async function obterModeloNativo(pool, modelo, solicitado, temLayoutConline) {
  const { recordset } = await pool.request().input("relatorio", sql.SmallInt, modelo.idHeadCargo).query(`
    SELECT CONCAT('original-', T.N.value('(@IdTemplate)[1]', 'int')) AS Chave,
      T.N.value('(@Name)[1]', 'nvarchar(240)') AS Nome, 0 AS Padrao,
      T.N.value('(@Name)[1]', 'nvarchar(240)') AS NomeBase
    FROM cad_Relatorio R CROSS APPLY R.Fonte_Dados.nodes('/Report/Options/Templates/Item[text()]') T(N)
    WHERE R.IdRelatorio = @relatorio
    UNION ALL
    SELECT CONCAT('nativo-', S.IdRelatorio), S.Descricao, S.Padrao, T.N.value('(@Name)[1]', 'nvarchar(240)')
    FROM cad_Relatorio R CROSS APPLY R.Fonte_Dados.nodes('/Report/Options/Templates/Item[text()]') T(N)
    JOIN sys_Relatorio S ON S.Nome = CONCAT('Relatorio_', R.IdRelatorio, '_Template_', T.N.value('(@IdTemplate)[1]', 'int'))
    WHERE R.IdRelatorio = @relatorio AND S.Dados IS NOT NULL`);
  const modelosNativos = recordset.filter(r => r.Chave).map(r => ({
    id: r.Chave, nome: r.Chave.startsWith("original-") ? `(Original) · ${r.Nome || modelo.nome}` : r.Nome || modelo.nome,
    padrao: Boolean(r.Padrao), variante: (r.NomeBase || r.Nome || "").match(/\b(FCL|LCL)\b/i)?.[1].toUpperCase(),
  })).sort((a, b) => Number(b.id.startsWith("original-")) - Number(a.id.startsWith("original-")) ||
    a.nome.localeCompare(b.nome, "pt-BR"));
  if (temLayoutConline?.(modelo.id, modelo.variante)) {
    modelosNativos.push({ id: idLayoutConline, nome: "Layout salvo pela Conline", padrao: false });
    if (solicitado === idLayoutConline) return { template: idLayoutConline, modelosNativos };
  }
  const compativeis = modelosNativos.filter(m => m.id !== idLayoutConline && (!m.variante || m.variante === modelo.variante));
  const escolhido = solicitado == null ? compativeis.find(m => m.padrao) ??
    compativeis.find(m => m.variante === modelo.variante) ?? compativeis[0] ?? modelosNativos.find(m => m.id !== idLayoutConline)
    : modelosNativos.find(m => m.id === solicitado);
  if (!escolhido) {
    if (solicitado != null) throw new FalhaPonte("O modelo selecionado não pertence a este relatório.", 422);
    return {};
  }
  const [origem, id] = escolhido.id.split("-");
  const pedido = pool.request().input("relatorio", sql.SmallInt, modelo.idHeadCargo).input("modeloNativo", sql.Int, Number(id));
  const { recordset: [arquivo] } = await pedido.query(origem === "original" ? `
    SELECT T.N.value('(text())[1]', 'varchar(max)') AS Original
    FROM cad_Relatorio R CROSS APPLY R.Fonte_Dados.nodes('/Report/Options/Templates/Item[text()]') T(N)
    WHERE R.IdRelatorio = @relatorio AND T.N.value('(@IdTemplate)[1]', 'int') = @modeloNativo` : `
    SELECT CONVERT(varbinary(max), S.Dados) AS Personalizado
    FROM sys_Relatorio S WHERE S.IdRelatorio = @modeloNativo AND
      EXISTS (SELECT 1 FROM cad_Relatorio R CROSS APPLY R.Fonte_Dados.nodes('/Report/Options/Templates/Item[text()]') T(N)
        WHERE R.IdRelatorio = @relatorio AND S.Nome = CONCAT('Relatorio_', R.IdRelatorio, '_Template_', T.N.value('(@IdTemplate)[1]', 'int')))`);
  const comprimido = arquivo?.Personalizado ?? (arquivo?.Original && Buffer.from(arquivo.Original, "base64"));
  if (!comprimido) throw new FalhaPonte("O arquivo do modelo não está mais disponível no HeadCargo.", 409);
  let estrutura;
  try { estrutura = lerArquivoImpressao(comprimido); }
  catch { throw new FalhaPonte("O arquivo deste modelo precisa ser aberto no visualizador do HeadCargo.", 422); }
  return { template: escolhido.id, nomeTemplate: escolhido.nome, modelosNativos, estrutura };
}

const escapeHtml = texto => String(texto ?? "").replace(/[&<>"'{]/g, c =>
  ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;", "{":"&#123;" })[c]);
const mm = valor => Number.isFinite(valor) ? valor / 1000 : 0;
const ansi = new TextDecoder("windows-1252");

function textoRtf(rtf) {
  let ignora = false, ignorarCaracteres = 0, resultado = "";
  const grupos = [];
  for (const [token, codigo, hex, palavra, numero] of rtf.matchAll(/\\([{}\\*])|\\'([a-f\d]{2})|\\([a-z]+)(-?\d+)? ?|[{}]|[^{}\\\r\n]+|\\./gi)) {
    if (token === "{") { grupos.push(ignora); continue; }
    if (token === "}") { ignora = grupos.pop() ?? false; continue; }
    if (codigo === "*" || /^(fonttbl|colortbl|stylesheet|info|pict|object|generator)$/.test(palavra ?? "")) ignora = true;
    if (ignora) continue;
    if (palavra === "u") {
      resultado += String.fromCharCode(Number(numero));
      ignorarCaracteres = 1;
    } else if (palavra === "par" || palavra === "line") resultado += "\n";
    else if (palavra === "tab") resultado += "    ";
    else if (palavra === "emdash") resultado += "—";
    else if (palavra === "endash") resultado += "–";
    else if (hex || codigo || !token.startsWith("\\")) {
      const texto = hex ? ansi.decode(Uint8Array.of(parseInt(hex, 16))) : codigo ?? token;
      resultado += texto.slice(ignorarCaracteres);
      ignorarCaracteres = Math.max(0, ignorarCaracteres - texto.length);
    }
  }
  return resultado.trim();
}

function imagemNativa(valor) {
  if (!Buffer.isBuffer(valor)) return null;
  const formatos = [
    ["png", Buffer.from("89504e470d0a1a0a", "hex"), Buffer.from("49454e44ae426082", "hex")],
    ["jpeg", Buffer.from("ffd8ff", "hex"), Buffer.from("ffd9", "hex")],
  ];
  for (const [tipo, inicio, fim] of formatos) {
    const pos = valor.indexOf(inicio);
    if (pos < 0) continue;
    const final = valor.lastIndexOf(fim);
    if (final > pos) return `data:image/${tipo};base64,${valor.subarray(pos, final + fim.length).toString("base64")}`;
  }
  return null;
}

const cores = { clBlack:"#000", clWhite:"#fff", clRed:"#e22120", clGray:"#808080", clSilver:"#c0c0c0", clNavy:"#000080", clBlue:"#00f" };
function cor(valor, padrao) {
  if (Object.hasOwn(cores, valor)) return cores[valor];
  if (!Number.isInteger(valor) || valor < 0 || valor > 0xffffff) return padrao;
  return "#" + [0, 8, 16].map(shift => ((valor >> shift) & 255).toString(16).padStart(2, "0")).join("");
}

export function renderizarModeloNativo(estrutura, valores) {
  const imagensNativas = [];
  const campos = new Map();
  const pendencias = new Set();
  const largura = mm(estrutura.props["PrinterSetup.mmPaperWidth"]) || 210;
  const altura = mm(estrutura.props["PrinterSetup.mmPaperHeight"]) || 297;
  const larguraUtil = Math.max(1, largura - mm(estrutura.props["PrinterSetup.mmMarginLeft"]) -
    mm(estrutura.props["PrinterSetup.mmMarginRight"]));
  const escalaFonte = Math.min(1, (largura - 28) / larguraUtil);

  function componente({ classe, props: p }, tipoFaixa) {
    if (p.Visible === false || !Number.isFinite(p.mmTop)) return null;
    const topo = mm(p.mmTop);
    const alturaComponente = Math.max(1, mm(p.mmHeight));
    const esquerda = mm(p.mmLeft);
    const larguraComponente = mm(p.mmWidth);
    const porcentagem = medida => `${100 * medida / larguraUtil}%`;
    const estilo = Array.isArray(p["Font.Style"]) ? p["Font.Style"] : [];
    const tamanho = p["Font.Size"] || Math.abs(p["Font.Height"] || 0) * .75 || 9;
    const estilos = [
      `left:${porcentagem(esquerda)}`, `top:${topo}mm`, `width:${porcentagem(Math.max(1, larguraComponente))}`,
      `font-size:${Math.min(85, tamanho * escalaFonte)}pt`, `color:${cor(p["Font.Color"], "var(--conline-tinta)")}`,
    ];
    if (estilo.includes("fsBold")) estilos.push("font-weight:bold");
    if (estilo.includes("fsItalic")) estilos.push("font-style:italic");
    if (estilo.includes("fsUnderline")) estilos.push("text-decoration:underline");
    if (p.TextAlignment === "taCentered") estilos.push("text-align:center");
    if (p.TextAlignment === "taRightJustified") estilos.push("text-align:right");

    let conteudo, campoNativo;
    if (classe === "TppImage") {
      const faixaDeMarca = ["TppTitleBand", "TppHeaderBand", "TppFooterBand", "TppPageStyle"].includes(tipoFaixa);
      if (larguraComponente >= larguraUtil * .85 && (faixaDeMarca || (tipoFaixa === "TppDetailBand" && topo === 0))) return null;
      const imagem = imagemNativa(p["Picture.Data"]);
      if (!imagem) { pendencias.add("imagem em formato nativo"); return null; }
      let indice = imagensNativas.indexOf(imagem);
      if (indice === -1) indice = imagensNativas.push(imagem) - 1;
      estilos.push(`height:${alturaComponente}mm`);
      conteudo = `{{imagem_nativa_${indice}}}`;
    } else if (classe === "TppDBImage") {
      if (String(p.DataPipeline).toUpperCase() !== "PPLARQUIVOS" || String(p.DataField).toUpperCase() !== "GUID") {
        pendencias.add("imagem vinculada ao processo");
      }
      return null;
    } else if (classe === "TppLine" || classe === "TppShape") {
      estilos.push(`height:${alturaComponente}mm`, "border-top:1px solid var(--conline-linha)");
      if (classe === "TppShape") estilos.push("background:var(--conline-fundo)", "border:1px solid var(--conline-linha)", "border-radius:4px");
      conteudo = "";
    } else if (classe === "TppRichText") conteudo = escapeHtml(textoRtf(String(p.RichText ?? "")));
    else if (classe === "TppMemo") conteudo = escapeHtml(p["Lines.Strings"]?.join("\n") ?? "");
    else if (p.DataField) {
      const pipeline = String(p.DataPipeline ?? estrutura.props.DataPipeline ?? "PROCESSO_LOGISTICA").replace(/^ppl/i, "").toUpperCase();
      const nome = `${pipeline}.${p.DataField}`;
      if (!/^[a-z][a-z\d_]*\.[a-z][a-z\d_]*$/i.test(nome)) return null;
      const campo = valores.get(nome.toLowerCase());
      if (!campo) pendencias.add(nome);
      campoNativo = campo ? { ...campo, nome } : { nome, rotulo: p.DataField.replaceAll("_", " "), valor: "—", mapeado: false };
      campos.set(nome, campoNativo);
      conteudo = `{{${nome}}}`;
      estilos.push("z-index:1");
    } else if (["TppLabel", "TComboLabel"].includes(classe)) {
      estilos.push("white-space:pre");
      conteudo = escapeHtml(p.Caption);
    } else {
      if (!["TppRegion", "TppPageStyle"].includes(classe)) pendencias.add(classe === "TppSubReport" ? "sub-relatório com múltiplas linhas" : classe);
      return null;
    }
    return { classe, campo: campoNativo, conteudo, tamanho, estilo, esquerda, direita: esquerda + larguraComponente, topo, fim: topo + alturaComponente,
      html: `<div class="conline-componente-nativo" style="${estilos.join(";")}">${conteudo}</div>` };
  }
  const secoes = new Map(), rodape = [];
  for (const faixa of estrutura.filhos) {
    if (faixa.classe === "TraCodeModule" || faixa.classe === "TppGroup") {
      pendencias.add("regras de cálculo ou agrupamento do HeadCargo");
      continue;
    }
    if (!faixa.classe.endsWith("Band") && faixa.classe !== "TppPageStyle") continue;
    if (faixa.props.Visible === false) continue;
    const componentes = faixa.filhos.map(o => componente(o, faixa.classe)).filter(Boolean);
    if (!componentes.length) continue;
    const inicioFaixa = Math.min(...componentes.map(c => c.topo));
    const fimFaixa = Math.max(...componentes.map(c => c.fim));
    const documentoLongo = fimFaixa - inicioFaixa > 175 &&
      componentes.some(c => (c.classe === "TppMemo" || c.classe === "TppRichText") && c.conteudo.length >= 120);
    const rodapeEmFluxo = faixa.classe === "TppFooterBand" && componentes.every(c => c.classe !== "TppImage");
    const textosFormatados = componentes.filter(c => c.classe === "TppRichText");
    const camposEmSobreposicao = new Map();
    const posicionados = componentes.filter(c => {
      if (!c.campo || (!documentoLongo && !textosFormatados.some(t => c.esquerda < t.direita && c.direita > t.esquerda &&
        c.topo < t.fim && c.fim > t.topo))) return true;
      camposEmSobreposicao.set(c.campo.nome, c.campo);
      return false;
    });
    const inicio = Math.min(...posicionados.map(c => c.topo));
    const fim = Math.max(...posicionados.map(c => c.fim));
    if (!documentoLongo && fim - inicio > altura - 24) pendencias.add("paginação de múltiplas páginas");
    // Cartas longas ganham altura pelo conteúdo para que o navegador possa paginar o texto.
    const html = rodapeEmFluxo ? `<div class="conline-detalhes-rodape">${posicionados
      .filter(c => c.conteudo.trim()).sort((a, b) => a.topo - b.topo || a.esquerda - b.esquerda)
      .map(c => `<span>${c.conteudo}</span>`).join("\n")}</div>` : documentoLongo ? `<div class="conline-texto-nativo">${posicionados
      .filter(c => c.conteudo.trim()).sort((a, b) => a.topo - b.topo || a.esquerda - b.esquerda)
      .map(c => {
        if (c.classe === "TppImage") return `<figure>${c.conteudo}</figure>`;
        if (c.classe === "TppLabel" && c.estilo.includes("fsBold") && c.tamanho >= 12) {
          return `<h3>${c.conteudo}</h3>`;
        }
        return `<p>${c.estilo.includes("fsBold") ? `<strong>${c.conteudo}</strong>` : c.conteudo}</p>`;
      }).join("\n")}</div>` : `<div class="conline-faixa-nativa" style="min-height:${fim - inicio + 2}mm">
      <div class="conline-posicoes-nativas" style="top:${-inicio}mm">${posicionados.map(c => c.html).join("\n")}</div>
    </div>`;
    // Textos RTF e campos sobrepostos usam métricas diferentes no visualizador nativo.
    // Os campos dessas áreas são exibidos no mesmo bloco, em cartões de leitura.
    const camposHtml = camposEmSobreposicao.size ? `<dl class="conline-campos">${[...camposEmSobreposicao.values()]
      .map(c => `<div><dt>${escapeHtml(c.rotulo)}</dt><dd>{{${c.nome}}}</dd></div>`).join("")}</dl>` : "";
    if (faixa.classe === "TppFooterBand") {
      rodape.push(html + camposHtml);
      continue;
    }
    const titulo = faixa.classe === "TppSummaryBand" ? "Informações complementares" : "Documento";
    const faixas = secoes.get(titulo) ?? [];
    faixas.push(html + camposHtml);
    secoes.set(titulo, faixas);
  }
  const conteudoPadrao = [...secoes].map(([titulo, faixas]) =>
    `<section class="conline-bloco conline-bloco-nativo"><h2>${titulo}</h2>${faixas.join("\n")}</section>`).join("\n");
  return { conteudoPadrao, rodapePadrao: rodape.join("\n"), imagensNativas,
    camposHeadCargo: [...campos.values()], pendenciasNativas: [...pendencias] };
}
