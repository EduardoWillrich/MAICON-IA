import type { RelatorioChat, SecaoRelatorio } from "./pdfRelatorio";
import marcaConline from "./assets/conline-logo-impressao.png?inline";
import { coresConline, organizarDocumento, type BlocoImpressao } from "./documentoImpressao";

export type ModeloImpressaoDados = {
  numero: string;
  variante: string;
  descricao: string;
  emitido: string;
  arquivo: string;
  modelo: string;
  relatorio: RelatorioChat;
  editar: boolean;
  exemplo?: boolean;
  camposHeadCargo?: { nome: string; rotulo: string; valor: string; mapeado?: boolean }[];
  template?: string;
  modelosNativos?: { id: string; nome: string }[];
  conteudoPadrao?: string;
  rodapePadrao?: string;
  tituloDocumento?: string;
  imagensNativas?: string[];
  pendenciasNativas?: string[];
  layout: { html: string | null; versao: number };
};

export type SugestaoImpressao = { html: string; explicacao: string; campos: string[]; select: string; teste?: TesteSelectImpressao; avisoConsulta?: string };
export type ModoAssistentePdf = "montar" | "ajustar";
export type TesteSelectImpressao = { select: string; linha: Record<string, string | number | boolean | null> };

export function padraoModeloImpressao(dados: ModeloImpressaoDados) {
  return `<header class="conline-cabecalho">
  <div class="conline-documento">
    <h1>{{titulo}}</h1>
    <p class="conline-metadados">{{processo}} · {{modalidade}} · {{variante}}</p>
  </div>
  {{logo_conline}}
</header>
<main class="conline-secoes">${dados.conteudoPadrao ?? "{{secoes}}"}</main>
<footer class="conline-rodape">${dados.rodapePadrao ?? ""}Emitido em {{emissao}}</footer>`;
}

const tags = new Set(("ADDRESS ARTICLE ASIDE B BLOCKQUOTE BR CAPTION CODE COL COLGROUP DD DIV DL DT EM FIGCAPTION FIGURE FONT FOOTER H1 H2 H3 H4 H5 H6 HEADER HR I IMG LABEL MAIN MARK OL P PRE S SECTION SMALL SPAN STRONG STYLE SUB SUP TABLE TBODY TD TFOOT TH THEAD TR U UL LI A").split(" "));
const remover = new Set(("SCRIPT IFRAME OBJECT EMBED TEMPLATE NOSCRIPT SVG MATH LINK META BASE FORM INPUT BUTTON SELECT OPTION TEXTAREA TITLE AUDIO VIDEO SOURCE").split(" "));
const atributos = new Set(("alt class id style colspan rowspan span width height align valign title dir lang scope start border cellpadding cellspacing bgcolor color face size").split(" "));
const blocos = ["identificacao", "rota_e_carga", "dados_do_embarque", "portos_de_transbordo", "conteineres", "equipamentos_fcl", "acompanhamentos"];
const token = /\{\{\s*([a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*)\s*\}\}/gi;
const chave = (texto: string) => texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
const escapar = (texto: string) => texto.replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c] ?? c));

