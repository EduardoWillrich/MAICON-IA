import { createHash } from "node:crypto";
import { abrirSqlite } from "./sqlite.js";
import { esquecerUsuario, lembrarUsuario, listarPreferencias } from "./aprendizado.js";
import { chamadosDoGmail, emailsParaMeuDia, houveRespostaGmail, lerThreadPessoal } from "./pessoalGmail.js";

const db = abrirSqlite("conversas.sqlite");
db.exec(`CREATE TABLE IF NOT EXISTS tarefas_pessoais (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  titulo TEXT NOT NULL,
  prazo TEXT,
  concluida INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS tarefas_pessoais_prazo ON tarefas_pessoais (email, concluida, prazo);
CREATE TABLE IF NOT EXISTS acompanhamentos_pessoais (
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, titulo TEXT NOT NULL,
  mensagem TEXT NOT NULL, thread TEXT NOT NULL, depois_de INTEGER NOT NULL, prazo TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'aguardando', atualizado TEXT NOT NULL DEFAULT '', visto INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS acompanhamentos_pessoais_estado ON acompanhamentos_pessoais (estado, prazo);
CREATE TABLE IF NOT EXISTS rotinas_pessoais (
  id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL, titulo TEXT NOT NULL, tipo TEXT NOT NULL,
  dias TEXT NOT NULL, hora TEXT NOT NULL, ativa INTEGER NOT NULL DEFAULT 1,
  desde TEXT NOT NULL, ultima TEXT NOT NULL DEFAULT '', resultado TEXT, visto INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS rotinas_pessoais_ativas ON rotinas_pessoais (ativa, email);`);

const colunas = new Set(db.prepare("PRAGMA table_info(tarefas_pessoais)").all().map(item => item.name));
for (const coluna of ["conversa_id", "email_id", "processo", "chamado"]) {
  if (!colunas.has(coluna)) db.exec(`ALTER TABLE tarefas_pessoais ADD COLUMN ${coluna} TEXT`);
}
if (!db.prepare("PRAGMA table_info(acompanhamentos_pessoais)").all().some(item => item.name === "destinatarios")) {
  db.exec("ALTER TABLE acompanhamentos_pessoais ADD COLUMN destinatarios TEXT NOT NULL DEFAULT '[]'");
}

