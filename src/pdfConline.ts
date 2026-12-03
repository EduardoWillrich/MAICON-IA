import type { PDFPage, PDFFont, RGB } from "pdf-lib";
import { coresConline, organizarDocumento, type BlocoImpressao } from "./documentoImpressao.ts";
import type { RelatorioChat } from "./pdfRelatorio.ts";

export type ImpressaoProcesso = { numero: string; variante: string; emitido: string; descricao?: string };

const larguraA4 = 595.28;
const alturaA4 = 841.89;
const margem = 34;
const limiteRodape = 47;
const intervalo = 7;
const tamanhoTexto = 9.5;
const alturaLinha = 12;
const maxLinhasPorCelula = 24;

type Celula = { rotulos?: string[]; linhas: string[] };

function limparTexto(valor: string, caracteres: Set<number>) {
  return Array.from(valor.replace(/\t/g, " "), c => {
    if (/^[\r\n]$/.test(c) || caracteres.has(c.codePointAt(0)!)) return c;
    return "?";
  }).join("");
}

function linhasDe(texto: string, fonte: PDFFont, tamanho: number, largura: number) {
  return texto.split(/\r\n|\n|\r/).flatMap(paragrafo => {
    const linhas: string[] = [];
    let atual = "";
    for (const palavra of paragrafo.trim().split(/\s+/)) {
      const tentativa = atual ? atual + " " + palavra : palavra;
      if (fonte.widthOfTextAtSize(tentativa, tamanho) <= largura) { atual = tentativa; continue; }
      if (atual) linhas.push(atual);
      atual = "";
      for (const letra of palavra) {
        if (atual && fonte.widthOfTextAtSize(atual + letra, tamanho) > largura) {
          linhas.push(atual);
          atual = "";
        }
        atual += letra;
      }
    }
    linhas.push(atual);
    return linhas;
  });
}

function caixa(pagina: PDFPage, x: number, topo: number, largura: number, altura: number, raio: number, fundo: RGB, borda?: RGB) {
  pagina.drawSvgPath(
    `M ${raio} 0 H ${largura - raio} Q ${largura} 0 ${largura} ${raio}
     V ${altura - raio} Q ${largura} ${altura} ${largura - raio} ${altura}
     H ${raio} Q 0 ${altura} 0 ${altura - raio} V ${raio} Q 0 0 ${raio} 0 Z`,
    { x, y: topo, color: fundo, ...(borda ? { borderColor: borda, borderWidth: 0.65 } : {}) },
  );
}

async function logoConline() {
  const url = new URL("./assets/conline-logo-impressao.png", import.meta.url);
  if (url.protocol === "file:") {
    const { readFile } = await import("node:fs/promises");
    return readFile(url);
  }
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error("Não foi possível carregar a logo da Conline.");
  return new Uint8Array(await resposta.arrayBuffer());
}