function tabela(secao: SecaoRelatorio) {
  return `<section class="conline-bloco"><h2>${escapar(secao.titulo)}</h2><table><thead><tr>${secao.colunas.map(t => `<th>${escapar(t)}</th>`).join("")}</tr></thead>
  <tbody>${secao.linhas.map(l => `<tr>${l.map(v => `<td>${escapar(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></section>`;
}

function blocoImpressao(bloco: BlocoImpressao) {
  if (bloco.tipo === "tabela") return tabela(bloco);
  const classe = bloco.tipo === "partes" ? " conline-partes" : "";
  return `<section class="conline-bloco conline-bloco-campos"><h2>${escapar(bloco.titulo)}</h2>
  <dl class="conline-campos${classe}">${bloco.linhas.map(([rotulo, valor]) =>
    `<div><dt>${escapar(rotulo)}</dt><dd>${escapar(valor)}</dd></div>`).join("")}</dl></section>`;
}

function variaveis(dados: ModeloImpressaoDados) {
  const textos = new Map([
    ["titulo", dados.tituloDocumento ?? dados.relatorio.titulo], ["processo", dados.numero], ["modalidade", dados.descricao],
    ["variante", dados.variante], ["emissao", dados.emitido],
  ]);
  const tabelas = new Map(blocos.map(b => [`tabela_${b}`, ""]));
  tabelas.set("logo_conline", `<img class="conline-logo" src="${marcaConline}" alt="Conline">`);
  for (const [indice, imagem] of (dados.imagensNativas ?? []).entries()) {
    if (/^data:image\/(?:png|jpeg);base64,[a-z0-9+/=]+$/i.test(imagem)) {
      tabelas.set(`imagem_nativa_${indice}`, `<img src="${imagem}" alt="">`);
    }
  }
  tabelas.set("secoes", organizarDocumento(dados.relatorio).map(blocoImpressao).join(""));
  for (const secao of dados.relatorio.secoes) {
    tabelas.set(`tabela_${chave(secao.titulo)}`, tabela(secao));
    if (secao.colunas[0] !== "Campo" || secao.colunas[1] !== "Valor") continue;
    for (const [nome, valor] of secao.linhas) textos.set(chave(nome), valor);
  }
  for (const campo of dados.camposHeadCargo ?? []) textos.set(campo.nome.toLowerCase(), campo.valor);
  return { textos, tabelas };
}

export function camposDoLayout(dados: ModeloImpressaoDados) {
  const { textos, tabelas } = variaveis(dados);
  return {
    headCargo: dados.camposHeadCargo ?? [],
    layout: [...textos].filter(([nome]) => !nome.includes(".")).map(([nome, valor]) => ({ nome, valor })),
    tabelas: [...tabelas.keys()],
  };
}

const politicaImpressao = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">`;

function sanitizarHtmlImpressao(html: string) {
  const conteudo = document.createElement("template");
  conteudo.innerHTML = html;
  for (const elemento of Array.from(conteudo.content.querySelectorAll("*")).reverse()) {
    if (remover.has(elemento.tagName) || elemento.namespaceURI !== "http://www.w3.org/1999/xhtml") {
      elemento.remove();
      continue;
    }
    if (!tags.has(elemento.tagName)) {
      elemento.replaceWith(...elemento.childNodes);
      continue;
    }
    for (const a of [...elemento.attributes]) {
      if (atributos.has(a.name)) continue;
      if (elemento.tagName === "IMG" && a.name === "src" &&
        /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(a.value)) continue;
      elemento.removeAttribute(a.name);
    }
  }
  return conteudo;
}

export function exportarHtmlImpressao(html: string) {
  return `<!doctype html><meta charset="utf-8">${politicaImpressao}\n${sanitizarHtmlImpressao(html).innerHTML}`;
}

export function montarSugestaoMaicon(html: string, dados: ModeloImpressaoDados) {
  const proposta = sanitizarHtmlImpressao(html);
  const principal = proposta.content.querySelector("main");
  for (const estilo of proposta.content.querySelectorAll("style")) estilo.remove();
  if (!principal) {
    for (const item of Array.from(proposta.content.children)) {
      if (item.matches("header, footer")) item.remove();
    }
  }
  for (const item of Array.from((principal ?? proposta.content).children)) {
    if (item.matches("section")) item.classList.add("conline-bloco");
  }
  return padraoModeloImpressao({ ...dados, conteudoPadrao: principal?.innerHTML ?? proposta.innerHTML });
}

export function prepararHtmlImpressao(html: string, dados: ModeloImpressaoDados) {
  const { textos, tabelas } = variaveis(dados);
  const conteudo = sanitizarHtmlImpressao(html);
  const arvore = document.createTreeWalker(conteudo.content, NodeFilter.SHOW_TEXT);
  const nos: Text[] = [];
  for (let no = arvore.nextNode(); no; no = arvore.nextNode()) {
    if (no.parentElement?.tagName !== "STYLE") nos.push(no as Text);
  }
  const desconhecidos = new Set<string>();
  const camposUsados = new Set<string>();
  for (const no of nos) {
    const original = no.data;
    if (!original.includes("{{")) continue;
    const trecho = document.createElement("template");
    trecho.innerHTML = escapar(original).replace(token, (marca, nome: string) => {
      const campo = nome.toLowerCase();
      if (tabelas.has(campo)) return tabelas.get(campo) ?? "";
      if (textos.has(campo)) {
        camposUsados.add(campo);
        return escapar(textos.get(campo) ?? "");
      }
      desconhecidos.add(campo);
      return marca;
    });
    no.replaceWith(trecho.content);
  }
  return {
    desconhecidos: [...desconhecidos],
    camposUsados: [...camposUsados],
    documento: `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
    ${politicaImpressao}
    <title>${escapar(dados.arquivo.replace(/\.pdf$/i, ""))}</title>
    <style>
      :root { --conline-vermelho: ${coresConline.vermelho}; --conline-escuro: ${coresConline.vermelhoEscuro};
        --conline-tinta: ${coresConline.tinta}; --conline-linha: ${coresConline.linha};
        --conline-fundo: ${coresConline.fundo}; --conline-destaque: ${coresConline.destaque}; }
      @page { size: A4; margin: 12mm; }
      body { margin: 16px; font: 10pt/1.4 Arial, sans-serif; color: var(--conline-tinta); overflow-wrap: anywhere; }
      img { max-width: 100%; } h2 { font-size: 11pt; margin: 1em 0 .4em; break-after: avoid; }
      table { width: 100%; border-collapse: collapse; }
      thead { display: table-header-group; }
      th, td { text-align: left; vertical-align: top; border-bottom: 1px solid var(--conline-linha); padding: 5px 8px; white-space: pre-wrap; }
      th { background: var(--conline-destaque); color: var(--conline-escuro); }
      tbody tr:nth-child(even) { background: var(--conline-fundo); }
      tr { break-inside: avoid; }
      .conline-cabecalho { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px;
        border-bottom: 1px solid var(--conline-linha); padding: 8px 0 12px; margin-bottom: 12px; break-inside: avoid; }
      .conline-cabecalho h1 { margin: 9px 0 5px; font-size: 22pt; line-height: 1.1; }
      .conline-documento::before { content: ""; display: block; width: 29pt; height: 3pt; border-radius: 2pt; background: var(--conline-vermelho); }
      .conline-logo { display: block; flex: 0 0 auto; width: 91pt; max-width: 27%; height: auto; }
      .conline-metadados { display: inline-block; margin: 0; padding: 3px 8px; border-radius: 6px;
        color: var(--conline-escuro); background: var(--conline-destaque); font-size: 9pt; }
      .conline-bloco { border: 1px solid var(--conline-linha); border-radius: 9px; padding: 7px; margin-bottom: 9px; }
      .conline-bloco h2 { margin: 0 0 6px; border-radius: 5px; padding: 4px 8px;
        background: var(--conline-tinta); color: white; font-size: 10pt; }
      .conline-campos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; margin: 0; }
      .conline-campos.conline-partes { grid-template-columns: repeat(auto-fit,minmax(min(100%, 135px),1fr)); }
      .conline-campos div { background: var(--conline-fundo); border-radius: 5px; padding: 4px 8px; break-inside: avoid; }
      .conline-campos:not(.conline-partes) div { display: grid; grid-template-columns: minmax(0, 42%) minmax(0, 1fr); gap: 4px; }
      .conline-campos dt { color: var(--conline-escuro); font-size: 8pt; font-weight: bold; }
      .conline-campos dd { margin: 0; white-space: pre-wrap; }
      .conline-rodape { border-top: 1px solid var(--conline-linha); padding-top: 7px; color: ${coresConline.texto}; font-size: 8pt; }
      .conline-faixa-nativa { position: relative; break-inside: avoid; }
      .conline-faixa-nativa + .conline-faixa-nativa { margin-top: 4px; }
      .conline-bloco-nativo .conline-campos { margin: 4px 0; }
      .conline-texto-nativo { padding: 4px 8px; }
      .conline-texto-nativo p { margin: 0 0 .7em; white-space: pre-wrap; orphans: 3; widows: 3; }
      .conline-texto-nativo h3 { margin: .15em 0 .8em; font-size: 12pt; break-after: avoid; }
      .conline-texto-nativo figure { margin: .7em 0; break-inside: avoid; }
      .conline-texto-nativo figure img { max-height: 60mm; width: auto; object-fit: contain; }
      .conline-detalhes-rodape { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-bottom: 4px; white-space: pre-wrap; }
      @media screen { .conline-quebra-pagina { margin: 14px 0; border-bottom: 1px dashed var(--conline-linha); } }
      .conline-posicoes-nativas { position: relative; }
      .conline-componente-nativo { position: absolute; box-sizing: border-box; white-space: pre-wrap; line-height: 1.2; }
      .conline-componente-nativo img { display: block; width: 100%; height: 100%; object-fit: contain; }
    </style></head><body>${conteudo.innerHTML}
    <style media="print">
      /* Reserve the printed margins without the browser's title, URL, date or page number. */
      @page {
        @top-left { content: ""; }
        @top-center { content: ""; }
        @top-right { content: ""; }
        @bottom-left { content: ""; }
        @bottom-center { content: ""; }
        @bottom-right { content: ""; }
      }
      body { margin: 0; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      .conline-bloco-campos { break-inside: avoid; }
      .conline-quebra-pagina { break-after: page; height: 1px; }
      .conline-quebra-pagina:last-child { display: none; }
      .conline-bloco-nativo { box-decoration-break: clone; }
      .conline-secoes:has(.conline-bloco-nativo) + .conline-rodape { break-before: avoid; break-inside: avoid; }
    </style></body></html>`,
  };
}
