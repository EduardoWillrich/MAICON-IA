import { abrirSqlite } from "./sqlite.js";
import { nomesDosAgentes } from "../shared/agentesIa.js";

const operacionais = [
  "buscar_tabelas", "listar_colunas", "consultar_dados", "executar_sql", "buscar_processos", "processos_abertos",
  "processos_abertos_cliente", "resumo_processo", "ficha_processo", "rota_processo", "acompanhamentos_processo",
  "taxas_processo", "pendencias", "meu_dia", "prazos", "processos_parados", "projeto_tarefas",
  "monitores_campo", "gatilhos_atividade", "andamento_atividade", "inteligencia_maicon", "atividades_pendentes",
  "divergencias_viagem", "documental_ce", "explicar_itens_carga", "explicar_campo_livre", "consultar_log",
  "resultado_atual", "o_que_mudou", "log_recente", "monitoramentos_alterados", "localizar_processo",
  "fila_setor", "proposta_processo", "painel_ti", "pricing_headcargo",
];
const comuns = ["buscar_tabelas", "listar_colunas", "executar_sql", "consultar_dados", "inteligencia_maicon", "localizar_processo", "resumo_processo", "ficha_processo", "buscar_processos", "processos_abertos", "pendencias", "meu_dia", "andamento_atividade"];
const perfis = {
  operacional: {
    ferramentas: operacionais, foco: "carteira, prazos, embarques, atividades e rota",
    orientacao: "Em embarques e desembarques, indique qual data foi confirmada e identifique previsões. Para pendências operacionais, informe o processo, o bloqueio comprovado e o próximo passo. Quando houver prazo e responsável nos dados, inclua-os.",
  },
  comercial: {
    ferramentas: ["processos_abertos_cliente", "relacionamento_clientes", "proposta_processo", "propostas_periodo", "acompanhamentos_processo", "atividades_pendentes"],
    foco: "clientes, propostas, carteira comercial e relacionamento",
    orientacao: "Identifique cliente, proposta e período. Separe propostas abertas, conversões confirmadas e retornos pendentes. Se houver clientes homônimos, peça a identificação antes de associar dados. Sugira contato apenas quando ele ajudar a avançar uma pendência confirmada.",
  },
  pricing: {
    ferramentas: ["pricing_headcargo", "proposta_processo", "propostas_periodo", "taxas_processo", "divergencias_viagem"],
    foco: "ofertas, validade, taxas, free time, armadores por rota e comparação entre oferta e embarque",
    orientacao: "Compare ofertas na mesma rota, modalidade e base de cobrança. Preserve moeda, validade e unidade e indique taxas ou datas ausentes. Para armadores, separe cobertura histórica e contatos cadastrados de disponibilidade atual.",
  },
  documental: {
    ferramentas: ["documental_ce", "acompanhamentos_processo", "projeto_tarefas", "monitores_campo", "gatilhos_atividade", "explicar_campo_livre", "explicar_itens_carga"],
    foco: "documentos, draft, liberação do CE e requisitos de atividades",
    orientacao: "Relacione cada documento ao processo e à situação consultada. Distinga recebimento, validação e liberação. Quando um documento não aparecer, diga em qual fonte foi consultado antes de concluir se existe uma pendência.",
  },
  financeiro: {
    ferramentas: ["painel_financeiro", "taxas_processo", "comissao_periodo", "proposta_processo", "processos_abertos_cliente"],
    foco: "faturas, custos, recebíveis, pagamentos e conferência antes de faturar",
    orientacao: "Identifique o cliente ou processo, o período e a moeda. Separe valores faturados, em aberto, pagos e vencidos. Só consolide valores compatíveis e indique se o total veio da consulta ou se os dados cobrem apenas parte do período.",
  },
  qualidade: {
    ferramentas: ["buscar_procedimentos", "ler_procedimento"], foco: "procedimentos, padrões de qualidade e tratamento de não conformidades",
    orientacao: "Responda com base nos procedimentos autorizados. Cite título e versão quando confirmados. Se não houver documento consultado, oriente a buscar pelo código, título ou assunto em Maicon Procedimentos.",
  },
};

export function perfilDoAgente(agente) {
  if (!Object.hasOwn(perfis, agente)) return null;
  const perfil = perfis[agente];
  return { nome: nomesDosAgentes[agente], foco: perfil.foco, orientacao: perfil.orientacao,
    ferramentas: new Set(agente === "qualidade" ? perfil.ferramentas : [...comuns, ...perfil.ferramentas]) };
}

export function catalogoDosAgentes() {
  const setoriais = Object.keys(perfis).map(agente => {
    const perfil = perfilDoAgente(agente);
    return { agente, foco: perfil.foco, ferramentas: [...perfil.ferramentas] };
  });
  return [...setoriais, { agente: "catalogo", foco: "estrutura, alterações e chaves estrangeiras do HeadCargo", ferramentas: [] }];
}

const db = abrirSqlite("conversas.sqlite");
db.exec(`CREATE TABLE IF NOT EXISTS execucoes_agentes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agente TEXT NOT NULL,
  fonte TEXT NOT NULL,
  etapa TEXT NOT NULL,
  criado TEXT NOT NULL
)`);

export function registrarEtapaAgente(agente, fonte, etapa) {
  try {
    db.prepare("INSERT INTO execucoes_agentes (agente, fonte, etapa, criado) VALUES (?, ?, ?, ?)")
      .run(agente, fonte, etapa, new Date().toISOString());
    db.prepare("DELETE FROM execucoes_agentes WHERE id <= last_insert_rowid() - 500").run();
  } catch {
    console.warn("Não foi possível registrar a etapa do agente.");
  }
}

export function contagemDosAgentes() {
  return db.prepare("SELECT agente, fonte, COUNT(*) AS total FROM execucoes_agentes WHERE agente <> 'documentos' GROUP BY agente, fonte").all();
}

export function etapasRecentesDosAgentes() {
  return db.prepare("SELECT agente, fonte, etapa, criado FROM execucoes_agentes WHERE agente <> 'documentos' ORDER BY id DESC LIMIT 120").all();
}
