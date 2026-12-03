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
  operacional: { ferramentas: operacionais, foco: "carteira, prazos, embarques, atividades e rota" },
  comercial: { ferramentas: ["processos_abertos_cliente", "relacionamento_clientes", "proposta_processo", "propostas_periodo", "acompanhamentos_processo", "atividades_pendentes"], foco: "clientes, propostas, carteira comercial e relacionamento" },
  pricing: { ferramentas: ["pricing_headcargo", "proposta_processo", "propostas_periodo", "taxas_processo", "divergencias_viagem"], foco: "ofertas, validade, taxas, free time e comparação entre oferta e embarque" },
  documental: { ferramentas: ["documental_ce", "acompanhamentos_processo", "projeto_tarefas", "monitores_campo", "gatilhos_atividade", "explicar_campo_livre", "explicar_itens_carga"], foco: "documentos, draft, liberação do CE e requisitos de atividades" },
  financeiro: { ferramentas: ["painel_financeiro", "taxas_processo", "comissao_periodo", "proposta_processo", "processos_abertos_cliente"], foco: "faturas, custos, recebíveis, pagamentos e conferência antes de faturar" },
  qualidade: { ferramentas: ["buscar_procedimentos", "ler_procedimento"], foco: "procedimentos, padrões de qualidade e tratamento de não conformidades" },
};

export function perfilDoAgente(agente) {
  if (!Object.hasOwn(perfis, agente)) return null;
  const perfil = perfis[agente];
  return { nome: nomesDosAgentes[agente], foco: perfil.foco, ferramentas: new Set(agente === "qualidade" ? perfil.ferramentas : [...comuns, ...perfil.ferramentas]) };
}

export function catalogoDosAgentes() {
  return Object.keys(perfis).map(agente => {
    const perfil = perfilDoAgente(agente);
    return { agente, foco: perfil.foco, ferramentas: [...perfil.ferramentas] };
  });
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

export function etapasRecentesDosAgentes() {
  return db.prepare("SELECT agente, fonte, etapa, criado FROM execucoes_agentes WHERE agente <> 'documentos' ORDER BY id DESC LIMIT 120").all();
}
