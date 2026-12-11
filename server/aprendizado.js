import { textoMemoria, versaoMemoria } from "./memoria.js";
import { abrirSqlite } from "./sqlite.js";

const db = abrirSqlite("conversas.sqlite");

db.exec(`
  CREATE TABLE IF NOT EXISTS preferencias_usuario (
    email TEXT NOT NULL,
    termo TEXT NOT NULL,
    tabela TEXT NOT NULL,
    campo TEXT NOT NULL,
    observacao TEXT NOT NULL,
    PRIMARY KEY (email, termo)
  );
  CREATE TABLE IF NOT EXISTS correcoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    visao TEXT NOT NULL DEFAULT '',
    pergunta TEXT NOT NULL,
    correcao TEXT NOT NULL,
    criado TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS receitas (
    visao TEXT NOT NULL,
    chave TEXT NOT NULL,
    email TEXT NOT NULL,
    ferramentas TEXT NOT NULL,
    vezes INTEGER NOT NULL DEFAULT 1,
    atualizado TEXT NOT NULL,
    PRIMARY KEY (visao, chave)
  );
  CREATE TABLE IF NOT EXISTS glossario (
    termo TEXT PRIMARY KEY,
    significado TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS uso_tabela (
    visao TEXT NOT NULL,
    tabela TEXT NOT NULL,
    vezes INTEGER NOT NULL,
    campo TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (visao, tabela)
  );
  CREATE TABLE IF NOT EXISTS falhas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    visao TEXT NOT NULL,
    pergunta TEXT NOT NULL,
    motivo TEXT NOT NULL,
    criado TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS observacoes (
    visao TEXT NOT NULL,
    chave TEXT NOT NULL,
    licao TEXT NOT NULL,
    atualizado TEXT NOT NULL,
    PRIMARY KEY (visao, chave)
  );
  CREATE TABLE IF NOT EXISTS avaliacoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    visao TEXT NOT NULL,
    pergunta TEXT NOT NULL,
    resposta TEXT NOT NULL,
    nota INTEGER NOT NULL,
    comentario TEXT NOT NULL DEFAULT '',
    criado TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS favoritos (
    email TEXT NOT NULL,
    processo TEXT NOT NULL,
    criado TEXT NOT NULL,
    PRIMARY KEY (email, processo)
  );
`);

try {
  db.exec(`ALTER TABLE correcoes ADD COLUMN visao TEXT NOT NULL DEFAULT ''`);
} catch {
  /* a coluna já existe nas bases novas */
}

if (!db.prepare("PRAGMA table_info(favoritos)").all().some((coluna) => coluna.name === "campos_log")) {
  db.exec("ALTER TABLE favoritos ADD COLUMN campos_log TEXT NOT NULL DEFAULT '{}'");
}
if (!db.prepare("PRAGMA table_info(favoritos)").all().some((coluna) => coluna.name === "ultimo_acompanhamento")) {
  db.exec("ALTER TABLE favoritos ADD COLUMN ultimo_acompanhamento INTEGER");
}

const cacheAprendizado = new Map();
const VALIDADE_CACHE = 5 * 60 * 1000;
const LEITURAS_APRENDIDAS = new Set([
  "atividades_pendentes", "comissao_periodo", "documental_ce", "divergencias_viagem", "email_atividade", "executar_sql",
  "explicar_campo_livre", "explicar_itens_carga", "ficha_processo", "fila_setor", "gatilhos_atividade",
  "meu_dia", "modelo_followup", "monitores_campo", "painel_financeiro", "pendencias", "prazos",
  "processos_abertos", "processos_abertos_cliente", "processos_parados", "projeto_tarefas", "proposta_processo",
  "propostas_periodo", "resumo_processo", "rota_processo", "taxas_processo",
]);

export function limparCacheAprendizado() {
  cacheAprendizado.clear();
}

const GLOSSARIO = [
  ["house", "Processo logístico em mov_Logistica_House. Não é endereço residencial."],
  ["ce", "Conhecimento de embarque. No documental, atividades e liberação do CE."],
  ["im", "Modalidade de processo (prefixo IM), tratada junto com o documental."],
  ["inside", "Setor inside sales. Proposta, oferta e atividades do inside."],
  ["comissão", "Comissão de vendedor no período. Use comissao_periodo, não invente SQL."],
  ["consignatário", "Quem recebe a carga. Não confundir com embarcador nem com cliente pagador."],
  ["embarcador", "Quem envia a carga. Não confundir com consignatário."],
];

const exemplosProntos = db.prepare("SELECT COUNT(*) AS n FROM glossario").get();
if (!exemplosProntos.n) {
  const gravar = db.prepare("INSERT INTO glossario (termo, significado) VALUES (?, ?)");
  for (const [termo, significado] of GLOSSARIO) gravar.run(termo, significado);
}
db.prepare(`DELETE FROM glossario WHERE termo = ?`).run("concluir atividade");

function agora() {
  return new Date().toISOString();
}

function emailDe(email) {
  return String(email ?? "").trim().toLowerCase();
}

export function listarPreferencias(email) {
  return db
    .prepare(
      `SELECT termo, tabela, campo, observacao FROM preferencias_usuario WHERE email = ? ORDER BY termo`,
    )
    .all(emailDe(email));
}

