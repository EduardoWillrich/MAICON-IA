import type { RelatorioChat, SecaoRelatorio } from "./pdfRelatorio.ts";

export const coresConline = {
  vermelho: "#ef4138",
  vermelhoEscuro: "#9c251f",
  tinta: "#211f23",
  texto: "#5b5860",
  linha: "#dedbe0",
  fundo: "#f8f7f8",
  destaque: "#fff1ef",
  branco: "#ffffff",
};

export type BlocoImpressao = SecaoRelatorio & { tipo: "campos" | "partes" | "tabela" };

export function organizarDocumento(relatorio: RelatorioChat): BlocoImpressao[] {
  const secoes: BlocoImpressao[] = relatorio.secoes.map(secao => ({
    ...secao, tipo: secao.colunas.length === 2 && secao.colunas[0] === "Campo" && secao.colunas[1] === "Valor"
      ? "campos" : "tabela",
  }));
  if (!/\bshipping instructions?\b/i.test(relatorio.titulo)) return secoes;

  const nomesPartes = new Map([["Exportador", "Shipper"], ["Importador", "Consignee"], ["Notify", "Notify"]]);
  const nomesCarga = new Set(["Produto", "NCM", "Volumes", "Cubagem (m³)", "Peso bruto (kg)", "Peso líquido (kg)"]);
  const partes: string[][] = [];
  const carga: string[][] = [];
  const blocos = secoes.map(secao => {
    if (secao.tipo !== "campos") return secao;
    const linhas = secao.linhas.filter(linha => {
      const [nome, valor] = linha;
      const parte = nomesPartes.get(nome);
      if (parte) partes.push([parte, valor]);
      else if (nomesCarga.has(nome)) carga.push(linha);
      else return true;
      return false;
    });
    return { ...secao, linhas };
  }).filter(secao => secao.linhas.length > 0);
  if (partes.length) {
    partes.sort((a, b) => [...nomesPartes.values()].indexOf(a[0]) - [...nomesPartes.values()].indexOf(b[0]));
    blocos.unshift({ titulo: "Partes do embarque", tipo: "partes", colunas: ["Campo", "Valor"], linhas: partes });
  }
  if (carga.length) {
    const indice = blocos.findIndex(bloco => bloco.tipo === "tabela");
    blocos.splice(indice < 0 ? blocos.length : indice, 0, {
      titulo: "Volumes e carga", tipo: "campos", colunas: ["Campo", "Valor"], linhas: carga,
    });
  }
  return blocos;
}
