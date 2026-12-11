import { emailsAdmin } from "./env.js";
import { abrirSqlite } from "./sqlite.js";
import { SETORES_PROCESSOS } from "./acessoProcessos.js";
import { acessoEfetivoIa,nivelIaDe } from "./niveisIa.js";
import { ajustesDaInteligencia } from "./acessoInteligencia.js";

const db = abrirSqlite("conversas.sqlite");
db.exec(`
  CREATE TABLE IF NOT EXISTS acessos (
    email TEXT PRIMARY KEY,
    nome TEXT NOT NULL DEFAULT '',
    papel TEXT NOT NULL DEFAULT 'usuario',
    ver_log INTEGER NOT NULL DEFAULT 0,
    ver_memoria INTEGER NOT NULL DEFAULT 0,
    ver_pendencias INTEGER NOT NULL DEFAULT 1,
    ver_consulta INTEGER NOT NULL DEFAULT 0,
    fazer_log INTEGER NOT NULL DEFAULT 0,
    fazer_memoria INTEGER NOT NULL DEFAULT 0,
    fazer_sql INTEGER NOT NULL DEFAULT 0,
    fazer_relatorio INTEGER NOT NULL DEFAULT 1,
    visto TEXT NOT NULL DEFAULT ''
  );
`);
if (!db.prepare("PRAGMA table_info(acessos)").all().some(coluna=>coluna.name==="escopo_processos")) {
  db.exec("ALTER TABLE acessos ADD COLUMN escopo_processos TEXT NOT NULL DEFAULT 'auto'");
}
if (!db.prepare("PRAGMA table_info(acessos)").all().some(coluna=>coluna.name==="ver_inteligencia")) {
  db.exec("ALTER TABLE acessos ADD COLUMN ver_inteligencia INTEGER NOT NULL DEFAULT 1");
}
const colunasIa = new Set(db.prepare("PRAGMA table_info(acessos)").all().map(coluna=>coluna.name));
if (!colunasIa.has("nivel_ia")) db.exec("ALTER TABLE acessos ADD COLUMN nivel_ia TEXT NOT NULL DEFAULT 'personalizado'");
if (!colunasIa.has("ver_chat")) db.exec("ALTER TABLE acessos ADD COLUMN ver_chat INTEGER NOT NULL DEFAULT 1");
if (!colunasIa.has("ver_pessoal")) db.exec("ALTER TABLE acessos ADD COLUMN ver_pessoal INTEGER NOT NULL DEFAULT 1");
if (!colunasIa.has("ajustes_inteligencia")) db.exec("ALTER TABLE acessos ADD COLUMN ajustes_inteligencia TEXT NOT NULL DEFAULT '{}'");
if (!colunasIa.has("tour_apresentado")) db.exec("ALTER TABLE acessos ADD COLUMN tour_apresentado INTEGER NOT NULL DEFAULT 0");
try {
  db.exec("ALTER TABLE acessos ADD COLUMN removida INTEGER NOT NULL DEFAULT 0");
} catch {
  /* a coluna já existe */
}
try {
  db.exec("ALTER TABLE acessos ADD COLUMN setor TEXT NOT NULL DEFAULT 'auto'");
} catch {
  /* a coluna já existe */
}
try {
  db.exec("ALTER TABLE acessos ADD COLUMN modalidade TEXT NOT NULL DEFAULT 'auto'");
} catch {
  /* a coluna já existe */
}
try {
  db.exec("ALTER TABLE acessos ADD COLUMN fazer_excel INTEGER NOT NULL DEFAULT 0");
} catch {
  /* a coluna já existe */
}
try {
  db.exec("ALTER TABLE acessos ADD COLUMN foto TEXT NOT NULL DEFAULT ''");
} catch {
  /* a coluna já existe */
}

export function urlFotoGoogle(valor) {
  const url = String(valor ?? "").trim();
  if (!url || url.length > 2000) return "";
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return "";
    if (!/(^|\.)googleusercontent\.com$/i.test(parsed.hostname)) return "";
    return url;
  } catch {
    return "";
  }
}

export function fotoPadrao(valor) {
  return /googleusercontent\.com\/a\/ACg8oc/i.test(String(valor ?? ""));
}

export function escolherFoto(atual, nova) {
  const novaLimpa = urlFotoGoogle(nova);
  const atualLimpa = urlFotoGoogle(atual);
  if (!novaLimpa) return "";
  if (fotoPadrao(novaLimpa) && atualLimpa && !fotoPadrao(atualLimpa)) return "";
  return novaLimpa;
}

function adminsDoAmbiente() {
  return emailsAdmin();
}