export async function bytesDoPdfConline(relatorio: RelatorioChat, impressao: ImpressaoProcesso) {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const cor = (nome: keyof typeof coresConline) => {
    const n = parseInt(coresConline[nome].slice(1), 16);
    return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  };
  const doc = await PDFDocument.create();
  const fonte = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(await logoConline());
  const caracteres = new Set(fonte.getCharacterSet());
  const blocos = organizarDocumento(relatorio);
  const paisagem = blocos.some(bloco => bloco.tipo === "tabela" && bloco.colunas.length > 5);
  const largura = paisagem ? alturaA4 : larguraA4;
  const altura = paisagem ? larguraA4 : alturaA4;
  const util = largura - margem * 2;
  const texto = (v: string) => limparTexto(v, caracteres);
  const cortar = (v: string, f: PDFFont, s: number, w: number) => linhasDe(texto(v), f, s, w);
  const separador = (p: PDFPage, y: number, x0 = margem, x1 = largura - margem) => {
    p.drawLine({ start: { x: x0, y }, end: { x: x1, y }, thickness: 0.65, color: cor("linha") });
  };
  const titulo = texto(relatorio.titulo || "Documento de embarque");
  const numero = texto(impressao.numero);
  let pagina: PDFPage;
  let y: number;

  function novaPagina() {
    const primeira = doc.getPageCount() === 0;
    pagina = doc.addPage([largura, altura]);
    const topo = altura - (primeira ? 37 : 29);
    const marca = logo.scaleToFit(primeira ? 91 : 58, primeira ? 48 : 31);
    pagina.drawImage(logo, { ...marca, x: largura - margem - marca.width, y: topo - marca.height });
    caixa(pagina, margem, topo, 29, 3, 1.5, cor("vermelho"));
    const tituloTamanho = primeira ? 23 : 13;
    const titulos = cortar(titulo, negrito, tituloTamanho, util - marca.width - 17);
    let cursor = topo - (primeira ? 32 : 19);
    for (const linha of titulos) {
      pagina.drawText(linha, { x: margem, y: cursor, size: tituloTamanho, font: negrito, color: cor("tinta") });
      cursor -= tituloTamanho + 3;
    }
    const metadados = [numero, texto(impressao.descricao || ""), texto(impressao.variante)].filter(Boolean).join("  ·  ");
    const meta = cortar(metadados, fonte, 9, util - marca.width - 27);
    const alturaMeta = meta.length * 11 + 10;
    const metaLargura = Math.max(...meta.map(v => fonte.widthOfTextAtSize(v, 9))) + 18;
    caixa(pagina, margem, cursor + 6, metaLargura, alturaMeta, 6, cor("destaque"));
    meta.forEach((linha, i) => {
      pagina.drawText(linha, { x: margem + 9, y: cursor - 8 - i * 11, size: 9, font: fonte, color: cor("vermelhoEscuro") });
    });
    const limite = Math.min(topo - marca.height, cursor + 6 - alturaMeta) - 8;
    separador(pagina, limite);
    y = limite - 8;
  }

  function desenharBloco(bloco: BlocoImpressao) {
    const tabela = bloco.tipo === "tabela";
    const colunas = tabela ? bloco.colunas.length : bloco.tipo === "partes" ? Math.min(3, bloco.linhas.length) : 2;
    if (!colunas) return;
    const interna = util - intervalo * 2;
    const larguraCelula = interna / colunas;
    const rotulosEmLinha = bloco.tipo === "campos";
    const larguraRotulo = larguraCelula * 0.42;
    const rotulos = tabela ? bloco.colunas.map(valor => cortar(valor, negrito, 8.5, larguraCelula - 14)) : [];
    const tamanhoCabeca = tabela ? Math.max(...rotulos.map(linha => linha.length)) * 10 + 7 : 0;
    const tamanhoTitulo = 30;
    const fimBloco = 6;
    const linhas: Celula[][] = [];
    if (tabela) {
      for (const registro of bloco.linhas) {
        linhas.push(bloco.colunas.map((_, i) => ({ linhas: cortar(registro[i] ?? "—", fonte, tamanhoTexto, larguraCelula - 14) })));
      }
    } else {
      for (let i = 0; i < bloco.linhas.length; i += colunas) {
        linhas.push(bloco.linhas.slice(i, i + colunas).map(([rotulo, valor]) => ({
          rotulos: cortar(rotulo, negrito, 8, (rotulosEmLinha ? larguraRotulo : larguraCelula) - 14),
          linhas: cortar(valor, fonte, tamanhoTexto, larguraCelula - 14 - (rotulosEmLinha ? larguraRotulo : 0)),
        })));
      }
    }
    const partes = linhas.flatMap(celulas => {
      const total = Math.max(...celulas.map(c => c.linhas.length));
      return Array.from({ length: Math.ceil(total / maxLinhasPorCelula) }, (_, i) =>
        celulas.map(c => ({ rotulos: i === 0 ? c.rotulos : undefined, linhas: c.linhas.slice(i * maxLinhasPorCelula, (i + 1) * maxLinhasPorCelula) })));
    });
    const alturaDe = (celulas: Celula[]) => Math.max(...celulas.map(c => {
      const rotulos = c.rotulos?.length ?? 0;
      return (rotulosEmLinha ? Math.max(c.linhas.length, rotulos) : c.linhas.length + rotulos) * alturaLinha;
    })) + (rotulosEmLinha || tabela ? 7 : 10);
    let inicio = 0;
    while (inicio < partes.length) {
      if (y - tamanhoTitulo - tamanhoCabeca - alturaDe(partes[inicio]) - fimBloco < limiteRodape) novaPagina();
      let final = inicio;
      let consumo = tamanhoTitulo + tamanhoCabeca + fimBloco;
      while (final < partes.length && y - consumo - alturaDe(partes[final]) >= limiteRodape) {
        consumo += alturaDe(partes[final++]);
      }
      caixa(pagina, margem, y, util, consumo, 9, cor("branco"), cor("linha"));
      caixa(pagina, margem + intervalo, y - intervalo, interna, 19, 5, cor("tinta"));
      pagina.drawText(texto(bloco.titulo), { x: margem + 16, y: y - 20, size: 10, font: negrito, color: cor("branco") });
      let cursor = y - tamanhoTitulo;
      if (tabela) {
        caixa(pagina, margem + intervalo, cursor, interna, tamanhoCabeca, 4, cor("destaque"));
        rotulos.forEach((coluna, i) => coluna.forEach((linha, j) => pagina.drawText(linha, {
          x: margem + intervalo + i * larguraCelula + 7, y: cursor - 11 - j * 10,
          size: 8.5, font: negrito, color: cor("vermelhoEscuro"),
        })));
        cursor -= tamanhoCabeca;
      }
      for (let i = inicio; i < final; i++) {
        const celulas = partes[i];
        const alturaAtual = alturaDe(celulas);
        if (i % 2 === 1) caixa(pagina, margem + intervalo, cursor, interna, alturaAtual, 4, cor("fundo"));
        celulas.forEach(({ rotulos, linhas }, j) => {
          const x = margem + intervalo + j * larguraCelula + 7;
          const base = cursor - 12;
          rotulos?.forEach((rotulo, n) => pagina.drawText(rotulo, {
            x, y: base - n * alturaLinha, size: 8, font: negrito, color: cor("vermelhoEscuro"),
          }));
          const xValor = x + (rotulosEmLinha ? larguraRotulo : 0);
          const yValor = base - (rotulosEmLinha ? 0 : (rotulos?.length ?? 0) * alturaLinha);
          linhas.forEach((linha, n) => pagina.drawText(linha, {
            x: xValor, y: yValor - n * alturaLinha, size: tamanhoTexto, font: fonte, color: cor("tinta"),
          }));
        });
        cursor -= alturaAtual;
        if (i < final - 1) separador(pagina, cursor, margem + intervalo, largura - margem - intervalo);
      }
      y -= consumo + 6;
      inicio = final;
    }
  }

  novaPagina();
  blocos.forEach(desenharBloco);
  const paginas = doc.getPages();
  paginas.forEach((p, i) => {
    separador(p, 33);
    const paginaTexto = `${i + 1} / ${paginas.length}`;
    p.drawText(texto(`Emitido em ${impressao.emitido}`), { x: margem, y: 18, font: fonte, size: 8, color: cor("texto") });
    p.drawText(paginaTexto, {
      x: largura - margem - negrito.widthOfTextAtSize(paginaTexto, 8), y: 18, font: negrito, size: 8, color: cor("vermelhoEscuro"),
    });
  });
  doc.setTitle(titulo);
  doc.setCreator("Maicon · Modelos de impressão");
  return doc.save();
}
