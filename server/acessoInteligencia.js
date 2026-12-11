const mapa = ["mapa", "mapa_ais"];
const comerciais = ["fontes", "oferta_embarque", "transportadoras", "armadores_rota"];
const operacional = [
  "fontes", ...mapa, "devolucoes", "simulador", "documentos", "vgm_lacre", "peso_aereo",
  "itens_carga", "gargalos", "transportadoras", "armadores_rota", "plantao", "janelas", "relatorio",
];
const porSetor = {
  geral: [...mapa, "documentos"],
  qualidade: [],
  operacional,
  documental: ["fontes", "documentos", "vgm_lacre", "itens_carga", "plantao", "janelas"],
  inside: comerciais,
  comercial: comerciais,
  pricing: comerciais,
  financeiro: ["custos", "fontes"],
  gerencia: [...operacional, "custos", "oferta_embarque"],
  ti: ["gargalos"],
  atividades: ["gargalos", "plantao"],
};

export function acoesPadraoDaInteligencia(acesso, setor) {
  if (acesso.papel === "admin") return porSetor.gerencia;
  return Object.hasOwn(porSetor, setor) ? porSetor[setor] : porSetor.geral;
}

export function ajustesDaInteligencia(valor) {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) return {};
  return Object.fromEntries(porSetor.gerencia.flatMap(acao =>
    Object.hasOwn(valor, acao) && typeof valor[acao] === "boolean" ? [[acao, valor[acao]]] : []));
}

export function acoesDaInteligencia(acesso, setor) {
  if (acesso?.removida || !acesso?.verInteligencia || (setor === "qualidade" && acesso.papel !== "admin")) return [];
  const padrao = acoesPadraoDaInteligencia(acesso, setor);
  const ajustes = acesso.adminFixo ? {} : ajustesDaInteligencia(acesso.ajustesInteligencia);
  const acoes = new Set(padrao);
  for (const [acao, habilitada] of Object.entries(ajustes)) {
    if (habilitada) acoes.add(acao);
    else acoes.delete(acao);
  }
  if (!acesso.fazerRelatorio) acoes.delete("relatorio");
  if (acoes.has("mapa")) {
    acoes.add("mapa_carteira");
    acoes.add("mapa_rotas_destino");
  }
  else acoes.delete("mapa_ais");
  return [...acoes];
}