function adminCompleto(linha) {
  return Boolean(
    linha &&
      linha.papel === "admin" &&
      !linha.removida &&
      linha.ver_log &&
      linha.ver_memoria &&
      linha.ver_pendencias &&
      linha.ver_consulta &&
      linha.fazer_log &&
      linha.fazer_memoria &&
      linha.fazer_sql &&
      linha.fazer_relatorio,
  );
}

function garantirAdminsFixos() {
  const lista = adminsDoAmbiente();
  if (!lista.length) return;
  const marcas = lista.map(() => "?").join(", ");
  const linhas = db.prepare(`SELECT * FROM acessos WHERE email IN (${marcas})`).all(...lista);
  const porEmail = new Map(linhas.map((linha) => [linha.email, linha]));
  const pendentes = lista.filter((email) => !adminCompleto(porEmail.get(email)));
  if (!pendentes.length) return;
  const gravar = db.prepare(
    `INSERT INTO acessos (
      email, nome, papel, ver_log, ver_memoria, ver_pendencias, ver_consulta,
      fazer_log, fazer_memoria, fazer_sql, fazer_relatorio, setor, modalidade, removida, visto
    ) VALUES (?, '', 'admin', 1, 1, 1, 1, 1, 1, 1, 1, 'auto', 'auto', 0, ?)
    ON CONFLICT(email) DO UPDATE SET
      papel = 'admin',
      removida = 0,
      ver_log = 1,
      ver_memoria = 1,
      ver_pendencias = 1,
      ver_consulta = 1,
      fazer_log = 1,
      fazer_memoria = 1,
      fazer_sql = 1,
      fazer_relatorio = 1`,
  );
  const agora = new Date().toISOString();
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const email of pendentes) gravar.run(email, agora);
    db.exec("COMMIT");
  } catch (erro) {
    try {
      db.exec("ROLLBACK");
    } catch {
      /* a transação já foi encerrada */
    }
    throw erro;
  }
}

function contaDe(email) {
  return String(email ?? "").trim().toLowerCase();
}

