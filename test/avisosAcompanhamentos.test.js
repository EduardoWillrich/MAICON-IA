import test from "node:test";
import assert from "node:assert/strict";
import { consultarAvisosAcompanhamentos } from "../server/avisosAcompanhamentos.js";
import { exigirSomenteLeitura } from "../server/seguranca.js";

const agora = Date.parse("2026-12-08T15:00:00Z");
const desde = "2026-12-08T12:00:00Z";

function poolComAcompanhamentos(recordset = []) {
  const chamadas = [];
  return { chamadas, request() {
    const params = {};
    return {
      input(nome, _tipo, valor) { params[nome] = valor; return this; },
      async query(sql) { exigirSomenteLeitura(sql); chamadas.push({ sql, params }); return { recordset }; },
    };
  } };
}

test("os avisos personalizam cada novo acompanhamento e preservam a chave entre consultas", async () => {
  const criado = "2026-12-08T14:00:00Z";
  const favoritos = [{ processo: "IM4520-26", criado, ultimoAcompanhamento: 55 }, { processo: "IM4521-26", criado: "2026-12-01T00:00:00Z" }];
  const quando = new Date("2026-12-08T14:46:00Z");
  const pool = poolComAcompanhamentos([
    { Processo: "IM4520-26", IdAcompanhamento: 57, Titulo: "Documentos recebidos", Descricao: "<p>Cliente enviou a fatura.</p>", Cliente: "Cliente A", Responsavel: "Ana", Quando: quando },
    { Processo: "IM4520-26", IdAcompanhamento: 56, Quando: quando },
  ]);
  const acesso = { soVinculados: true, pessoa: 90, modalidade: "IM" };
  const [primeiro, segundo] = await consultarAvisosAcompanhamentos(pool, favoritos, acesso, desde, agora);
  assert.deepEqual(primeiro, {
    chave: primeiro.chave, processo: "IM4520-26", cliente: "Cliente A", responsavel: "Ana", quando: quando.toISOString(),
    titulo: "Documentos recebidos", trecho: "Cliente enviou a fatura.",
  });
  assert.match(primeiro.chave, /^[A-Za-z0-9_-]{24}$/);
  assert.notEqual(primeiro.chave, segundo.chave);
  assert.equal(segundo.titulo, "Novo acompanhamento");
  assert.equal((await consultarAvisosAcompanhamentos(pool, favoritos, acesso, desde, agora))[0].chave, primeiro.chave);

  const { params, sql } = pool.chamadas[0];
  assert.equal(params.desde0.getTime(), Date.parse(criado));
  assert.equal(params.desde1.getTime(), Date.parse(desde));
  assert.equal(params.pessoa, 90);
  assert.equal(params.modalidade, "IM%");
  assert.equal(params.ultimo0, 55);
  assert.equal(params.ultimo1, null);
  assert.match(sql, /A\.IdProjeto_Atividade = Lhs\.IdProjeto_Atividade/);
  assert.match(sql, /A\.IdAcompanhamento > F\.Ultimo AND A\.Data >= DATEADD\(second, -30, F\.DesdeLocal\)/);
  assert.match(sql, /AND \(@soVinculados = 0 OR \(Lhs\.IdVendedor = @pessoa/);
  assert.match(sql, /ORDER BY Nota\.Data DESC, Nota\.IdAcompanhamento DESC/);
});

test("contas sem favoritos ou sem vínculo não consultam os acompanhamentos", async () => {
  const pool = poolComAcompanhamentos();
  assert.deepEqual(await consultarAvisosAcompanhamentos(pool, [], {}, desde, agora), []);
  const favoritos = [{ processo: "EM4500-26", criado: "2026-11-20T12:00:00Z" }];
  assert.deepEqual(await consultarAvisosAcompanhamentos(pool, favoritos, { soVinculados: true }, desde, agora), []);
  assert.equal(pool.chamadas.length, 0);
  await consultarAvisosAcompanhamentos(pool, favoritos, {}, "2026-10-01T00:00:00Z", agora);
  assert.equal(pool.chamadas[0].params.desde0.toISOString(), "2026-12-01T15:00:00.000Z");
});