export function lembrarUsuario(email, { termo, tabela, campo, observacao }) {
  const dono = emailDe(email);
  if (!dono) throw new Error("Informe o e-mail.");
  const chave = String(termo ?? "").trim().toLowerCase();
  if (!chave && !observacao) throw new Error("Informe o termo ou a observação.");
  db.prepare(
    `INSERT INTO preferencias_usuario (email, termo, tabela, campo, observacao)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(email, termo) DO UPDATE SET tabela = excluded.tabela, campo = excluded.campo, observacao = excluded.observacao`,
  ).run(dono, chave || String(observacao).slice(0, 80).toLowerCase(), String(tabela ?? "").trim(), String(campo ?? "").trim(), String(observacao ?? "").trim());
  limparCacheAprendizado();
  return { preferencias: listarPreferencias(dono) };
}

export function editarUsuario(email, indice, dados) {
  const lista = listarPreferencias(email);
  const atual = lista[Number(indice)];
  if (!atual) throw new Error("Preferência não encontrada.");
  db.prepare(`DELETE FROM preferencias_usuario WHERE email = ? AND termo = ?`).run(emailDe(email), atual.termo);
  return lembrarUsuario(email, dados);
}

export function esquecerUsuario(email, termo) {
  const chave = String(termo ?? "").trim().toLowerCase();
  db.prepare(`DELETE FROM preferencias_usuario WHERE email = ? AND (termo = ? OR observacao = ?)`).run(emailDe(email), chave, String(termo ?? ""));
  limparCacheAprendizado();
  return { preferencias: listarPreferencias(email) };
}

const CORRECAO = /^(?:na verdade[, ]+|corrigindo\b|(?:eu )?(?:quis dizer|pedi)\b|(?:o |a )?corret[oa] [eé]\b|n[aã]o (?:era\b|[eé] ess[aeo]\b)|(?:est[aá] )?errad[oa]\b|tabela errada\b|era o (?:consignat|embarcador))/i;

export function pareceCorrecao(texto) {
  return CORRECAO.test(String(texto ?? "").trim());
}

export function pedidoCorrigidoDaConversa(mensagens) {
  const lista = Array.isArray(mensagens) ? mensagens : [];
  let indice = lista.findLastIndex(item => item?.role === "user");
  if (!pareceCorrecao(lista[indice]?.content)) return "";
  let respondeu = false;
  while (--indice >= 0) {
    const item = lista[indice];
    if (item?.role === "assistant" && String(item.content ?? "").trim()) respondeu = true;
    if (item?.role !== "user") continue;
    if (!respondeu) return "";
    if (!pareceCorrecao(item.content)) return String(item.content ?? "");
    respondeu = false;
  }
  return "";
}

function areaAprendizado(visao) {
  return visao === "tudo" ? "admin" : String(visao || "geral");
}

export function registrarCorrecao(email, pergunta, correcao, visao = "") {
  const dono = emailDe(email);
  const pedido = String(pergunta ?? "").trim().slice(0, 240);
  const texto = String(correcao ?? "").trim().slice(0, 400);
  if (!dono || !pedido || !texto) return;
  const area = visao ? areaAprendizado(visao) : "";
  db.prepare(`INSERT INTO correcoes (email, visao, pergunta, correcao, criado)
    SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (
      SELECT 1 FROM correcoes WHERE id = (SELECT MAX(id) FROM correcoes WHERE email = ? AND visao = ? AND pergunta = ?)
        AND correcao = ?
    )`).run(dono, area, pedido, texto, agora(), dono, area, pedido, texto);
}

export function correcoesRecentes(email) {
  return db
    .prepare(`SELECT pergunta, correcao FROM correcoes WHERE email = ? ORDER BY id DESC LIMIT 8`)
    .all(emailDe(email));
}

const PROCESSO = /\b[a-z]{1,4}\d{2,6}-\d{2}\b/gi;
const DATA = /\b\d{2}\/\d{2}\/\d{4}\b/g;

function variaveisDa(pergunta) {
  const texto = String(pergunta ?? "");
  return { processos: texto.match(PROCESSO) ?? [], datas: texto.match(DATA) ?? [] };
}

function chavePergunta(pergunta) {
  return String(pergunta ?? "")
    .replace(PROCESSO, "{processo}")
    .replace(DATA, "{data}")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .slice(0, 240);
}

function trocarValores(valor, trocar) {
  if (typeof valor === "string") return trocar(valor);
  if (Array.isArray(valor)) return valor.map((item) => trocarValores(item, trocar));
  if (valor && typeof valor === "object") return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, trocarValores(v, trocar)]));
  return valor;
}

function semProcessoForaDaPergunta(ferramentas, pergunta) {
  const citados = new Set(variaveisDa(pergunta).processos.map((numero) => numero.toUpperCase()));
  return trocarValores(ferramentas, (texto) =>
    texto.replace(/\b[a-z]{1,4}\d{2,6}-\d{2}\b/gi, (numero) => (citados.has(numero.toUpperCase()) ? numero : "")),
  );
}

