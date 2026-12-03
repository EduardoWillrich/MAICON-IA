export const SETORES_PROCESSOS = ["geral", "inside", "comercial", "pricing", "operacional", "documental", "financeiro", "qualidade", "gerencia", "ti", "atividades"];

export function limitarProcessos(acesso, setor) {
  if (acesso?.papel === "admin") return false;
  if (acesso?.escopoProcessos === "vinculados") return true;
  if (acesso?.escopoProcessos === "amplo") return false;
  return setor !== "gerencia";
}

export function vinculoDoProcesso(alias) {
  return `(${alias}.IdVendedor = @pessoa
    OR EXISTS (SELECT 1 FROM mov_Projeto_Atividade_Responsavel R WHERE R.IdProjeto_Atividade = ${alias}.IdProjeto_Atividade AND R.IdResponsavel = @pessoa)
    OR EXISTS (SELECT 1 FROM mov_Atividade A WHERE A.IdProjeto_Atividade = ${alias}.IdProjeto_Atividade AND A.IdResponsavel = @pessoa))`;
}

export const BOT_ATIVIDADES = new Set([
  "comando_bot", "tarefa_bot", "rotina_bot", "painel_excecoes", "regras_bot", "aprendizado_bot",
]);

export function atividadeComAcao(nome, args) {
  return nome === "andamento_atividade" && Boolean(args?.concluir || args?.restaurar || args?.botao);
}

export const PROCESSOS_CHAT = new Set([
  "buscar_processos", "processos_abertos", "processos_abertos_cliente", "resumo_processo",
  "ficha_processo", "rota_processo", "acompanhamentos_processo", "taxas_processo",
  "proposta_processo", "explicar_itens_carga", "meu_dia", "pendencias", "prazos", "processos_parados",
  "projeto_tarefas", "monitores_campo", "gatilhos_atividade", "andamento_atividade",
  "lembrar_preferencia", "esquecer_preferencia", "inteligencia_maicon",
  "pricing_headcargo",
]);
