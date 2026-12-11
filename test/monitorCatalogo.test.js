import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

test("o monitor só consulta metadados, preserva chaves compostas e mantém o catálogo após falhas e reinícios", t => {
  const pasta = mkdtempSync(join(tmpdir(), "maicon-catalogo-"));
  t.after(() => rmSync(pasta, { recursive: true, force: true }));
  const env = { ...process.env, MAICON_DATA_DIR: pasta, SQL_SERVER: "servidor-teste", SQL_DATABASE: "banco-teste",
    SQL_USER: "leitor-teste", SQL_PASSWORD: "senha-ficticia", OPENAI_API_KEY: "teste-local-sem-chave-real" };
  const executar = script => {
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], { env, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
  };
  executar(String.raw`
    import assert from 'node:assert/strict';
    import { exigirSomenteLeitura } from './server/seguranca.js';
    import { atualizarCatalogo, resumoCatalogo, textoCatalogo } from './server/monitorCatalogo.js';
    const coluna = (tabela, coluna, tipo = 'int') => ({ tabela, coluna, tipo, chavePrimaria: coluna === 'Id' ? 1 : 0 });
    const fk = (coluna, referencia) => ({ nome: 'FK_Fatura_House', origem: 'mov_Fatura', destino: 'mov_Logistica_House', coluna, referencia });
    let estrutura = [coluna('mov_Fatura', 'Id'), coluna('mov_Fatura', 'Processo'), coluna('mov_Fatura', 'Filial'),
      coluna('mov_Logistica_House', 'Id'), coluna('mov_Logistica_House', 'Filial'), coluna('cad_Pessoa', 'Id'),
      coluna('aux_Atualizador_Faturas', 'Id')];
    let chaves = [fk('Processo', 'Id'), fk('Filial', 'Filial'), { nome: 'FK_Indefinida', origem: 'mov_Fatura', destino: 'cad_Pessoa',
      coluna: 'Id', referencia: 'Id', naoValidada: true }];
    let falha = false;
    let consultas = 0;
    const conectar = async () => ({ request: () => ({ cancel() {}, async query(sql) {
      consultas++;
      exigirSomenteLeitura(sql);
      assert.doesNotMatch(sql, /mov_Fatura|cad_Pessoa/);
      if (falha) throw new Error('conexão indisponível');
      if (sql.includes('sys.foreign_keys')) return { recordset: chaves };
      assert.match(sql, /sys\.columns/);
      return { recordset: estrutura };
    } }) });

    const inicial = atualizarCatalogo(conectar);
    assert.equal(inicial, atualizarCatalogo(conectar));
    await inicial;
    assert.equal(consultas, 2);
    assert.equal(resumoCatalogo().tabelas, 4);
    assert.equal(resumoCatalogo().relacoes, 1);
    assert.deepEqual(resumoCatalogo().mudancas, []);
    const texto = textoCatalogo('Liste as faturas do processo');
    assert.ok(texto.indexOf('dbo.mov_Fatura') < texto.indexOf('dbo.aux_Atualizador_Faturas'));
    assert.match(texto, /mov_Fatura\.Processo = mov_Logistica_House\.Id AND mov_Fatura\.Filial = mov_Logistica_House\.Filial/);
    assert.doesNotMatch(texto, /cad_Pessoa/);
    assert.equal(textoCatalogo('faturas', Date.now() + 60 * 60_000), '');
    await atualizarCatalogo(conectar);
    assert.deepEqual(resumoCatalogo().mudancas, []);

    estrutura = estrutura.filter(item => item.tabela !== 'cad_Pessoa');
    estrutura.push(coluna('mov_Fatura', 'Valor', 'decimal'));
    chaves = [fk('Processo', 'Id'), fk('Filial', 'Filial')];
    await atualizarCatalogo(conectar);
    assert.deepEqual(resumoCatalogo().mudancas.map(item => item.tipo).sort(), ['Relação removida', 'Tabela alterada', 'Tabela removida']);
    falha = true;
    await assert.rejects(atualizarCatalogo(conectar), /indisponível/);
    assert.equal(resumoCatalogo().estado, 'erro');
    assert.equal(resumoCatalogo().tabelas, 3);
    assert.equal(textoCatalogo('faturas'), '');
    falha = false;
    await atualizarCatalogo(conectar);
    assert.equal(resumoCatalogo().estado, 'ok');
  `);
  executar(String.raw`
    import assert from 'node:assert/strict';
    import { resumoCatalogo, textoCatalogo } from './server/monitorCatalogo.js';
    import { conversar } from './server/ia.js';
    assert.equal(resumoCatalogo().tabelas, 3);
    assert.equal(resumoCatalogo().mudancas.length, 3);
    assert.match(textoCatalogo('faturas'), /Valor \(decimal\)/);
    const pedidos = [];
    globalThis.fetch = async (url, opcoes) => {
      assert.equal(url, 'https://api.openai.com/v1/chat/completions');
      pedidos.push(JSON.parse(opcoes.body));
      return new Response('data: ' + JSON.stringify({ choices: [{delta:{content:'Certo.'}}] }) + '\n\n', {
        headers: { 'Content-Type': 'text/event-stream' },
      });
    };
    const mensagens = [{ role: 'user', content: 'Liste as faturas do processo' }];
    await conversar(mensagens, null, { papel: 'admin', setor: 'financeiro', agente: 'financeiro' });
    await conversar(mensagens, null, { papel: 'usuario', setor: 'financeiro', agente: 'financeiro', soVinculados: true });
    assert.match(pedidos[0].messages[0].content, /CATÁLOGO MONITORADO DO HEADCARGO/);
    assert.doesNotMatch(pedidos[1].messages[0].content, /CATÁLOGO MONITORADO DO HEADCARGO/);
    process.env.SQL_DATABASE = 'outro-banco';
    assert.equal(resumoCatalogo().estado, 'aguardando');
    assert.equal(textoCatalogo('faturas'), '');
  `);
});
