import { createHash } from "node:crypto";
import { destinoSqlPrincipal } from "./ambienteHeadcargo.js";
import { palavrasDoPedido } from "./consultas.js";
import { abrirSqlite } from "./sqlite.js";

const intervaloMinutos = 15;
const intervaloMs = intervaloMinutos * 60_000;
const limiteHistorico = 30;
const identificador = /^[a-z_][a-z0-9_]{0,127}$/i;

const SQL_COLUNAS = `SELECT T.name AS tabela, C.name AS coluna, Y.name AS tipo, C.max_length AS tamanho,
  C.precision AS precisao, C.scale AS escala, C.is_nullable AS aceitaNulo,
  CASE WHEN EXISTS (
    SELECT 1 FROM sys.indexes I JOIN sys.index_columns IC ON IC.object_id = I.object_id AND IC.index_id = I.index_id
    WHERE I.object_id = T.object_id AND I.is_primary_key = 1 AND IC.column_id = C.column_id
  ) THEN 1 ELSE 0 END AS chavePrimaria
  FROM sys.tables T JOIN sys.columns C ON C.object_id = T.object_id
  JOIN sys.types Y ON Y.user_type_id = C.user_type_id
  WHERE T.schema_id = SCHEMA_ID(N'dbo') AND T.is_ms_shipped = 0
  ORDER BY T.name, C.column_id`;

const SQL_RELACOES = `SELECT FK.name AS nome, O.name AS origem, D.name AS destino,
  C.name AS coluna, R.name AS referencia, FK.is_disabled AS desativada, FK.is_not_trusted AS naoValidada
  FROM sys.foreign_keys FK
  JOIN sys.foreign_key_columns F ON F.constraint_object_id = FK.object_id
  JOIN sys.tables O ON O.object_id = FK.parent_object_id
  JOIN sys.tables D ON D.object_id = FK.referenced_object_id
  JOIN sys.columns C ON C.object_id = O.object_id AND C.column_id = F.parent_column_id
  JOIN sys.columns R ON R.object_id = D.object_id AND R.column_id = F.referenced_column_id
  WHERE O.schema_id = SCHEMA_ID(N'dbo') AND D.schema_id = SCHEMA_ID(N'dbo')
  ORDER BY O.name, FK.name, F.constraint_column_id`;

let db;
let emCurso;
let cache;

function chaveDoBanco() {
  const { servidor, banco, usuario, senha, instancia, porta } = destinoSqlPrincipal();
  if (!servidor?.trim() || !banco?.trim() || !usuario?.trim() || !senha) return "";
  const alvo = [servidor.toLowerCase(), porta || "1433", instancia?.toLowerCase() || "", banco, usuario].map(valor => valor.trim());
  return createHash("sha256").update(JSON.stringify(alvo)).digest("hex");
}

function bancoLocal() {
  if (!db) {
    db = abrirSqlite("catalogo.sqlite");
    db.exec(`CREATE TABLE IF NOT EXISTS monitor_catalogo (
      destino TEXT PRIMARY KEY, tentativa TEXT NOT NULL, verificado TEXT NOT NULL DEFAULT '',
      falha TEXT NOT NULL DEFAULT '', assinatura TEXT NOT NULL DEFAULT '',
      estrutura TEXT NOT NULL DEFAULT '', mudancas TEXT NOT NULL DEFAULT '[]'
    )`);
  }
  return db;
}

function lerEstado(destino) {
  return bancoLocal().prepare("SELECT * FROM monitor_catalogo WHERE destino = ?").get(destino);
}

function lerEstrutura(registro) {
  if (!registro?.estrutura) return null;
  if (cache?.destino !== registro.destino || cache.assinatura !== registro.assinatura) {
    cache = { destino: registro.destino, assinatura: registro.assinatura, valor: JSON.parse(registro.estrutura) };
  }
  return cache.valor;
}

