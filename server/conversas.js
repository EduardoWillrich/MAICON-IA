import { abrirSqlite } from "./sqlite.js";
import { agenteDoPedido } from "../shared/agentesIa.js";
import { ocultarIdsPessoais } from "../shared/conversaPessoal.js";

const db = abrirSqlite("conversas.sqlite");
db.exec(`
  CREATE TABLE IF NOT EXISTS conversas (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    titulo TEXT NOT NULL,
    atualizado TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS mensagens (
    conversa_id TEXT NOT NULL,
    ordem INTEGER NOT NULL,
    conteudo TEXT NOT NULL,
    PRIMARY KEY (conversa_id, ordem)
  );
  CREATE INDEX IF NOT EXISTS conversas_email ON conversas (email, atualizado DESC);
  CREATE TABLE IF NOT EXISTS consultas_feitas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    conversa_id TEXT NOT NULL DEFAULT '',
    origem TEXT NOT NULL,
    sql TEXT NOT NULL,
    criado TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS consultas_feitas_email ON consultas_feitas (email, criado DESC);
  CREATE INDEX IF NOT EXISTS consultas_feitas_conversa ON consultas_feitas (conversa_id, criado);
  CREATE TABLE IF NOT EXISTS chaves (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    provedor TEXT NOT NULL,
    rotulo TEXT NOT NULL,
    segredo TEXT NOT NULL,
    extra TEXT NOT NULL DEFAULT '',
    ordem INTEGER NOT NULL,
    ativa INTEGER NOT NULL DEFAULT 1
  );
`);

try {
  db.exec("ALTER TABLE conversas ADD COLUMN oculta INTEGER NOT NULL DEFAULT 0");
} catch {
  /* a coluna já existe */
}
try {
  db.exec("ALTER TABLE conversas ADD COLUMN pessoal INTEGER NOT NULL DEFAULT 0");
} catch {
  /* a coluna já existe */
}

const PROVEDORES = new Set(["openai"]);

function agora() {
  return new Date().toISOString();
}

function resumirTexto(texto, limite = 160) {
  const limpo = String(texto ?? "").replace(/\s+/g, " ").trim();
  return limpo.length > limite ? `${limpo.slice(0, limite - 1)}…` : limpo;
}

function resumoDosArgumentos(bruto) {
  let args = bruto;
  if (typeof bruto === "string") {
    try { args = JSON.parse(bruto); } catch { return resumirTexto(bruto, 90); }
  }
  if (!args || typeof args !== "object" || Array.isArray(args)) return "";
  return Object.entries(args)
    .filter(([, valor]) => valor != null && valor !== "")
    .slice(0, 3)
    .map(([chave, valor]) => `${chave}: ${resumirTexto(typeof valor === "string" ? valor : JSON.stringify(valor), 70)}`)
    .join(" · ");
}

function textoDeErro(texto) {
  const limpo = String(texto ?? "").trim();
  if (!limpo) return "";
  if (/^erro\b/i.test(limpo) || limpo.startsWith("Erro:")) return resumirTexto(limpo, 220);
  return "";
}

const filtroPessoal = pessoal => typeof pessoal === "boolean" ? Number(pessoal) : null;

