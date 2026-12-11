import assert from "node:assert/strict";
import test from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { escolherAutocorrecoes, textoDasAutocorrecoes, textoDasCorrecoes } from "../server/aprendizado.js";

const recusas = [
  {
    email: "eduardo.cunha@conlinebr.com.br",
    pergunta: "traga o lucro estimado total dos processos abertos na semana passada",
    resposta: "Tabela com vários processos, clientes e situações.",
    comentario: "pedi apenas o lucro estimado total, não uma tabela com varios registros",
  },
  {
    email: "eduardo.willrich@conlinebr.com.br",
    pergunta: "qual o navio do processo IM1000-26",
    resposta: "Não encontrei o navio.",
    comentario: "o navio está na viagem",
  },
];

test("a próxima pergunta de lucro reaproveita a recusa parecida", () => {
  const escolhidas = escolherAutocorrecoes("qual o lucro estimado total dos processos abertos", recusas, recusas[0].email);
  assert.equal(escolhidas.length, 1);
  assert.match(escolhidas[0].pergunta, /lucro estimado/);
  const texto = textoDasAutocorrecoes(escolhidas);
  assert.match(texto, /CORREÇÃO ANTERIOR DESTA CONTA/);
  assert.match(texto, /não uma tabela/);
  assert.doesNotMatch(texto, /Tabela com vários processos/);
});

test("uma pergunta diferente não herda a recusa", () => {
  const escolhidas = escolherAutocorrecoes("quais clientes não têm proposta", recusas, recusas[0].email);
  assert.equal(escolhidas.length, 0);
  assert.equal(textoDasAutocorrecoes(escolhidas), "");
});

test("outra conta e outro processo não herdam uma correção factual", () => {
  assert.deepEqual(escolherAutocorrecoes(recusas[0].pergunta, recusas, "outro@example.invalid"), []);
  assert.deepEqual(escolherAutocorrecoes("qual o navio do processo IM1001-26", recusas, recusas[1].email), []);
});

test("uma correção nesta conversa retoma o pedido e informa qual filtro mudou", () => {
  const contexto = { mensagens: [
    { role: "user", content: "Quais faturas foram emitidas em novembro para a Casa Azul?" },
    { role: "assistant", content: "Estas são as faturas de novembro." },
    { role: "user", content: "Na verdade, quis dizer dezembro." },
  ], usarMemoria: false };
  const texto = textoDasCorrecoes(contexto);
  assert.match(texto, /CORREÇÃO NO PEDIDO ATUAL/);
  assert.match(texto, /novembro para a Casa Azul/);
  assert.match(texto, /quis dizer dezembro/);
});

test("uma correção explícita persiste por conta e visão sem aprender a próxima consulta por engano", () => {
  const pasta = mkdtempSync(join(tmpdir(), "maicon-correcao-"));
  const ambiente = { ...process.env, MAICON_DATA_DIR: pasta };
  const importar = `
    import assert from "node:assert/strict";
    import { observarConversa, registrarAvaliacao, registrarCorrecao, correcoesRecentes, textoDasCorrecoes } from "./server/aprendizado.js";
    const email = "dona@example.invalid";
    const pergunta = "qual o lucro estimado dos embarques";
    const chamada = id => ({ role: "assistant", tool_calls: [{ id, function: { name: "propostas_periodo", arguments: "{}" } }] });
  `;
  function executar(script) {
    const resultado = spawnSync(process.execPath, ["--input-type=module", "-e", importar + script], { env: ambiente, encoding: "utf8" });
    assert.equal(resultado.status, 0, resultado.stderr || resultado.error?.message);
  }
  try {
    executar(`
      observarConversa(email, "financeiro", [
        { role: "user", content: pergunta }, chamada("1"), { role: "tool", tool_call_id: "1", content: "Parcial" },
        { role: "assistant", content: "Não consegui confirmar o lucro." },
        { role: "user", content: "Liste as propostas abertas" }, chamada("2"), { role: "tool", tool_call_id: "2", content: "2 abertas" },
        { role: "assistant", content: "Há 2 propostas abertas." },
      ]);
      assert.deepEqual(correcoesRecentes(email), []);
      registrarAvaliacao(email, { visao: "financeiro", pergunta, nota: -1, comentario: "Quero o lucro em reais." });
      registrarCorrecao(email, pergunta, "Quero o lucro em reais.", "financeiro");
      assert.equal(correcoesRecentes(email).length, 1);
    `);
    executar(`
      const contexto = { email, visao: "financeiro", mensagens: [{ role: "user", content: pergunta }] };
      assert.match(textoDasCorrecoes(contexto), /lucro em reais/);
      assert.equal(textoDasCorrecoes({ ...contexto, email: "outra@example.invalid" }), "");
      assert.equal(textoDasCorrecoes({ ...contexto, visao: "pessoal" }), "");
    `);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});
