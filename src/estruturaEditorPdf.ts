export const blocosEditorPdf = {
  titulo: { rotulo: "Título", html: "<h2>Título da seção</h2>" },
  paragrafo: { rotulo: "Parágrafo", html: "<p>Escreva seu texto aqui.</p>" },
  secao: { rotulo: "Seção Maicon", html: '<section class="conline-bloco"><h2>Nova seção</h2><p>Escreva seu texto aqui.</p></section>' },
  tabela: { rotulo: "Tabela", html: '<section class="conline-bloco"><h2>Dados</h2><table><thead><tr><th>Descrição</th><th>Valor</th></tr></thead><tbody><tr><td>Item</td><td>Valor</td></tr></tbody></table></section>' },
  quebra: { rotulo: "Quebra de página", html: '<div class="conline-quebra-pagina"></div>' },
};

function abrirEstrutura(html: string) {
  const fragmento = document.createElement("template");
  fragmento.innerHTML = html;
  const raiz = fragmento.content.querySelector("main") ?? fragmento.content;
  const blocos = [...raiz.childNodes].filter(no => no.nodeType === Node.TEXT_NODE
    ? Boolean(no.textContent?.trim())
    : no instanceof Element && !no.matches("header, footer, style, script, meta, link, title"));
  return { fragmento, raiz, blocos };
}

function textosEditaveis(no: Node) {
  if (no.nodeType === Node.TEXT_NODE) return [];
  const elemento = no as Element;
  const elementos = elemento.matches("p,h1,h2,h3,h4") ? [elemento] : [...elemento.querySelectorAll(
    ":scope > :is(h1,h2,h3,h4,p), :scope > :is(thead,tbody,tfoot) > tr > :is(th,td), :scope > table > :is(thead,tbody,tfoot) > tr > :is(th,td)",
  )];
  return elementos.filter(alvo => !alvo.childElementCount);
}

export function listarBlocosPdf(html: string) {
  return abrirEstrutura(html).blocos.map(no => {
    const elemento = no instanceof Element ? no : null;
    const alvos = textosEditaveis(no);
    const texto = alvos[0]?.textContent ?? no.textContent ?? "";
    const rotulo = elemento?.classList.contains("conline-quebra-pagina") ? "Quebra de página"
      : (elemento?.matches("table") || elemento?.querySelector("table")) ? "Tabela"
      : elemento?.matches("h1,h2,h3,h4") ? "Título" : elemento?.matches("p") ? "Parágrafo"
      : elemento?.matches("section") ? "Seção" : elemento ? "Bloco HTML" : "Conteúdo dinâmico";
    return { rotulo, resumo: texto.replace(/\s+/g, " ").trim().slice(0, 90), textos: alvos.map(alvo => ({
      rotulo: alvo.tagName === "TH" ? "Cabeçalho da coluna" : alvo.tagName === "TD" ? "Célula" : alvo.tagName === "P" ? "Parágrafo" : "Título",
      valor: alvo.textContent ?? "",
    })) };
  });
}

type AcaoBloco = { tipo: "adicionar"; html: string }
  | { tipo: "mover"; indice: number; direcao: -1 | 1 }
  | { tipo: "remover"; indice: number }
  | { tipo: "editar"; indice: number; campo: number; texto: string };

export function alterarBlocosPdf(html: string, acao: AcaoBloco) {
  const { fragmento, raiz, blocos } = abrirEstrutura(html);
  if (acao.tipo === "adicionar") {
    const novo = document.createElement("template");
    novo.innerHTML = acao.html;
    const ultimo = blocos.at(-1);
    const destino = ultimo ? ultimo.nextSibling : Array.from(raiz.children).find(no => no.tagName === "FOOTER") ?? null;
    raiz.insertBefore(novo.content, destino);
  } else {
    const atual = blocos[acao.indice];
    if (!atual) return html;
    if (acao.tipo === "mover") {
      const vizinho = blocos[acao.indice + acao.direcao];
      if (!vizinho) return html;
      raiz.insertBefore(acao.direcao < 0 ? atual : vizinho, acao.direcao < 0 ? vizinho : atual);
    } else if (acao.tipo === "remover") raiz.removeChild(atual);
    else {
      const alvo = textosEditaveis(atual)[acao.campo];
      if (!alvo) return html;
      alvo.textContent = acao.texto;
    }
  }
  return fragmento.innerHTML;
}