export function caminhosRecentes(email, limite = 8, pessoal) {
  const quantidade = Math.min(20, Math.max(1, Number(limite) || 8));
  const conversas = db.prepare(
    `SELECT id, titulo, atualizado FROM conversas WHERE email = ? AND oculta = 0
     AND pessoal = COALESCE(?, pessoal) ORDER BY atualizado DESC LIMIT ?`,
  ).all(email, filtroPessoal(pessoal), quantidade);
  const ler = db.prepare(`SELECT conteudo FROM mensagens WHERE conversa_id = ? ORDER BY ordem`);
  const caminhos = [];
  for (const conversa of conversas) {
    const mensagens = ler.all(conversa.id).flatMap((linha) => {
      try { return [JSON.parse(linha.conteudo)]; } catch { return []; }
    });
    let inicio = -1;
    for (let i = mensagens.length - 1; i >= 0; i -= 1) {
      if (mensagens[i]?.role === "user") { inicio = i; break; }
    }
    if (inicio < 0) continue;
    const passos = [];
    const porId = new Map();
    let resposta = "";
    for (const mensagem of mensagens.slice(inicio + 1)) {
      if (mensagem?.role === "assistant") {
        const pensamento = resumirTexto(mensagem.content, 220);
        const chamadas = Array.isArray(mensagem.tool_calls) ? mensagem.tool_calls : [];
        if (pensamento && chamadas.length) passos.push({ nome: "Pensou", detalhe: pensamento, erro: false });
        for (const chamada of chamadas) {
          const passo = {
            nome: String(chamada?.function?.name || "ferramenta"),
            detalhe: resumoDosArgumentos(chamada?.function?.arguments),
            erro: false,
          };
          passos.push(passo);
          if (chamada?.id) porId.set(chamada.id, passo);
        }
        if (pensamento && !chamadas.length) resposta = pensamento;
      }
      if (mensagem?.role === "tool") {
        const erro = textoDeErro(mensagem.content);
        if (!erro) continue;
        const passo = porId.get(mensagem.tool_call_id) ?? passos.at(-1);
        if (passo && passo.nome !== "Pensou") {
          passo.erro = true;
          passo.detalhe = erro;
        } else passos.push({ nome: "Erro", detalhe: erro, erro: true });
      }
    }
    if (!passos.length && !resposta) continue;
    caminhos.push({
      id: conversa.id,
      titulo: conversa.titulo || "Conversa sem título",
      atualizado: conversa.atualizado,
      pergunta: resumirTexto(mensagens[inicio].content, 180),
      passos: passos.slice(0, 12),
      resposta,
      falhou: passos.some((passo) => passo.erro),
    });
  }
  return caminhos;
}

const tituloPessoal = titulo => ocultarIdsPessoais(titulo) || "Maicon Pessoal";
const tituloVisivel = conversa => conversa.pessoal ? { ...conversa, titulo: tituloPessoal(conversa.titulo) } : conversa;

export function listarConversas(email, termo = "", pessoal) {
  const q = String(termo ?? "").trim().replace(/[%_]/g, "");
  if (!q) {
    return db
      .prepare(
        `SELECT id, titulo, atualizado, pessoal
         FROM conversas
         WHERE email = ? AND oculta = 0 AND pessoal = COALESCE(?, pessoal)
         ORDER BY atualizado DESC
         LIMIT 80`,
      )
      .all(email, filtroPessoal(pessoal)).map(tituloVisivel);
  }
  const like = `%${q}%`;
  return db
    .prepare(
      `SELECT DISTINCT c.id, c.titulo, c.atualizado, c.pessoal
       FROM conversas c
       LEFT JOIN mensagens m ON m.conversa_id = c.id
       WHERE c.email = ? AND c.oculta = 0 AND c.pessoal = COALESCE(?, c.pessoal)
         AND (c.titulo LIKE ? OR m.conteudo LIKE ?)
       ORDER BY c.atualizado DESC
       LIMIT 80`,
    )
    .all(email, filtroPessoal(pessoal), like, like).map(tituloVisivel);
}

export function contarConversas(email, pessoal) {
  return db.prepare("SELECT COUNT(*) AS total FROM conversas WHERE email = ? AND oculta = 0 AND pessoal = COALESCE(?, pessoal)")
    .get(email, filtroPessoal(pessoal))?.total ?? 0;
}

export function criarConversa(email, titulo) {
  const id = crypto.randomUUID();
  const atualizado = agora();
  const pessoal = agenteDoPedido(titulo) === "pessoal";
  if (pessoal) titulo = tituloPessoal(titulo);
  db.prepare(
    `INSERT INTO conversas (id, email, titulo, atualizado, pessoal) VALUES (?, ?, ?, ?, ?)`,
  ).run(id, email, titulo.slice(0, 80) || "Nova conversa", atualizado, Number(pessoal));
  return { id, titulo, atualizado };
}

function daPessoa(id, email) {
  return db.prepare(`SELECT id, titulo, atualizado, pessoal FROM conversas WHERE id = ? AND email = ?`).get(id, email);
}

function mensagensDe(id) {
  return db
    .prepare(`SELECT conteudo FROM mensagens WHERE conversa_id = ? ORDER BY ordem`)
    .all(id)
    .map((linha) => JSON.parse(linha.conteudo));
}