function montarEstrutura(colunas, chaves) {
  const tabelas = new Map();
  for (const { tabela, ...coluna } of colunas) {
    if (!tabelas.has(tabela)) tabelas.set(tabela, { nome: tabela, colunas: [] });
    tabelas.get(tabela).colunas.push(coluna);
  }
  if (!tabelas.size) throw new Error("O catálogo não retornou tabelas visíveis em dbo.");
  const relacoes = new Map();
  for (const { nome, origem, destino, coluna, referencia, desativada, naoValidada } of chaves) {
    if (!tabelas.get(origem)?.colunas.some(campo => campo.coluna === coluna) ||
        !tabelas.get(destino)?.colunas.some(campo => campo.coluna === referencia)) {
      throw new Error("O catálogo mudou durante a leitura das chaves estrangeiras.");
    }
    const chave = `${origem}.${nome}`;
    if (!relacoes.has(chave)) relacoes.set(chave, { nome, origem, destino, ativa: !desativada, validada: !naoValidada, campos: [] });
    relacoes.get(chave).campos.push({ coluna, referencia });
  }
  return { tabelas: [...tabelas.values()], relacoes: [...relacoes.values()] };
}

function colunasAlteradas(antes, depois) {
  const anterior = new Map(antes.colunas.map(campo => [campo.coluna, JSON.stringify(campo)]));
  const atual = new Map(depois.colunas.map(campo => [campo.coluna, JSON.stringify(campo)]));
  return [...new Set([...anterior.keys(), ...atual.keys()])].filter(nome => anterior.get(nome) !== atual.get(nome));
}

function camposDaRelacao(relacao) {
  return relacao.campos.map(({ coluna, referencia }) => `${relacao.origem}.${coluna} = ${relacao.destino}.${referencia}`);
}

function registrarMudancas(antes, atual, quando) {
  if (!antes) return [];
  const mudancas = [];
  const comparar = (tipo, antigos, novos, chave, detalhar) => {
    const anterior = new Map(antigos.map(item => [chave(item), item]));
    const depois = new Map(novos.map(item => [chave(item), item]));
    for (const nome of new Set([...anterior.keys(), ...depois.keys()])) {
      const antigo = anterior.get(nome);
      const novo = depois.get(nome);
      if (JSON.stringify(antigo) === JSON.stringify(novo)) continue;
      const acao = !antigo ? "adicionada" : !novo ? "removida" : "alterada";
      mudancas.push({ tipo: `${tipo} ${acao}`, nome, detalhe: detalhar(antigo, novo), quando });
    }
  };
  comparar("Tabela", antes.tabelas, atual.tabelas, item => item.nome, (antigo, novo) => {
    if (!antigo || !novo) return `${(novo ?? antigo).colunas.length} colunas`;
    const campos = colunasAlteradas(antigo, novo);
    return campos.length ? campos.slice(0, 6).join(", ") : "Ordem das colunas atualizada";
  });
  comparar("Relação", antes.relacoes, atual.relacoes, item => `${item.origem}.${item.nome}`, (antigo, novo) => {
    const relacao = novo ?? antigo;
    const estado = !relacao.ativa ? "desativada" : relacao.validada ? "validada" : "sem validação dos registros existentes";
    return `${camposDaRelacao(relacao).join(" e ")} · ${estado}`;
  });
  return mudancas;
}