const zona = "America/Sao_Paulo";
const dataLocal = new Intl.DateTimeFormat("pt-BR", { timeZone: zona, dateStyle: "short", timeStyle: "short" });
const prazoLegivel = prazo => prazo ? dataLocal.format(new Date(prazo)) : null;
const formatoLocal = new Intl.DateTimeFormat("sv-SE", { timeZone: zona, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
const camposTarefa = "id, titulo, prazo, conversa_id AS conversaId, email_id AS emailId, processo, chamado";
const caixaDoDia = new Map();

function tarefasPendentes(email) {
  return db.prepare(`SELECT ${camposTarefa} FROM tarefas_pessoais WHERE email = ? AND concluida = 0
    ORDER BY prazo IS NULL, prazo, id LIMIT 50`).all(email);
}

export function tarefasNoMind(email) {
  return db.prepare(`SELECT t.id, t.titulo, t.prazo, c.id AS conversaId, t.email_id AS emailId, t.processo, t.chamado, t.concluida
    FROM tarefas_pessoais t LEFT JOIN conversas c ON c.id=t.conversa_id AND c.email=t.email AND c.pessoal=1 AND c.oculta=0
    WHERE t.email = ? ORDER BY t.id DESC LIMIT 25`).all(email);
}

function textoCurto(valor, maximo) {
  return typeof valor === "string" ? valor.trim().slice(0, maximo) : "";
}

function prazoEmIso(valor) {
  if (valor == null || valor === "") return null;
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:\d{2})$/.test(valor)) {
    throw new Error("Informe a data e a hora com o fuso horário.");
  }
  const data = new Date(valor);
  const dia = new Date(`${valor.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(data.getTime()) || !Number.isFinite(dia.getTime()) || dia.toISOString().slice(0, 10) !== valor.slice(0, 10) || Number(valor.slice(11, 13)) > 23) {
    throw new Error("Informe uma data e hora válidas.");
  }
  if (data.getTime() <= Date.now()) throw new Error("Informe um horário futuro para o lembrete.");
  return data.toISOString();
}

export function lembretesPessoaisVencidos(email) {
  return db.prepare(`SELECT id, titulo, prazo FROM tarefas_pessoais
    WHERE email = ? AND concluida = 0 AND prazo <= ? ORDER BY prazo, id LIMIT 30`).all(email, new Date().toISOString());
}

function rotinasDaConta(email) {
  return db.prepare(`SELECT id, titulo, tipo, dias, hora, ativa, ultima, resultado, visto FROM rotinas_pessoais WHERE email = ? ORDER BY id DESC LIMIT 25`)
    .all(email).map(item => ({ ...item, dias: JSON.parse(item.dias), resultado: item.resultado ? JSON.parse(item.resultado) : null }));
}

function acompanhamentosDaConta(email) {
  return db.prepare(`SELECT id, titulo, mensagem AS emailId, prazo, estado, atualizado, visto FROM acompanhamentos_pessoais
    WHERE email = ? AND estado <> 'cancelado' ORDER BY id DESC LIMIT 25`).all(email);
}

export function avisosPessoais(email) {
  return [...rotinasDaConta(email).filter(item => item.ultima && !item.visto).map(item => ({ tipo: "rotina", id: item.id, instante: item.ultima })),
    ...acompanhamentosDaConta(email).filter(item => item.estado === "sem_resposta" && !item.visto)
      .map(item => ({ tipo: "acompanhamento", id: item.id, instante: item.atualizado }))];
}

export async function meuDiaPessoal(email, token, incluirChamados = true) {
  const agora = Date.now();
  const preferencias = listarPreferencias(email);
  const credencial = token && createHash("sha256").update(token).digest("base64url");
  let caixa = credencial ? caixaDoDia.get(email) : null;
  if (credencial && (!caixa || caixa.expira <= agora || caixa.credencial !== credencial)) {
    for (const [conta, dados] of caixaDoDia) if (dados.expira <= agora) caixaDoDia.delete(conta);
    caixa = { credencial, expira: agora + 60_000, mensagens: emailsParaMeuDia(token)
      .then(emails => ({ emails }))
      .catch(erro => ({ emails: null, gmailLeituraPendente: erro?.code === "gmail_auth_required" })) };
    caixaDoDia.set(email, caixa);
  }
  if (caixa && incluirChamados) caixa.chamados ??= chamadosDoGmail(token).catch(() => null);
  const [entrada, sirius] = await Promise.all([caixa?.mensagens ?? { emails: null, gmailLeituraPendente: true },
    incluirChamados ? caixa?.chamados ?? null : null]);
  return { tarefas: tarefasPendentes(email), emails: priorizarEmails(entrada.emails, preferencias),
    ...(entrada.gmailLeituraPendente ? { gmailLeituraPendente: true } : {}),
    ...(incluirChamados ? { sirius: priorizarEmails(sirius, preferencias) } : {}),
    rotinas: rotinasDaConta(email), acompanhamentos: acompanhamentosDaConta(email), preferencias };
}

function priorizarEmails(emails, preferencias) {
  if (!emails) return null;
  const normalizar = texto => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const termos = preferencias.filter(item => /\b(?:prioriz\w+|prioridade|primeiro)\b/i.test(item.observacao))
    .map(item => normalizar(item.termo)).filter(termo => termo.length >= 3);
  const prioridade = email => Number(termos.some(termo => normalizar(`${email.assunto} ${email.de}`).includes(termo)));
  return [...emails].sort((a, b) => prioridade(b) - prioridade(a) || b.quando - a.quando);
}

function rotinaDaAcao(email, dados, criando) {
  const id = dados.id;
  const anterior = criando ? null : rotinasDaConta(email).find(item => item.id === id);
  if (!criando && !anterior) throw new Error("Rotina não encontrada.");
  const tipo = dados.tipo ?? anterior?.tipo;
  const titulo = textoCurto(dados.titulo ?? anterior?.titulo, 120);
  const hora = dados.hora ?? anterior?.hora;
  const dias = dados.dias ?? anterior?.dias;
  const ativa = typeof dados.ativa === "boolean" ? dados.ativa : anterior ? Boolean(anterior.ativa) : true;
  if (!titulo || !["meu_dia", "sirius"].includes(tipo) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora) ||
      !Array.isArray(dias) || !dias.length || dias.length > 7 || dias.some(dia => !Number.isInteger(dia) || dia < 0 || dia > 6)) {
    throw new Error("Informe o nome, o tipo, os dias da semana e o horário da rotina.");
  }
  if (criando && rotinasDaConta(email).length >= 25) throw new Error("A conta já tem 25 rotinas.");
  const valores = [titulo, tipo, JSON.stringify([...new Set(dias)].sort()), hora, Number(ativa), formatoLocal.format(new Date())];
  const rotina = criando
    ? db.prepare(`INSERT INTO rotinas_pessoais (titulo, tipo, dias, hora, ativa, desde, email) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`).get(...valores, email)
    : db.prepare(`UPDATE rotinas_pessoais SET titulo=?, tipo=?, dias=?, hora=?, ativa=?, desde=? WHERE email=? AND id=? RETURNING id`).get(...valores, email, id);
  return { rotina: { id: rotina.id, titulo, tipo, dias, hora, ativa } };
}

export function horarioDaRotina(dias, hora, agora) {
  const local = formatoLocal.format(agora);
  const [hoje, horas] = local.split(" ");
  const dia = new Date(`${hoje}T12:00:00Z`);
  for (let atraso = 0; atraso <= 7; atraso++) {
    if (dias.includes(dia.getUTCDay()) && (atraso > 0 || hora <= horas)) return `${dia.toISOString().slice(0, 10)} ${hora}`;
    dia.setUTCDate(dia.getUTCDate() - 1);
  }
}

export function criarAcompanhamento(email, origem, dados) {
  const prazo = prazoEmIso(dados.prazo);
  if (!prazo) throw new Error("Informe até quando devo esperar a resposta.");
  const pendentes = db.prepare("SELECT COUNT(*) AS total FROM acompanhamentos_pessoais WHERE email=? AND estado='aguardando'").get(email).total;
  const existente = db.prepare("SELECT id, titulo, prazo FROM acompanhamentos_pessoais WHERE email=? AND thread=? AND estado='aguardando'").get(email, origem.threadId);
  if (existente) return { acompanhamento: existente };
  if (pendentes >= 20) throw new Error("A conta já tem 20 conversas de e-mail em acompanhamento.");
  const acompanhamento = db.prepare(`INSERT INTO acompanhamentos_pessoais (email, titulo, mensagem, thread, depois_de, prazo, destinatarios)
    VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id, titulo, prazo`).get(email, origem.assunto, origem.id, origem.threadId, origem.depoisDe, prazo, JSON.stringify(origem.destinatarios ?? []));
  return { acompanhamento };
}

export function executarAcaoPessoal(email, acao, dados = {}, origem = null) {
  if (!email) throw new Error("Entre no Maicon para usar sua conta pessoal.");
  if (acao === "listar") {
    return { tarefas: tarefasPendentes(email).map(tarefa => ({ ...tarefa, prazo: prazoLegivel(tarefa.prazo) })) };
  }
  if (acao === "criar") {
    const titulo = String(dados.titulo ?? "").trim();
    if (!titulo || titulo.length > 240) throw new Error("Informe uma tarefa de até 240 caracteres.");
    const prazo = prazoEmIso(dados.prazo);
    const conversa = db.prepare("SELECT id FROM conversas WHERE id=? AND email=? AND pessoal=1 AND oculta=0")
      .get(textoCurto(dados.conversaId, 80), email);
    const processo = textoCurto(dados.processo, 30).toUpperCase();
    const chamado = textoCurto(dados.chamado, 20);
    const tarefa = db.prepare(`INSERT INTO tarefas_pessoais (email, titulo, prazo, conversa_id, email_id, processo, chamado) VALUES (?, ?, ?, ?, ?, ?, ?)
      RETURNING ${camposTarefa}`).get(email, titulo, prazo, conversa?.id ?? null, origem?.id ?? null,
        /^[A-Z]{1,4}\d{2,6}-\d{2}$/.test(processo) ? processo : null, /^\d{1,18}$/.test(chamado) ? chamado : null);
    return { tarefa: { ...tarefa, prazo: prazoLegivel(tarefa.prazo) } };
  }
  if (acao === "preferencias") return { preferencias: listarPreferencias(email) };
  if (acao === "listar_rotinas") return { rotinas: rotinasDaConta(email) };
  if (acao === "criar_rotina" || acao === "editar_rotina") return rotinaDaAcao(email, dados, acao === "criar_rotina");
  if (acao === "listar_acompanhamentos") return { acompanhamentos: acompanhamentosDaConta(email) };
  if (acao === "dispensar_aviso") {
    const tabela = dados.tipo === "rotina" ? "rotinas_pessoais" : dados.tipo === "acompanhamento" ? "acompanhamentos_pessoais" : "";
    if (!tabela || !Number.isSafeInteger(dados.id)) throw new Error("Selecione um aviso.");
    db.prepare(`UPDATE ${tabela} SET visto=1 WHERE email=? AND id=?`).run(email, dados.id);
    return { ok: true };
  }
  if (acao === "cancelar_acompanhamento") {
    if (!Number.isSafeInteger(dados.id)) throw new Error("Selecione um acompanhamento.");
    const cancelado = db.prepare("UPDATE acompanhamentos_pessoais SET estado='cancelado' WHERE email=? AND id=? AND estado='aguardando'").run(email, dados.id);
    if (!cancelado.changes) throw new Error("Acompanhamento pendente não encontrado.");
    return { cancelado: true };
  }
  if (acao === "concluir") {
    if (!Number.isSafeInteger(dados.id) || dados.id < 1) throw new Error("Identifique a tarefa antes de concluir.");
    const tarefa = db.prepare(`UPDATE tarefas_pessoais SET concluida = 1
      WHERE email = ? AND id = ? AND concluida = 0 RETURNING titulo`).get(email, dados.id);
    if (!tarefa) throw new Error("Tarefa pendente não encontrada.");
    return { concluida: tarefa.titulo };
  }
  if (acao === "lembrar" || acao === "esquecer") {
    const termo = String(dados.termo ?? "").trim();
    if (!termo || termo.length > 80) throw new Error("Informe um tema de até 80 caracteres.");
    if (acao === "esquecer") {
      if (!listarPreferencias(email).some(item => item.termo === termo.toLowerCase())) throw new Error("Preferência pessoal não encontrada.");
      esquecerUsuario(email, termo);
      return { removida: termo };
    }
    const observacao = String(dados.observacao ?? "").trim();
    if (!observacao || observacao.length > 400) throw new Error("Informe uma preferência de até 400 caracteres.");
    lembrarUsuario(email, { termo, observacao });
    return { salva: termo };
  }
  throw new Error("Ação pessoal desconhecida.");
}

let emExecucao = false;
export async function atualizarRotinasPessoais(tokenDaConta, permitido, agora = new Date()) {
  if (emExecucao) return;
  emExecucao = true;
  const tokens = new Map();
  const token = email => {
    if (!tokens.has(email)) tokens.set(email, Promise.resolve().then(() => tokenDaConta(email)).catch(() => ""));
    return tokens.get(email);
  };
  try {
    const rotinas = db.prepare("SELECT * FROM rotinas_pessoais WHERE ativa=1").all();
    for (const rotina of rotinas) {
      if (!permitido(rotina.email)) continue;
      const horario = horarioDaRotina(JSON.parse(rotina.dias), rotina.hora, agora);
      if (!horario || horario <= rotina.desde || horario <= rotina.ultima) continue;
      const acesso = await token(rotina.email);
      const caixa = await (rotina.tipo === "sirius" ? chamadosDoGmail(acesso) : emailsParaMeuDia(acesso)).catch(() => null);
      const emails = priorizarEmails(caixa, listarPreferencias(rotina.email));
      const tarefas = rotina.tipo === "meu_dia" ? tarefasPendentes(rotina.email).slice(0, 8) : [];
      db.prepare(`UPDATE rotinas_pessoais SET ultima=?, resultado=?, visto=0 WHERE id=? AND ativa=1 AND desde=? AND ultima < ?`)
        .run(horario, JSON.stringify({ tarefas, emails }), rotina.id, rotina.desde, horario);
    }
    const esperando = db.prepare("SELECT * FROM acompanhamentos_pessoais WHERE estado='aguardando' AND prazo <= ?").all(agora.toISOString());
    for (const item of esperando) {
      if (!permitido(item.email)) continue;
      const acesso = await token(item.email);
      const mensagens = acesso ? await lerThreadPessoal(acesso, item.thread).catch(() => null) : null;
      if (!mensagens) continue;
      const estado = houveRespostaGmail(mensagens, item.depois_de, Date.parse(item.prazo), JSON.parse(item.destinatarios)) ? "respondido" : "sem_resposta";
      db.prepare(`UPDATE acompanhamentos_pessoais SET estado=?, atualizado=?, visto=0 WHERE id=? AND estado='aguardando'`)
        .run(estado, agora.toISOString(), item.id);
    }
  } finally {
    emExecucao = false;
  }
}