function comMarcadores(ferramentas, pergunta) {
  const { processos, datas } = variaveisDa(pergunta);
  return trocarValores(ferramentas, (texto) => {
    let saida = texto;
    processos.forEach((numero, i) => (saida = saida.replace(new RegExp(numero.replace(/[-]/g, "\\-"), "gi"), `{processo${i}}`)));
    datas.forEach((data, i) => (saida = saida.split(data).join(`{data${i}}`)));
    return saida;
  });
}

function semMarcadores(ferramentas, pergunta) {
  const { processos, datas } = variaveisDa(pergunta);
  let incompleta = false;
  const lista = trocarValores(ferramentas, (texto) =>
    texto.replace(/\{(processo|data)(\d+)\}/g, (_, tipo, i) => {
      const valor = (tipo === "processo" ? processos : datas)[Number(i)];
      if (!valor) incompleta = true;
      return tipo === "processo" ? String(valor ?? "").toUpperCase() : String(valor ?? "");
    }),
  );
  return incompleta ? null : lista;
}

const PARADA = new Set([
  "que", "para", "com", "dos", "das", "uma", "uns", "nas", "nos", "por", "como", "mais",
  "este", "esta", "isso", "essa", "esse", "nao", "qual", "quais", "sobre", "pelo", "pela",
  "seus", "suas", "meu", "minha", "voce", "sem", "tem", "ter", "foi", "sao", "uma",
]);