function salvarLeitura(destino, tentativa, estrutura) {
  const conteudo = JSON.stringify(estrutura);
  const assinatura = createHash("sha256").update(conteudo).digest("hex");
  const banco = bancoLocal();
  banco.exec("BEGIN IMMEDIATE");
  try {
    const anterior = lerEstado(destino);
    let resumo = null;
    if (!anterior || anterior.tentativa <= tentativa) {
      const verificado = new Date().toISOString();
      if (anterior?.assinatura === assinatura) {
        banco.prepare("UPDATE monitor_catalogo SET tentativa=?, verificado=?, falha='' WHERE destino=?").run(tentativa, verificado, destino);
      } else {
        const mudancas = registrarMudancas(lerEstrutura(anterior), estrutura, verificado);
        const recentes = [...mudancas, ...JSON.parse(anterior?.mudancas ?? "[]")].slice(0, limiteHistorico);
        banco.prepare(`INSERT INTO monitor_catalogo (destino,tentativa,verificado,assinatura,estrutura,mudancas) VALUES (?,?,?,?,?,?)
          ON CONFLICT(destino) DO UPDATE SET tentativa=excluded.tentativa, verificado=excluded.verificado, falha='',
          assinatura=excluded.assinatura, estrutura=excluded.estrutura, mudancas=excluded.mudancas`)
          .run(destino, tentativa, verificado, assinatura, conteudo, JSON.stringify(recentes));
        resumo = { inicial: !anterior?.estrutura, tabelas: estrutura.tabelas.length, relacoes: estrutura.relacoes.length, mudancas: mudancas.length };
      }
    }
    banco.exec("COMMIT");
    return resumo;
  } catch (erro) {
    banco.exec("ROLLBACK");
    throw erro;
  }
}

async function lerSql(conectar) {
  const pool = await conectar();
  const ler = async texto => {
    const pedido = pool.request();
    const limite = setTimeout(() => pedido.cancel(), 20_000);
    try {
      return await pedido.query(texto);
    } finally {
      clearTimeout(limite);
    }
  };
  const [colunas, chaves] = await Promise.all([ler(SQL_COLUNAS), ler(SQL_RELACOES)]);
  return montarEstrutura(colunas.recordset, chaves.recordset);
}

export function atualizarCatalogo(conectar) {
  const destino = chaveDoBanco();
  if (!destino) return Promise.resolve(null);
  if (emCurso?.destino === destino) return emCurso.promessa;
  const tentativa = new Date().toISOString();
  const promessa = lerSql(conectar).then(estrutura => salvarLeitura(destino, tentativa, estrutura)).catch(erro => {
    bancoLocal().prepare(`INSERT INTO monitor_catalogo (destino,tentativa,falha) VALUES (?,?,?)
      ON CONFLICT(destino) DO UPDATE SET tentativa=excluded.tentativa, falha=excluded.falha
      WHERE monitor_catalogo.tentativa <= excluded.tentativa`).run(destino, tentativa, new Date().toISOString());
    throw erro;
  }).finally(() => { if (emCurso?.promessa === promessa) emCurso = undefined; });
  emCurso = { destino, promessa };
  return promessa;
}

const relacoesValidas = estrutura => estrutura.relacoes.filter(item => item.ativa && item.validada);

export function resumoCatalogo() {
  const destino = chaveDoBanco();
  const salvo = destino ? lerEstado(destino) : null;
  const estrutura = lerEstrutura(salvo);
  const relacoes = estrutura ? relacoesValidas(estrutura) : [];
  return {
    estado: !destino ? "inativo" : salvo?.falha ? "erro" : estrutura ? "ok" : "aguardando",
    intervaloMinutos, verificado: salvo?.verificado || null,
    tabelas: estrutura?.tabelas.length ?? 0,
    colunas: estrutura?.tabelas.reduce((soma, tabela) => soma + tabela.colunas.length, 0) ?? 0,
    relacoes: relacoes.length, mudancas: JSON.parse(salvo?.mudancas ?? "[]"),
    exemplos: relacoes.slice(0, 10).map(relacao => ({ origem: relacao.origem, destino: relacao.destino, campos: camposDaRelacao(relacao) })),
  };
}

export function iniciarMonitorCatalogo(conectar, registrar) {
  if (!chaveDoBanco()) return;
  let falhou = false;
  async function verificar() {
    try {
      const resumo = await atualizarCatalogo(conectar);
      if (resumo?.inicial) registrar(`Catálogo iniciado com ${resumo.tabelas} tabelas e ${resumo.relacoes} chaves estrangeiras`);
      else if (resumo?.mudancas) registrar(`${resumo.mudancas} alterações na estrutura do HeadCargo`);
      else if (falhou) registrar("Leitura do catálogo restabelecida");
      falhou = false;
    } catch {
      if (!falhou) registrar("Falha ao consultar a estrutura do HeadCargo");
      falhou = true;
    }
  }
  void verificar();
  setInterval(verificar, intervaloMs).unref();
}

