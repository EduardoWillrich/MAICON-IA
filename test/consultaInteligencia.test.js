import test from "node:test";
import assert from "node:assert/strict";
import { consultaInteligencia } from "../src/consultaInteligencia.ts";

const pedido={acao:"fontes",numero:"IM0001-26",termo:"free time"};

test("recupera a busca após resposta vazia e JSON truncado do proxy",async t=>{
  const respostas=[
    new Response(null,{status:502}),
    new Response('{"fontes":', {status:200}),
    Response.json({fontes:[{titulo:"Anexo fictício"}]}),
  ];
  const chamada=t.mock.method(globalThis,"fetch",async (url,opcoes)=>{
    assert.equal(url,"/api/inteligencia");
    assert.deepEqual(JSON.parse(opcoes.body),pedido);
    return respostas.shift();
  });
  assert.deepEqual(await consultaInteligencia(pedido),{fontes:[{titulo:"Anexo fictício"}]});
  assert.equal(chamada.mock.callCount(),3);
});

test("recusa falha de acesso sem repetir a consulta",async t=>{
  const chamada=t.mock.method(globalThis,"fetch",async ()=>Response.json(
    {erro:"Processo fora da modalidade permitida."},{status:403},
  ));
  await assert.rejects(consultaInteligencia(pedido),/modalidade permitida/);
  assert.equal(chamada.mock.callCount(),1);
});

test("cancelar durante a interrupção impede nova tentativa",async t=>{
  const controle=new AbortController();
  const chamada=t.mock.method(globalThis,"fetch",async ()=>{
    queueMicrotask(()=>controle.abort());
    return new Response(null,{status:502});
  });
  await assert.rejects(consultaInteligencia(pedido,{sinal:controle.signal}),{name:"AbortError"});
  assert.equal(chamada.mock.callCount(),1);
});