export function lerConversa(id, email, permitirPessoal = true) {
  const conversa = daPessoa(id, email);
  if (!conversa || (conversa.pessoal && !permitirPessoal)) return null;
  const { pessoal: _pessoal, ...dados } = tituloVisivel(conversa);
  return { ...dados, mensagens: mensagensDe(id) };
}

export function lerConversaAlheia(id) {
  const conversa = db.prepare(`SELECT id, email, titulo, atualizado FROM conversas WHERE id = ? AND pessoal = 0`).get(id);
  if (!conversa) return null;
  return { ...conversa, somenteLeitura: true, mensagens: mensagensDe(id) };
}

export function salvarConversa(id, email, titulo, mensagens, permitirPessoal = true, preservarAnterior = false) {
  const conversa = daPessoa(id, email);
  if (!conversa) return null;
  const atualizado = agora();
  const lista = Array.isArray(mensagens) ? mensagens : [];
  const pessoal = Boolean(conversa.pessoal) || lista.some(item => item?.role === "user" && agenteDoPedido(item.content) === "pessoal");
  if (pessoal && !permitirPessoal) throw Object.assign(new Error("Seu acesso não permite usar o Maicon Pessoal."), { status: 403 });
  if (pessoal) titulo = tituloPessoal(titulo || conversa.titulo);
  const gravar = db.prepare(`INSERT INTO mensagens (conversa_id, ordem, conteudo) VALUES (?, ?, ?)`);
  db.exec("BEGIN");
  try {
    if (preservarAnterior) {
      const anteriorId = crypto.randomUUID();
      const copia = db.prepare(`INSERT INTO conversas (id, email, titulo, atualizado, pessoal)
        SELECT ?, email, 'Versão anterior · ' || SUBSTR(titulo, 1, 62), atualizado, pessoal
        FROM conversas WHERE id = ? AND oculta = 0 AND EXISTS (
          SELECT 1 FROM mensagens WHERE conversa_id = ? AND ordem >= ? AND JSON_EXTRACT(conteudo, '$.role') = 'user'
        )`).run(anteriorId, id, id, lista.length);
      if (copia.changes) db.prepare(`INSERT INTO mensagens (conversa_id, ordem, conteudo)
        SELECT ?, ordem, conteudo FROM mensagens WHERE conversa_id = ?`).run(anteriorId, id);
    }
    db.prepare(`UPDATE conversas SET titulo = ?, atualizado = ?, pessoal = MAX(pessoal, ?) WHERE id = ?`).run(
      String(titulo || conversa.titulo).slice(0, 80),
      atualizado,
      Number(pessoal),
      id,
    );
    db.prepare(`DELETE FROM mensagens WHERE conversa_id = ?`).run(id);
    lista.forEach((mensagem, ordem) => {
      const arquivada = mensagem?.role === "assistant" && mensagem.procedimentos
        ? { role: "assistant", procedimentos: true, procedimentoArquivado: true, content: "Consulte novamente para verificar a versão atual e as permissões do documento." }
        : mensagem;
      gravar.run(id, ordem, JSON.stringify(arquivada));
    });
    db.exec("COMMIT");
  } catch (erro) {
    db.exec("ROLLBACK");
    throw erro;
  }
  return { id, titulo, atualizado, pessoal };
}

db.exec(`
  CREATE TABLE IF NOT EXISTS consumo_ia (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    entrada INTEGER NOT NULL,
    saida INTEGER NOT NULL,
    total INTEGER NOT NULL,
    raciocinio INTEGER NOT NULL DEFAULT 0,
    contexto INTEGER NOT NULL,
    criado TEXT NOT NULL
  );
`);
try {
  db.exec(`ALTER TABLE consumo_ia ADD COLUMN conversa_id TEXT NOT NULL DEFAULT ''`);
} catch {
  /* a coluna já existe */
}
try {
  db.exec(`ALTER TABLE consumo_ia ADD COLUMN modelo TEXT NOT NULL DEFAULT 'deepseek'`);
} catch {
  /* a coluna já existe */
}
db.exec(`
  CREATE TABLE IF NOT EXISTS cota_ia (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provedor TEXT NOT NULL,
    criado TEXT NOT NULL
  );
`);
const MODELOS_CONSUMO = new Set(["openai"]);