function contaReal(email) {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

const PADRAO = {
  papel: "usuario",
  nivelIa: "personalizado",
  verChat: true,
  verPessoal: true,
  verLog: false,
  verMemoria: false,
  verPendencias: true,
  verInteligencia: true,
  verConsulta: false,
  fazerLog: false,
  fazerMemoria: false,
  fazerSql: false,
  fazerRelatorio: true,
  fazerExcel: false,
  setorManual: "auto",
  modalidadeManual: "auto",
  escopoProcessos: "auto",
  ajustesInteligencia: {},
};

function escopoDeProcessos(valor) {
  return valor === "vinculados" || valor === "amplo" ? valor : "auto";
}

function setorManualDe(linha) {
  const valor = String(linha?.setor ?? "auto");
  return SETORES_PROCESSOS.includes(valor) ? valor : "auto";
}

function modalidadeManualDe(linha) {
  const valor = String(linha?.modalidade ?? "auto").toUpperCase();
  if (valor === "TODAS") return "todas";
  return ["IA", "EA", "IM", "EM"].includes(valor) ? valor : "auto";
}

function ajustesInteligenciaDaLinha(linha) {
  try {
    return ajustesDaInteligencia(JSON.parse(linha.ajustes_inteligencia));
  } catch {
    return {};
  }
}

function linhaParaPermissao(linha, email, configuracao=false) {
  const adminFixo = adminsDoAmbiente().includes(email);
  if (linha?.removida && !adminFixo) {
    return {
      papel: "usuario",
      adminFixo: false,
      removida: true,
      nivelIa: "bloqueado",
      verChat: false,
      verPessoal: false,
      verLog: false,
      verMemoria: false,
      verPendencias: false,
      verInteligencia: false,
      verConsulta: false,
      fazerLog: false,
      fazerMemoria: false,
      fazerSql: false,
      fazerRelatorio: false,
      fazerExcel: false,
      setorManual: "auto",
      modalidadeManual: "auto",
      escopoProcessos: "auto",
    };
  }
  const admin = adminFixo || linha?.papel === "admin";
  const base = linha
    ? {
        papel: admin ? "admin" : "usuario",
        nivelIa: nivelIaDe(linha.nivel_ia),
        verChat: Boolean(linha.ver_chat),
        verPessoal: Boolean(linha.ver_pessoal),
        verLog: Boolean(linha.ver_log),
        verMemoria: Boolean(linha.ver_memoria),
        verPendencias: Boolean(linha.ver_pendencias),
        verInteligencia: Boolean(linha.ver_inteligencia),
        verConsulta: Boolean(linha.ver_consulta),
        fazerLog: Boolean(linha.fazer_log),
        fazerMemoria: Boolean(linha.fazer_memoria),
        fazerSql: Boolean(linha.fazer_sql),
        fazerRelatorio: Boolean(linha.fazer_relatorio),
        fazerExcel: Boolean(linha.fazer_excel),
        setorManual: setorManualDe(linha),
        modalidadeManual: modalidadeManualDe(linha),
        escopoProcessos: escopoDeProcessos(linha.escopo_processos),
        ajustesInteligencia: ajustesInteligenciaDaLinha(linha),
      }
    : { ...PADRAO };
  if (admin) {
    if (configuracao && !adminFixo) return {...base,adminFixo,removida:false};
    return {
      papel: "admin",
      adminFixo,
      nivelIa: "administrador",
      verChat: true,
      verPessoal: adminFixo || base.verPessoal,
      verLog: true,
      verMemoria: true,
      verPendencias: true,
      verInteligencia: true,
      verConsulta: true,
      fazerLog: true,
      fazerMemoria: true,
      fazerSql: true,
      fazerRelatorio: true,
      fazerExcel: Boolean(linha?.fazer_excel),
      setorManual: setorManualDe(linha),
      modalidadeManual: modalidadeManualDe(linha),
      escopoProcessos: "auto",
      ajustesInteligencia: adminFixo ? {} : base.ajustesInteligencia,
      removida: false,
    };
  }
  return { ...base, papel: "usuario", adminFixo: false, setorManual: setorManualDe(linha), modalidadeManual: modalidadeManualDe(linha), removida: false };
}

export function permissaoDe(email) {
  const conta = contaDe(email);
  if (adminsDoAmbiente().includes(conta)) {
    try {
      garantirAdminsFixos();
    } catch (erro) {
      console.error("Não atualizou administradores:", erro?.message || erro);
    }
  }
  const linha = db.prepare("SELECT * FROM acessos WHERE email = ?").get(conta);
  return acessoEfetivoIa(linhaParaPermissao(linha, conta));
}

const VISTO_MS = 10 * 60 * 1000;

export function registrarPrimeiroTour(email) {
  return db.prepare("UPDATE acessos SET tour_apresentado = 1 WHERE email = ? AND removida = 0 AND tour_apresentado = 0")
    .run(contaDe(email)).changes === 1;
}

function gravarNomeEFoto(conta, nomeLimpo, fotoNova, visto) {
  db.prepare(
    `UPDATE acessos SET
      nome = CASE WHEN ? <> '' THEN ? ELSE nome END,
      foto = CASE WHEN ? <> '' THEN ? ELSE foto END,
      visto = COALESCE(?, visto)
     WHERE email = ?`,
  ).run(nomeLimpo, nomeLimpo, fotoNova, fotoNova, visto, conta);
}

export function fotoDaConta(email) {
  const conta = contaDe(email);
  const linha = db.prepare("SELECT foto FROM acessos WHERE email = ?").get(conta);
  return urlFotoGoogle(linha?.foto);
}

export function registrarConta(email, nome, foto = "") {
  const conta = contaDe(email);
  if (!conta || !contaReal(conta)) return;
  const nomeLimpo = String(nome ?? "").trim().slice(0, 80);
  const pedida = urlFotoGoogle(foto);
  if (adminsDoAmbiente().includes(conta)) {
    try {
      garantirAdminsFixos();
    } catch (erro) {
      console.error("Não gravou os administradores do .env:", erro?.message || erro);
    }
    const atual = db.prepare("SELECT nome, foto FROM acessos WHERE email = ?").get(conta);
    const fotoNova = escolherFoto(atual?.foto, pedida);
    if (!nomeLimpo && !fotoNova) return;
    if (!atual) return;
    if ((!nomeLimpo || atual.nome === nomeLimpo) && (!fotoNova || atual.foto === fotoNova)) return;
    gravarNomeEFoto(conta, nomeLimpo, fotoNova, null);
    return;
  }
  const atual = db.prepare("SELECT nome, visto, foto FROM acessos WHERE email = ?").get(conta);
  const fotoNova = escolherFoto(atual?.foto, pedida);
  const agora = new Date();
  if (!atual) {
    db.prepare(`INSERT INTO acessos (email, nome, foto, visto) VALUES (?, ?, ?, ?)`).run(
      conta,
      nomeLimpo,
      fotoNova,
      agora.toISOString(),
    );
    return;
  }
  const visto = atual.visto ? new Date(atual.visto).getTime() : 0;
  const recente = Number.isFinite(visto) && agora.getTime() - visto < VISTO_MS;
  const nomeIgual = !nomeLimpo || atual.nome === nomeLimpo;
  const fotoIgual = !fotoNova || atual.foto === fotoNova;
  if (recente && nomeIgual && fotoIgual) return;
  gravarNomeEFoto(conta, nomeLimpo, fotoNova, agora.toISOString());
}

export function listarContas() {
  const salvas = db.prepare("SELECT * FROM acessos WHERE removida = 0").all();
  const ocultos = new Set(db.prepare("SELECT email FROM acessos WHERE removida = 1").all().map((linha) => linha.email));
  const emails = new Set([...adminsDoAmbiente(), ...salvas.map((linha) => linha.email)]);
  try {
    for (const linha of db.prepare("SELECT DISTINCT email FROM conversas").all()) {
      if (!ocultos.has(linha.email)) emails.add(linha.email);
    }
  } catch {
    /* a tabela de conversas pode ainda não existir nesta conexão */
  }
  return [...emails]
    .filter((email) => contaReal(email))
    .sort()
    .map((email) => {
      const linha = salvas.find((item) => item.email === email);
      return { email, nome: linha?.nome || "", foto: urlFotoGoogle(linha?.foto), ...linhaParaPermissao(linha, email, true) };
    });
}

export function salvarConta(email, dados) {
  const conta = contaDe(email);
  if (!contaReal(conta)) throw new Error("E-mail inválido.");
  const ajustes = dados.ajustesInteligencia;
  if (ajustes !== undefined && (!ajustes || typeof ajustes !== "object" || Array.isArray(ajustes))) {
    throw new Error("Ajustes de ferramentas da Inteligência inválidos.");
  }
  if (adminsDoAmbiente().includes(conta)) {
    registrarConta(conta, dados.nome || "");
    const flag = valor => typeof valor === "boolean" ? Number(valor) : null;
    db.prepare("UPDATE acessos SET fazer_excel = COALESCE(?, fazer_excel) WHERE email = ?")
      .run(flag(dados.fazerExcel), conta);
    return listarContas();
  }
  registrarConta(conta, dados.nome || "");
  const atual = linhaParaPermissao(db.prepare("SELECT * FROM acessos WHERE email=?").get(conta),conta,true);
  const papel = dados.papel == null ? atual.papel : dados.papel === "admin" ? "admin" : "usuario";
  const flag = nome => Number(typeof dados[nome] === "boolean" ? dados[nome] : Boolean(atual[nome]));
  db.prepare(
    `UPDATE acessos SET
      papel = ?,
      ver_log = ?, ver_memoria = ?, ver_pendencias = ?, ver_consulta = ?,
      fazer_log = ?, fazer_memoria = ?, fazer_sql = ?, fazer_relatorio = ?, fazer_excel = ?,
      setor = ?,
      modalidade = ?,
      escopo_processos = COALESCE(?, escopo_processos),
      ver_inteligencia = COALESCE(?, ver_inteligencia),
      nivel_ia = COALESCE(?, nivel_ia),
      ver_chat = COALESCE(?, ver_chat),
      ver_pessoal = COALESCE(?, ver_pessoal),
      ajustes_inteligencia = COALESCE(?, ajustes_inteligencia)
     WHERE email = ?`,
  ).run(
    papel,
    flag("verLog"),
    flag("verMemoria"),
    flag("verPendencias"),
    flag("verConsulta"),
    flag("fazerLog"),
    flag("fazerMemoria"),
    flag("fazerSql"),
    flag("fazerRelatorio"),
    flag("fazerExcel"),
    setorManualDe({setor:dados.setorManual??atual.setorManual}),
    modalidadeManualDe({ modalidade: dados.modalidadeManual??atual.modalidadeManual }),
    dados.escopoProcessos == null ? null : escopoDeProcessos(dados.escopoProcessos),
    typeof dados.verInteligencia === "boolean" ? Number(dados.verInteligencia) : null,
    dados.nivelIa == null ? null : nivelIaDe(dados.nivelIa),
    typeof dados.verChat === "boolean" ? Number(dados.verChat) : null,
    typeof dados.verPessoal === "boolean" ? Number(dados.verPessoal) : null,
    ajustes === undefined ? null : JSON.stringify(ajustesDaInteligencia(ajustes)),
    conta,
  );
  return listarContas();
}

try {
  garantirAdminsFixos();
} catch (erro) {
  console.error("Não gravou os administradores do .env:", erro?.message || erro);
}

export function apagarConta(email) {
  const conta = contaDe(email);
  if (!conta) throw new Error("E-mail inválido.");
  if (adminsDoAmbiente().includes(conta)) throw new Error("Administrador fixo não pode ser removido.");
  registrarConta(conta, "");
  db.prepare("UPDATE acessos SET removida = 1 WHERE email = ?").run(conta);
  return listarContas();
}