export function textoCatalogo(termo, agora = Date.now()) {
  const destino = chaveDoBanco();
  const palavras = palavrasDoPedido(termo).map(palavra => palavra.replace(/s$/, ""));
  const refereProcesso = /\bprocessos?\b|\b[a-z]{1,4}\d{2,6}-\d{2}\b/i.test(termo);
  if (refereProcesso) palavras.push("house");
  if (!destino || !palavras.length) return "";
  const salvo = bancoLocal().prepare("SELECT assinatura, verificado, falha FROM monitor_catalogo WHERE destino = ?").get(destino);
  if (!salvo?.verificado || salvo.falha || agora - Date.parse(salvo.verificado) > 2 * intervaloMs) return "";
  const estrutura = cache?.destino === destino && cache.assinatura === salvo.assinatura ? cache.valor : lerEstrutura(lerEstado(destino));
  if (!estrutura) return "";
  const relacoes = relacoesValidas(estrutura);
  const principal = refereProcesso ? estrutura.tabelas.find(tabela => /^mov_Logistica_House$/i.test(tabela.nome))?.nome : undefined;
  const ligadasAoProcesso = new Set(relacoes.filter(item => item.origem === principal || item.destino === principal)
    .flatMap(item => [item.origem, item.destino]));
  const pontos = nome => palavras.filter(palavra => nome.toLowerCase().includes(palavra)).length;
  const tabelas = estrutura.tabelas.filter(tabela => identificador.test(tabela.nome)).map(tabela => {
    const nome = tabela.nome;
    const assunto = pontos(nome) * 5 + Math.max(0, ...tabela.colunas.map(campo => pontos(campo.coluna)));
    const prioridade = (ligadasAoProcesso.has(nome) ? 4 : 0) + (/^mov_/i.test(nome) ? 2 : 0);
    return { ...tabela, nota: nome === principal ? 30 : assunto ? assunto + prioridade : 0 };
  }).filter(tabela => tabela.nota > 0).sort((a, b) => b.nota - a.nota).slice(0, 3);
  if (!tabelas.length) return "";
  const nomes = new Set(tabelas.map(tabela => tabela.nome));
  const ligacoes = relacoes.filter(item => (nomes.has(item.origem) || nomes.has(item.destino)) &&
    [item.origem, item.destino, ...item.campos.flatMap(campo => [campo.coluna, campo.referencia])].every(nome => identificador.test(nome)))
    .sort((a, b) => Number(nomes.has(b.origem) && nomes.has(b.destino)) - Number(nomes.has(a.origem) && nomes.has(a.destino)))
    .map(item => camposDaRelacao(item).join(" AND ")).filter(ligacao => ligacao.length <= 550).slice(0, 5);
  const colunas = tabelas.map(tabela => {
    const campos = tabela.colunas.filter(item => identificador.test(item.coluna) && identificador.test(item.tipo))
      .sort((a, b) => pontos(b.coluna) - pontos(a.coluna) || b.chavePrimaria - a.chavePrimaria)
      .slice(0, 10).map(item => `${item.coluna} (${item.tipo})`);
    return `dbo.${tabela.nome}: ${campos.join(", ")}`;
  });
  return ["CATÁLOGO MONITORADO DO HEADCARGO. Esquema observado em " + salvo.verificado + ". Use as chaves estrangeiras como referência estrutural. Preserve todos os campos de chaves compostas. Consulte a fonte autorizada para confirmar os dados do pedido.",
    ...colunas, ...ligacoes.map(ligacao => `Chave estrangeira: ${ligacao}`)].join("\n");
}