export function registrarConsumo(email, uso, conversaId = "") {
  const total = Number(uso?.total) || 0;
  const contexto = Number(uso?.contexto) || 0;
  if (total <= 0 || contexto <= 0) return;
  const modelo = MODELOS_CONSUMO.has(uso?.modelo) ? uso.modelo : "openai";
  db.prepare(
    `INSERT INTO consumo_ia (email, conversa_id, entrada, saida, total, raciocinio, contexto, criado, modelo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    String(email || "").slice(0, 180),
    String(conversaId || "").slice(0, 80),
    Number(uso.entrada) || 0,
    Number(uso.saida) || 0,
    total,
    Number(uso.raciocinio) || 0,
    contexto,
    agora(),
    modelo,
  );
}

export function registrarPedidoIa(provedor) {
  const nome = MODELOS_CONSUMO.has(provedor) ? provedor : "";
  if (!nome) return;
  db.prepare(`INSERT INTO cota_ia (provedor, criado) VALUES (?, ?)`).run(nome, agora());
}

export function usoIaDesde(modelo, desde) {
  const chave = MODELOS_CONSUMO.has(modelo) ? modelo : "openai";
  const pedidos = db.prepare(
    `SELECT COUNT(*) AS n FROM cota_ia WHERE provedor = ? AND criado >= ?`,
  ).get(chave, desde);
  const tokens = db.prepare(
    `SELECT
       COALESCE(SUM(total), 0) AS total,
       COALESCE(SUM(entrada), 0) AS entrada,
       COALESCE(SUM(saida), 0) AS saida
     FROM consumo_ia
     WHERE modelo = ? AND criado >= ?`,
  ).get(chave, desde);
  return {
    pedidos: Number(pedidos?.n) || 0,
    tokens: Number(tokens?.total) || 0,
    entrada: Number(tokens?.entrada) || 0,
    saida: Number(tokens?.saida) || 0,
  };
}

export function resumoConsumo(modelo = "openai") {
  const chave = MODELOS_CONSUMO.has(modelo) ? modelo : "openai";
  const linha = db.prepare(
    `SELECT
       COUNT(*) AS chamadas,
       COALESCE(SUM(entrada), 0) AS entrada,
       COALESCE(SUM(saida), 0) AS saida,
       COALESCE(SUM(total), 0) AS total,
       COALESCE(SUM(raciocinio), 0) AS raciocinio,
       COALESCE(AVG(entrada * 1.0 / contexto), 0) AS ocupacao,
       COALESCE(MAX(entrada * 1.0 / contexto), 0) AS pico,
       COALESCE(MAX(contexto), 0) AS contexto
     FROM consumo_ia
     WHERE modelo = ?`,
  ).get(chave);
  const totalGeral = Number(linha.total) || 0;
  const conversas = db.prepare(
    `SELECT
       c.conversa_id AS id,
       COALESCE(NULLIF(v.titulo, ''), 'Consultas anteriores') AS titulo,
       COALESCE(NULLIF(MAX(v.email), ''), MAX(c.email), '') AS email,
       SUM(c.total) AS total,
       SUM(c.entrada) AS entrada,
       SUM(c.saida) AS saida,
       SUM(c.raciocinio) AS raciocinio,
       COUNT(*) AS chamadas,
       AVG(c.entrada * 1.0 / c.contexto) AS ocupacao
     FROM consumo_ia c
     LEFT JOIN conversas v ON v.id = c.conversa_id
     WHERE c.modelo = ? AND COALESCE(v.pessoal, 0) = 0
     GROUP BY c.conversa_id
     ORDER BY total DESC
     LIMIT 12`,
  ).all(chave);
  return {
    chamadas: Number(linha.chamadas) || 0,
    entrada: Number(linha.entrada) || 0,
    saida: Number(linha.saida) || 0,
    total: totalGeral,
    raciocinio: Number(linha.raciocinio) || 0,
    ocupacao: Number(linha.ocupacao) || 0,
    pico: Number(linha.pico) || 0,
    contexto: Number(linha.contexto) || 0,
    modelo: chave,
    conversas: conversas.map((item) => ({
      id: String(item.id || ""),
      email: String(item.email || ""),
      titulo: String(item.titulo || "Consultas anteriores"),
      total: Number(item.total) || 0,
      entrada: Number(item.entrada) || 0,
      saida: Number(item.saida) || 0,
      raciocinio: Number(item.raciocinio) || 0,
      chamadas: Number(item.chamadas) || 0,
      ocupacao: Number(item.ocupacao) || 0,
      parte: totalGeral ? (Number(item.total) || 0) / totalGeral : 0,
    })),
  };
}

export function registrarConsultaFeita({ email, conversaId, origem, sql }) {
  const texto = String(sql ?? "").trim();
  if (!email || (sql !== null && (texto.length < 15 || !/\b(select|with)\b/i.test(texto)))) return;
  db.prepare(
    `INSERT INTO consultas_feitas (email, conversa_id, origem, sql, criado) VALUES (?, ?, ?, ?, ?)`,
  ).run(
    String(email || "").slice(0, 180),
    String(conversaId || "").slice(0, 80),
    String(origem || "consulta").slice(0, 80),
    texto.slice(0, 100000),
    agora(),
  );
}

export function consultasRecentes(email, permitirPessoal = true) {
  if (!email) return [];
  return db.prepare(`
    SELECT q.id, q.origem, q.criado, c.id AS conversaId, c.titulo AS conversaTitulo, COALESCE(c.pessoal, 0) AS pessoal
    FROM consultas_feitas q
    LEFT JOIN conversas c ON c.id = q.conversa_id
    WHERE q.email = ? AND (c.id IS NULL OR (c.email = q.email AND c.oculta = 0))
      AND (? OR COALESCE(c.pessoal, 0) = 0)
    ORDER BY q.criado DESC, q.id DESC
    LIMIT 30
  `).all(email, Number(permitirPessoal));
}

export function listarChaves(email) {
  return db
    .prepare(
      `SELECT id, provedor, rotulo, extra, ordem, ativa, segredo
       FROM chaves
       WHERE email = ? AND provedor = 'openai'
       ORDER BY ordem, rotulo`,
    )
    .all(email)
    .map((linha) => ({
      id: linha.id,
      provedor: linha.provedor,
      rotulo: linha.rotulo,
      extra: linha.extra,
      ordem: linha.ordem,
      ativa: Boolean(linha.ativa),
      final: String(linha.segredo).slice(-4),
    }));
}

export function chavesParaUso(email) {
  return db
    .prepare(
      `SELECT provedor, segredo, extra FROM chaves
       WHERE ativa = 1 AND provedor = 'openai'
       ORDER BY CASE WHEN email = ? THEN 0 ELSE 1 END, ordem, rotulo`,
    )
    .all(email)
    .map((linha) => ({ provedor: linha.provedor, chave: linha.segredo, extra: linha.extra }));
}

export function criarChave(email, dados) {
  const provedor = String(dados.provedor ?? "").trim();
  const segredo = String(dados.chave ?? "").trim();
  if (!PROVEDORES.has(provedor)) throw new Error("Provedor inválido.");
  if (segredo.length < 8) throw new Error("Informe a chave da API.");
  const id = crypto.randomUUID();
  const ordem = Number(db.prepare(`SELECT COALESCE(MAX(ordem), 0) + 1 AS n FROM chaves WHERE email = ?`).get(email).n);
  db.prepare(
    `INSERT INTO chaves (id, email, provedor, rotulo, segredo, extra, ordem, ativa)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
  ).run(id, email, provedor, String(dados.rotulo || provedor).slice(0, 40), segredo, String(dados.extra || "").slice(0, 120), ordem);
  return listarChaves(email);
}

export function apagarChave(id, email) {
  const r = db.prepare(`DELETE FROM chaves WHERE id = ? AND email = ?`).run(id, email);
  return r.changes > 0;
}

export function apagarConversa(id, email, permitirPessoal = true) {
  return db.prepare(`UPDATE conversas SET oculta = 1, atualizado = ? WHERE id = ? AND email = ? AND (? OR pessoal = 0)`)
    .run(agora(), id, email, Number(permitirPessoal)).changes > 0;
}

export function apagarConversas(email, permitirPessoal = true) {
  const r = db.prepare(`UPDATE conversas SET oculta = 1, atualizado = ? WHERE email = ? AND oculta = 0 AND (? OR pessoal = 0)`)
    .run(agora(), email, Number(permitirPessoal));
  return r.changes;
}