function palavras(texto) {
  return new Set(
    String(texto ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .split(/[^a-z0-9{}]+/)
      .filter((p) => p.length > 2 && !PARADA.has(p)),
  );
}

function parecido(a, b) {
  const x = palavras(a);
  const y = palavras(b);
  if (!x.size || !y.size) return 0;
  let comum = 0;
  for (const p of x) if (y.has(p)) comum += 1;
  return comum / (x.size + y.size - comum);
}

function encaixam(receita, pergunta) {
  const precisa = (texto, marca) => texto.includes(`{${marca}`);
  return (
    precisa(receita, "processo") === precisa(pergunta, "processo") &&
    precisa(receita, "data") === precisa(pergunta, "data")
  );
}

export function guardarReceitaServidor(email, visao, pergunta, ferramentasBrutas) {
  const chave = chavePergunta(pergunta);
  const lista = comMarcadores(
    semProcessoForaDaPergunta((Array.isArray(ferramentasBrutas) ? ferramentasBrutas : [])
      .filter(item => LEITURAS_APRENDIDAS.has(item?.nome)).slice(0, 8), pergunta),
    pergunta,
  );
  if (!chave || !lista.length) return;
  const area = areaAprendizado(visao);
  const json = JSON.stringify(lista);
  db.prepare(
    `INSERT INTO receitas (visao, chave, email, ferramentas, vezes, atualizado)
     VALUES (?, ?, ?, ?, 1, ?)
     ON CONFLICT(visao, chave) DO UPDATE SET
       ferramentas = excluded.ferramentas,
       email = excluded.email,
       vezes = CASE
         WHEN receitas.ferramentas = excluded.ferramentas THEN vezes + 1
         ELSE 1
       END,
       atualizado = excluded.atualizado`,
  ).run(area, chave, emailDe(email), json, agora());
}

function lerReceita(linha, pergunta) {
  if (!linha || Number(linha.vezes) < 1) return null;
  try {
    const lista = JSON.parse(linha.ferramentas);
    return Array.isArray(lista) && lista.length ? semMarcadores(lista, pergunta) : null;
  } catch {
    return null;
  }
}

export function receitaServidor(email, visao, pergunta) {
  const chave = chavePergunta(pergunta);
  if (!chave) return null;
  const area = areaAprendizado(visao);
  const exata = db
    .prepare(`SELECT ferramentas, vezes FROM receitas WHERE visao = ? AND chave = ? AND email = ? AND vezes >= 1`)
    .get(area, chave, emailDe(email));
  const lista = lerReceita(exata, pergunta)?.filter(item => LEITURAS_APRENDIDAS.has(item?.nome)) ?? null;
  const pedeFicha = /\bresumo\b/i.test(String(pergunta ?? "")) || (/\bresum(?:a|e|ir)\b/i.test(String(pergunta ?? "")) && /\bprocesso\b/i.test(String(pergunta ?? "")));
  if (Array.isArray(lista) && lista.some((item) => item?.nome === "resumo_processo") && !pedeFicha) return null;
  return lista;
}

export function registrarAvaliacao(email, { visao, pergunta, resposta, nota, comentario }) {
  const dono = emailDe(email);
  const pedido = String(pergunta ?? "").trim().slice(0, 240);
  const valor = Number(nota) > 0 ? 1 : -1;
  if (!dono || !pedido) throw new Error("Avaliação sem pergunta.");
  const texto = String(comentario ?? "").trim().slice(0, 400);
  db.prepare(
    `INSERT INTO avaliacoes (email, visao, pergunta, resposta, nota, comentario, criado) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(dono, areaAprendizado(visao), pedido, String(resposta ?? "").slice(0, 600), valor, texto, agora());
  if (valor < 0 && texto) registrarCorrecao(dono, pedido, texto, visao);
  const chave = chavePergunta(pedido);
  const area = areaAprendizado(visao);
  if (valor > 0) {
    db.prepare(`UPDATE receitas SET vezes = vezes + 2, atualizado = ? WHERE visao = ? AND chave = ? AND email = ? AND vezes >= 1`).run(agora(), area, chave, dono);
  }
  if (valor < 0) {
    db.prepare(`UPDATE receitas SET vezes = MAX(vezes - 3, 0), atualizado = ? WHERE visao = ? AND chave = ? AND email = ?`).run(agora(), area, chave, dono);
  }
  limparCacheAprendizado();
}

export function revisarAvaliacoes(dias = 7) {
  const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000).toISOString();
  return db
    .prepare(
      `SELECT email, visao, pergunta, resposta, nota, comentario, criado FROM avaliacoes WHERE criado >= ? AND nota < 0 ORDER BY id DESC LIMIT 40`,
    )
    .all(desde);
}

const PROCESSO_FAVORITO = /^[A-Z]{1,4}\d{2,6}-\d{2}$/;

export function listarFavoritos(email, incluirAcompanhamento = false) {
  return db
    .prepare(`SELECT processo, criado, ultimo_acompanhamento FROM favoritos WHERE email = ? ORDER BY criado DESC LIMIT 8`)
    .all(emailDe(email))
    .map((linha) => ({ processo: String(linha.processo), criado: String(linha.criado),
      ...(incluirAcompanhamento ? { ultimoAcompanhamento: linha.ultimo_acompanhamento } : {}) }));
}

export function camposLogDosFavoritos(email) {
  return db.prepare("SELECT processo, campos_log FROM favoritos WHERE email = ? AND campos_log <> '{}' ORDER BY criado DESC LIMIT 8")
    .all(emailDe(email)).map((linha) => ({ processo: linha.processo, campos: JSON.parse(linha.campos_log) }));
}

export function salvarCamposLog(email, processo, campos, acrescentar = false) {
  const conta = emailDe(email);
  const atual = db.prepare("SELECT campos_log FROM favoritos WHERE email = ? AND processo = ?").get(conta, processo);
  if (!atual && !campos.length) return;
  if (!atual) salvarFavorito(email, processo);
  const anteriores = atual ? JSON.parse(atual.campos_log) : {};
  const registro = Object.fromEntries(campos.map((campo) => [campo, anteriores[campo] ?? agora()]));
  if (acrescentar) Object.assign(registro, anteriores);
  db.prepare("UPDATE favoritos SET campos_log = ? WHERE email = ? AND processo = ?").run(JSON.stringify(registro), conta, processo);
}

export function salvarFavorito(email, processo, ultimoAcompanhamento = null) {
  const numero = String(processo ?? "").trim().toUpperCase();
  if (!PROCESSO_FAVORITO.test(numero)) throw new Error("Informe o número do processo, como IM5328-26.");
  const conta = emailDe(email);
  db.prepare(`INSERT INTO favoritos (email, processo, criado, ultimo_acompanhamento) VALUES (?, ?, ?, ?) ON CONFLICT(email, processo) DO NOTHING`)
    .run(conta, numero, agora(), ultimoAcompanhamento);
  const antigos = db.prepare(`SELECT processo FROM favoritos WHERE email = ? ORDER BY criado DESC`).all(conta);
  for (const item of antigos.slice(8)) {
    db.prepare(`DELETE FROM favoritos WHERE email = ? AND processo = ?`).run(conta, item.processo);
  }
  return listarFavoritos(email);
}

export function apagarFavorito(email, processo) {
  const numero = String(processo ?? "").trim().toUpperCase();
  db.prepare(`DELETE FROM favoritos WHERE email = ? AND processo = ?`).run(emailDe(email), numero);
  return listarFavoritos(email);
}

export function placarAvaliacoes(dias = 30) {
  const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000).toISOString();
  return db
    .prepare(
      `SELECT visao, SUM(CASE WHEN nota > 0 THEN 1 ELSE 0 END) AS boas, SUM(CASE WHEN nota < 0 THEN 1 ELSE 0 END) AS ruins
       FROM avaliacoes WHERE criado >= ? GROUP BY visao ORDER BY visao`,
    )
    .all(desde);
}

export function listarGlossario() {
  return db.prepare(`SELECT termo, significado FROM glossario ORDER BY termo`).all();
}

export function inventarioAprendizado(email, limite = 12) {
  const quantidade = Math.max(1, Math.min(200, Number(limite) || 12));
  const setores = db.prepare(`
    SELECT visao, 'receitas' AS tipo, COUNT(*) AS total FROM receitas GROUP BY visao
    UNION ALL
    SELECT visao, 'observações' AS tipo, COUNT(*) AS total FROM observacoes GROUP BY visao
    UNION ALL
    SELECT visao, 'correções' AS tipo, COUNT(*) AS total FROM correcoes GROUP BY visao
    ORDER BY visao, tipo`).all();
  const receitas = db.prepare("SELECT visao, chave, ferramentas, vezes, atualizado FROM receitas ORDER BY atualizado DESC LIMIT ?").all(quantidade)
    .map(({ ferramentas, ...registro }) => {
      let nomes = [];
      try {
        const etapas = JSON.parse(ferramentas);
        if (Array.isArray(etapas)) nomes = etapas.map(etapa => etapa?.nome).filter(nome => typeof nome === "string" && /^[a-z0-9_]{1,60}$/.test(nome));
      } catch { /* a receita legada continua visível sem as etapas */ }
      return { ...registro, ferramentas: nomes };
    });
  return {
    setores,
    glossario: listarGlossario(),
    preferencias: listarPreferencias(email),
    correcoes: db.prepare("SELECT visao, pergunta, correcao, criado FROM correcoes WHERE email = ? ORDER BY id DESC LIMIT ?").all(emailDe(email), quantidade),
    observacoes: db.prepare("SELECT visao, licao, atualizado FROM observacoes ORDER BY atualizado DESC LIMIT ?").all(quantidade),
    receitas,
  };
}

export function salvarGlossario(termo, significado) {
  const chave = String(termo ?? "").trim().toLowerCase();
  const texto = String(significado ?? "").trim();
  if (!chave || !texto) throw new Error("Informe o termo e o significado.");
  db.prepare(
    `INSERT INTO glossario (termo, significado) VALUES (?, ?)
     ON CONFLICT(termo) DO UPDATE SET significado = excluded.significado`,
  ).run(chave, texto);
  return listarGlossario();
}

export function apagarGlossario(termo) {
  db.prepare(`DELETE FROM glossario WHERE termo = ?`).run(String(termo ?? "").trim().toLowerCase());
  return listarGlossario();
}

export function registrarUsoVisao(visao, tabela, campo = "") {
  const nome = String(tabela ?? "").trim();
  if (!nome) return;
  const area = String(visao || "geral");
  db.prepare(
    `INSERT INTO uso_tabela (visao, tabela, vezes, campo) VALUES (?, ?, 1, ?)
     ON CONFLICT(visao, tabela) DO UPDATE SET vezes = vezes + 1, campo = CASE WHEN excluded.campo != '' THEN excluded.campo ELSE campo END`,
  ).run(area, nome, String(campo ?? ""));
}

export function ordenarTabelas(visao, tabelas) {
  const uso = new Map(
    db.prepare(`SELECT tabela, vezes FROM uso_tabela WHERE visao = ? ORDER BY vezes DESC`).all(String(visao || "geral")).map((linha) => [linha.tabela, linha.vezes]),
  );
  return [...tabelas].sort((a, b) => (uso.get(b) ?? 0) - (uso.get(a) ?? 0) || String(a).localeCompare(String(b)));
}

export function registrarFalha(email, visao, pergunta, motivo) {
  const pedido = String(pergunta ?? "").trim().slice(0, 240);
  if (!pedido) return;
  db.prepare(`INSERT INTO falhas (email, visao, pergunta, motivo, criado) VALUES (?, ?, ?, ?, ?)`).run(
    emailDe(email),
    String(visao || "geral"),
    pedido,
    String(motivo ?? "").slice(0, 300),
    agora(),
  );
}

const FALHA_RESPOSTA = /n[aã]o consegui|n[aã]o encontrei|n[aã]o vou listar|n[aã]o retornou|n[aã]o devolveu|n[aã]o encontrado|nenhum(?:a)? (?:registro|linha)|sem (?:registros|resultados)/i;

function retornoUtil(conteudo) {
  const texto = conteudo.trim();
  if (!texto || /^(?:erro\s*:|esta consulta j[aá] foi executada)/i.test(texto)) return false;
  try {
    const dados = JSON.parse(texto);
    return !dados?.erro && !dados?.previa && dados?.ok !== false &&
      (!Array.isArray(dados?.linhas) || dados.linhas.length > 0);
  } catch {
    return true;
  }
}

function argsDaChamada(bruto) {
  if (bruto && typeof bruto === "object") return bruto;
  try {
    const lido = JSON.parse(String(bruto || "{}"));
    return lido && typeof lido === "object" ? lido : {};
  } catch {
    return {};
  }
}

function tabelasDoTexto(texto) {
  const achadas = new Set();
  const fonte = String(texto || "");
  for (const item of fonte.matchAll(/\b(?:FROM|JOIN)\s+(?:dbo\.)?([A-Za-z_][\w]*)/gi)) achadas.add(item[1]);
  for (const item of fonte.matchAll(/"tabela"\s*:\s*"([A-Za-z_][\w]*)"/gi)) achadas.add(item[1]);
  return [...achadas];
}

export function licoesDaConversa(mensagens) {
  const lista = Array.isArray(mensagens) ? mensagens : [];
  const turnos = [];
  let atual = null;
  for (const mensagem of lista) {
    if (mensagem?.role === "user") {
      if (atual) turnos.push(atual);
      atual = { pergunta: String(mensagem.content || ""), chamadas: [], resultados: new Map(), resposta: "" };
      continue;
    }
    if (!atual) continue;
    if (mensagem?.role === "assistant") {
      for (const chamada of mensagem.tool_calls || []) {
        atual.chamadas.push({
          id: chamada.id,
          nome: chamada.function?.name || "",
          args: argsDaChamada(chamada.function?.arguments),
        });
      }
      const texto = String(mensagem.content || "").trim();
      if (texto) atual.resposta = texto;
    }
    if (mensagem?.role === "tool") atual.resultados.set(mensagem.tool_call_id, String(mensagem.content || ""));
  }
  if (atual) turnos.push(atual);
  return turnos.map(turno => {
    const uteis = turno.chamadas.filter((chamada) => {
      return LEITURAS_APRENDIDAS.has(chamada.nome) && retornoUtil(turno.resultados.get(chamada.id) || "");
    });
    const tabelas = [...new Set(uteis.flatMap((chamada) => tabelasDoTexto(turno.resultados.get(chamada.id))))];
    return {
      pergunta: turno.pergunta,
      ferramentas: uteis.map((chamada) => ({ nome: chamada.nome, args: chamada.args })),
      tabelas,
      falhou: !turno.resposta.trim() || FALHA_RESPOSTA.test(turno.resposta),
    };
  }).filter((item) => item.pergunta.trim() && !pareceCorrecao(item.pergunta) && item.ferramentas.length &&
    !/^(?:Consulte o banco|Consulte de novo|Não liste nomes|LISTA COMPLETA|AUTOAVALIAÇÃO)/i.test(item.pergunta));
}

function textoLicao(item) {
  const nomes = [...new Set(item.ferramentas.map((ferramenta) => ferramenta.nome))].join(", ");
  const tabelas = item.tabelas.length ? ` Tabelas: ${item.tabelas.join(", ")}.` : "";
  return `Ferramentas: ${nomes}.${tabelas}`.slice(0, 500);
}

export function observarConversa(email, visao, mensagens) {
  const area = areaAprendizado(visao);
  const licoes = licoesDaConversa(mensagens);
  const gravar = db.prepare(
    `INSERT INTO observacoes (visao, chave, licao, atualizado) VALUES (?, ?, ?, ?)
     ON CONFLICT(visao, chave) DO UPDATE SET licao = excluded.licao, atualizado = excluded.atualizado`,
  );
  let mudou = false;
  for (const item of licoes) {
    if (item.falhou) continue;
    const chave = chavePergunta(item.pergunta);
    if (!chave) continue;
    const licao = textoLicao(item);
    const guardada = db.prepare(`SELECT licao FROM observacoes WHERE visao = ? AND chave = ?`).get(area, chave);
    if (guardada?.licao === licao) continue;
    gravar.run(area, chave, licao, agora());
    guardarReceitaServidor(email, area, item.pergunta, item.ferramentas);
    for (const tabela of item.tabelas) registrarUsoVisao(area, tabela);
    mudou = true;
  }
  if (mudou) limparCacheAprendizado();
  return licoes.filter((item) => !item.falhou).length;
}

function comunsDe(a, b) {
  const x = palavras(a);
  const y = palavras(b);
  let n = 0;
  for (const p of x) if (y.has(p)) n += 1;
  return n;
}

export function escolherAutocorrecoes(pergunta, linhas, email = "") {
  const dono = emailDe(email);
  if (!dono) return [];
  const normalizar = valor => String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/\s+/g, " ").trim().replace(/[?.!]+$/, "");
  const pedido = normalizar(pergunta);
  const qualificadores = texto => texto.match(/\b(?:sem|exceto|nao|embarque|desembarque|previst[oa]|real|realizad[oa]|hoje|ontem|amanha)\b/g)?.join() ?? "";
  const vistos = new Set();
  return (Array.isArray(linhas) ? linhas : [])
    .filter(item => emailDe(item?.email) === dono && String(item.comentario ?? "").trim())
    .flatMap(item => {
      const comparado = normalizar(item.pergunta);
      if (!comparado || vistos.has(comparado)) return [];
      vistos.add(comparado);
      if (pedido === comparado) return [{ ...item, nota: 1 }];
      const referencias = texto => texto.match(/\b[a-z]{1,4}\d{2,6}-\d{2}\b|\d+/g)?.join() ?? "";
      const nota = parecido(pedido, comparado);
      return nota >= 0.5 && comunsDe(pedido, comparado) >= 3 &&
        referencias(pedido) === referencias(comparado) && qualificadores(pedido) === qualificadores(comparado)
        ? [{ ...item, nota }] : [];
    })
    .sort((a, b) => b.nota - a.nota)
    .slice(0, 1);
}

export function textoDasAutocorrecoes(itens) {
  const lista = Array.isArray(itens) ? itens : [];
  if (!lista.length) return "";
  const linhas = ["CORREÇÃO ANTERIOR DESTA CONTA: aplique quando couber ao pedido atual. Uma correção é contexto, não uma fonte de fatos. Consulte os dados e respeite o escopo atual."];
  for (const item of lista) {
    linhas.push(JSON.stringify({ pedido: item.pergunta, correcao: item.comentario }));
  }
  return linhas.join("\n");
}

export function textoDasCorrecoes({ email, visao, mensagens, usarMemoria = true }) {
  const ultima = mensagens.findLast(item => item?.role === "user")?.content ?? "";
  const corrigido = pedidoCorrigidoDaConversa(mensagens);
  if (corrigido) {
    return "CORREÇÃO NO PEDIDO ATUAL: retome o pedido anterior conforme a alteração explícita da última mensagem. " +
      "Preserve as partes que continuam válidas. Confirme os fatos na fonte autorizada e refaça o recorte se necessário.\n" +
      JSON.stringify({ pedido: corrigido, correcao: ultima });
  }
  if (!usarMemoria) return "";
  const area = areaAprendizado(visao);
  const linhas = db.prepare(`SELECT email, pergunta, correcao AS comentario FROM correcoes
    WHERE email = ? AND (visao IN (?, ?) OR (visao = '' AND ? != 'pessoal')) ORDER BY id DESC LIMIT 80`)
    .all(emailDe(email), area, area === "admin" ? "tudo" : area, area);
  return textoDasAutocorrecoes(escolherAutocorrecoes(ultima, linhas, email));
}

export function revisarFalhas(dias = 7) {
  const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000).toISOString();
  return db
    .prepare(
      `SELECT email, visao, pergunta, motivo, criado FROM falhas WHERE criado >= ? ORDER BY id DESC LIMIT 40`,
    )
    .all(desde);
}

export function resumoDaConversa(mensagens) {
  const lista = Array.isArray(mensagens) ? mensagens : [];
  const perguntas = lista.filter((m) => m.role === "user" && m.content).slice(-3);
  const ultima = [...lista].reverse().find((m) => m.role === "assistant" && String(m.content ?? "").trim());
  if (!perguntas.length) return "";
  const linhas = ["CONTEXTO DESTA CONVERSA (não pergunte de novo o que já está aqui):"];
  for (const item of perguntas) linhas.push(`- Pedido: ${String(item.content).replace(/\s+/g, " ").slice(0, 180)}`);
  if (ultima) linhas.push(`- Última resposta: ${String(ultima.content).replace(/\s+/g, " ").slice(0, 220)}`);
  return linhas.join("\n");
}

const EXEMPLOS = {
  inside: [
    "Pendências da semana → pendencias { escopo: semana }.",
    "Proposta do processo → proposta_processo { numero }.",
    "Lista de propostas de ontem, de hoje ou deste mês → propostas_periodo { quando, situacao }.",
    "Ficha do cliente, ouro, prata, bronze ou se paga em dia → processos_abertos_cliente { cliente }.",
    "Relacionamento dos clientes ouro, prata e bronze → relacionamento_clientes { nivel }. Copie os blocos encarte.",
    "Meu dia → meu_dia {}.",
    "Ficha de um processo → ficha_processo { numero }.",
  ],
  comercial: [
    "Ficha do cliente, ouro, prata, bronze ou se paga em dia → processos_abertos_cliente { cliente }.",
    "Relacionamento dos clientes ouro, prata e bronze → relacionamento_clientes { nivel }. Copie os blocos encarte.",
    "Comissão deste mês → comissao_periodo {}.",
    "Proposta do processo → proposta_processo { numero }.",
    "Lista de propostas de ontem, de hoje ou deste mês → propostas_periodo { quando, situacao }.",
    "Pendências da semana → pendencias { escopo: semana }.",
    "Pendências do inside → atividades_pendentes { setor: inside }.",
    "Meu dia → meu_dia {}.",
  ],
  operacional: [
    "Meu dia → meu_dia {}.",
    "Ficha de um processo → ficha_processo { numero }.",
    "Prazos dos próximos 7 dias → prazos { dias: 7 }.",
    "Processos parados há 7 dias → processos_parados { dias: 7 }.",
    "Rota do navio de um processo → rota_processo { numero }.",
    "Followup de um processo → modelo_followup { numero }. Copie o bloco modelo.",
    "E-mail de uma atividade → email_atividade { nome, numero }. Copie o bloco email.",
  ],
  documental: [
    "Meu dia → meu_dia {}.",
    "Followup de um processo → modelo_followup { numero }. Copie o bloco modelo.",
    "E-mail de uma atividade → email_atividade { nome, numero }. Copie o bloco email.",
    "Fila do documental CE → documental_ce { foco: fila, caso: ce }.",
    "Fila do documental IM → documental_ce { foco: fila, caso: im }.",
  ],
  financeiro: [
    "Meu dia → meu_dia {}.",
    "Painel do mês → painel_financeiro {}. Ele inclui o relacionamento do cliente.",
    "Ficha do cliente, ouro, prata, bronze ou se paga em dia → processos_abertos_cliente { cliente }.",
    "Relacionamento dos clientes ouro, prata e bronze → relacionamento_clientes { nivel }. Copie os blocos encarte.",
    "Taxas de um processo → taxas_processo { numero }.",
    "Comissão do mês → comissao_periodo {}.",
    "Prazos em 7 dias → prazos { dias: 7 }.",
    "Passagem aérea, melhor preço para uma data e um destino → passagens_aereas { destino, data_embarque, origem }.",
  ],
  ti: [
    "Meu dia → meu_dia {}.",
    "Painel das últimas 24 horas → painel_ti { horas: 24 }.",
    "Log recente → log_recente { horas: 24 }.",
    "Container duplicado ou quem incluiu o item de carga → explicar_itens_carga { numero }. No resumo, copie o texto inteiro.",
    "Campo livre de um processo, como OMBL → explicar_campo_livre { numero, identificador, grupo }. Copie o texto inteiro.",
  ],
  atividades: [
    "Projeto de tarefas de um modal → projeto_tarefas { modalidade }.",
    "Projeto de tarefas de um processo → projeto_tarefas { numero }.",
    "Monitoramentos de campo → monitores_campo { modalidade } ou { numero }.",
    "Gatilhos da atividade → gatilhos_atividade { modalidade } ou { numero }.",
    "Mandar o bot ler, preencher ou clicar um botão da faixa de Ações → comando_bot { acao, numero, codigo, campo, valor, caminho, botao }. Concluir, restaurar, cancelar, iniciar e encerrar são acao. Se o botão for outro, mande botao com o texto. O bot lê a faixa. Copie o texto. Se pedir campos, pergunte os valores, preencha cada um e tente de novo. Se pedir um caminho, copie a pergunta e não escolha. Preencher não grava no banco.",
    "O que o bot já aprendeu → aprendizado_bot {}.",
  ],
  geral: ["Resumo de um processo → resumo_processo { numero }."],
};

function caminhosAprendidos(visao, pergunta) {
  const chave = chavePergunta(pergunta);
  if (!chave) return [];
  return db
    .prepare(`SELECT chave, ferramentas, vezes FROM receitas WHERE visao = ? AND vezes >= 1 ORDER BY vezes DESC LIMIT 80`)
    .all(areaAprendizado(visao))
    .filter((item) => encaixam(item.chave, chave))
    .map((item) => ({ ...item, nota: parecido(chave, item.chave) }))
    .filter((item) => item.nota >= 0.55)
    .sort((a, b) => b.nota - a.nota || b.vezes - a.vezes)
    .slice(0, 4);
}

function textoDaReceita(ferramentas) {
  try {
    const lista = JSON.parse(ferramentas);
    if (!Array.isArray(lista)) return "";
    return lista.map(item => item?.nome).filter(nome => LEITURAS_APRENDIDAS.has(nome)).slice(0, 3).join(" e depois ");
  } catch {
    return "";
  }
}

export function textoAprendizado({ email, visao, mensagens }) {
  const lista = Array.isArray(mensagens) ? mensagens : [];
  const pergunta = lista.findLast((m) => m.role === "user")?.content ?? "";
  const linhas = [textoFixoAprendizado(email, visao), textoDasCorrecoes({ email, visao, mensagens: lista })];
  const caminhos = caminhosAprendidos(visao, pergunta);
  const sugestoes = [...new Set(caminhos.map(item => textoDaReceita(item.ferramentas)).filter(Boolean))];
  if (sugestoes.length) linhas.push("Ferramentas de leitura usadas em pedidos parecidos. Escolha pelas evidências e monte os argumentos a partir do pedido atual:", ...sugestoes);
  const glossario = glossarioRelevante(pergunta);
  if (glossario.length) {
    linhas.push("GLOSSÁRIO DO NEGÓCIO:");
    for (const item of glossario) linhas.push(`- ${item.termo}: ${item.significado}`);
  }
  const resumo = resumoDaConversa(lista);
  if (resumo) linhas.push(resumo);
  return linhas.filter(Boolean).join("\n");
}

function glossarioRelevante(pergunta) {
  const glossario = listarGlossario();
  if (glossario.length <= 12) return glossario;
  const texto = ` ${String(pergunta ?? "").toLowerCase()} `;
  return glossario.filter((item) => new RegExp(`[^\\p{L}]${item.termo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^\\p{L}]`, "u").test(texto));
}

function textoFixoAprendizado(email, visao) {
  const chave = `${emailDe(email)}|${visao || "geral"}|${versaoMemoria()}`;
  const salvo = cacheAprendizado.get(chave);
  if (salvo && Date.now() - salvo.em < VALIDADE_CACHE) return salvo.texto;
  const linhas = [];
  const preferencias = listarPreferencias(email);
  if (preferencias.length) {
    linhas.push("PREFERÊNCIAS DESTA PESSOA (siga sempre):");
    for (const item of preferencias) {
      const regra = item.observacao || [item.tabela && `tabela ${item.tabela}`, item.campo && `campo ${item.campo}`].filter(Boolean).join(", ");
      linhas.push(`- ${item.termo || "pedido"}: ${regra}`);
    }
  }
  const exemplos = EXEMPLOS[visao] ?? EXEMPLOS.geral;
  linhas.push("EXEMPLOS QUE JÁ FUNCIONAM NESTA VISÃO (use a ferramenta pronta quando a pergunta for parecida):");
  for (const item of exemplos) linhas.push(`- ${item}`);
  const usadas = db
    .prepare(`SELECT tabela, vezes, campo FROM uso_tabela WHERE visao = ? ORDER BY vezes DESC LIMIT 8`)
    .all(String(visao || "geral"));
  if (usadas.length) {
    linhas.push("TABELAS MAIS USADAS NESTA VISÃO (prefira estas se houver dúvida):");
    for (const item of usadas) linhas.push(`- ${item.tabela} (${item.vezes}x${item.campo ? `, campo ${item.campo}` : ""})`);
  }
  linhas.push(
    "SE NÃO SOUBER: consulta vazia ou ambígua não autoriza inventar tabela nem dado. " +
      "Diga que não encontrou e peça só o que falta: processo, período ou cliente. Uma pergunta curta.",
  );
  linhas.push(textoMemoria());
  const texto = linhas.join("\n");
  cacheAprendizado.set(chave, { texto, em: Date.now() });
  return texto;
}
