import test from "node:test";
import assert from "node:assert/strict";
import { MODELO_OPENROUTER, modeloDaEtapa, modelosOpenRouter, pedirOpenRouter } from "../server/openrouter.js";

test("usa somente o Nemotron 3.5 Lightning gratuito", () => {
  assert.deepEqual(modelosOpenRouter(), ["nvidia/nemotron-3.5-lightning:free"]);
});

test("sem modelo informado usa o modelo selecionado", () => {
  assert.deepEqual(modelosOpenRouter(""), [MODELO_OPENROUTER]);
});

test("consulta e resposta usam o mesmo modelo", () => {
  const modelo = modelosOpenRouter()[0];
  assert.equal(modeloDaEtapa("consulta"), modelo);
  assert.equal(modeloDaEtapa("previa"), modelo);
  assert.equal(modeloDaEtapa("relatorio"), modelo);
  assert.equal(modeloDaEtapa("resposta"), modelo);
});

test("um 429 não aciona outro modelo", async (t) => {
  const chamada = t.mock.method(globalThis, "fetch", async (_url, req) => {
    assert.equal(JSON.parse(req.body).model, MODELO_OPENROUTER);
    return Response.json({ error: { message: "Rate limit" } }, { status: 429 });
  });
  await assert.rejects(pedirOpenRouter("teste", { messages: [] }), { status: 429 });
  assert.equal(chamada.mock.callCount(), 1);
});

test("limite temporário do provedor repete a solicitação no mesmo modelo e com a mesma chave", async (t) => {
  const pedidos = [];
  t.mock.method(globalThis, "fetch", async (_url, req) => {
    const corpo = JSON.parse(req.body);
    pedidos.push([req.headers.Authorization, corpo.model, corpo.stream]);
    return corpo.stream
      ? Response.json({ error: { message: "Rate limit", metadata: { provider_name: "Google AI Studio" } } }, { status: 429 })
      : Response.json({ choices: [{ message: { content: "OK" } }] });
  });
  const r = await pedirOpenRouter("chave-exemplo", { messages: [] });
  assert.equal(r.content, "OK");
  assert.deepEqual(pedidos, [
    ["Bearer chave-exemplo", MODELO_OPENROUTER, true],
    ["Bearer chave-exemplo", MODELO_OPENROUTER, false],
  ]);
});

test("429 do provedor persiste após a tentativa e vira mensagem útil no chat", async (t) => {
  const chamada = t.mock.method(globalThis, "fetch", async () => Response.json({
    error: {code: 429, message: "Provider returned error", metadata: {
      provider_name: "Provedor de teste", limit_source: "upstream_provider_shared_pool",
    }},
  }, {status: 429}));
  await assert.rejects(pedirOpenRouter("teste", {messages: []}), {
    status: 429, message: /provedor do modelo está temporariamente no limite/,
  });
  assert.equal(chamada.mock.callCount(), 2);
});

test("erro recebido após abrir a transmissão usa a mesma mensagem de limite", async (t) => {
  t.mock.method(globalThis, "fetch", async () => new Response(
    'data: {"error":{"code":429,"message":"Provider returned error"}}\n\n',
    {headers: {"Content-Type": "text/event-stream"}},
  ));
  await assert.rejects(pedirOpenRouter("teste", {messages: []}), {
    status: 429, message: /limite de solicitações do OpenRouter/,
  });
});
