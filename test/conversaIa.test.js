import test from "node:test";
import assert from "node:assert/strict";
import { conversar } from "../server/ia.js";
import { MODELO_OPENAI } from "../server/openai.js";
import { pedidoProjetoDaConversa } from "../server/projetoPedido.js";
import { agenteDaConversa, agenteDoPedido } from "../shared/agentesIa.js";

function simularOpenAI(t, delta) {
  const chaveAnterior = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "teste-local-sem-chave-real";
  t.after(() => { if (chaveAnterior === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = chaveAnterior; });
  const pedidos = [];
  t.mock.method(globalThis, "fetch", async (url, opcoes) => {
    assert.equal(url, "https://api.openai.com/v1/chat/completions");
    assert.equal(opcoes.headers.Authorization, "Bearer teste-local-sem-chave-real");
    const corpo = JSON.parse(opcoes.body);
    assert.equal(corpo.model, MODELO_OPENAI);
    assert.deepEqual(corpo.stream_options, { include_usage: true });
    assert.equal(corpo.store, false);
    pedidos.push(corpo);
    return new Response(`data: ${JSON.stringify({ choices: [{ delta }] })}\n\ndata: ${JSON.stringify({
      choices: [], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    })}\n\n`, { headers: { "Content-Type": "text/event-stream" } });
  });
  return pedidos;
}

test("cumprimentos e projeto sem modal são respondidos sem chamada ao provedor", async (t) => {
  const pedidos = simularOpenAI(t, { content: "Resposta do modelo" });
  const opcoes = { papel: "admin", setor: "atividades" };
  const resposta = await conversar([{role:"user",content:"Mostre o projeto de tarefas."}], null, opcoes);
  assert.match(resposta.content, /Qual modal ou processo/);
  assert.equal(resposta.uso, undefined);
  assert.match((await conversar([{role:"user",content:"Obrigado, Maicon!"}], null, opcoes)).content, /^De nada/);
  assert.equal(pedidos.length, 0);
  assert.deepEqual(pedidoProjetoDaConversa([{role:"user",content:"Mostre o projeto de tarefas."}, resposta, {role:"user",content:"EM"}]), {modalidade:"EM"});
});

test("a rodada atual mantém suas ferramentas e o histórico antigo grande fica fora da chamada", async (t) => {
  const pedidos = simularOpenAI(t, { content: "Resultado da consulta." });
  const mensagens = [
    {role:"user",content:"Consulta muito antiga"},
    {role:"assistant",content:"Dado antigo. ".repeat(4000)},
    {role:"user",content:"Estamos falando do processo IM6631-26."},
    {role:"assistant",content:"Processo identificado."},
    {role:"user",content:"Quais os detalhes da atividade desse processo?"},
    {role:"assistant",content:"",tool_calls:[{id:"call_1",type:"function",function:{name:"andamento_atividade",arguments:'{"numero":"IM6631-26"}'}}]},
    {role:"tool",tool_call_id:"call_1",content:"Confirmar draft. Vence em 03/12/2026."},
  ];
  await conversar(mensagens, null, { etapa:"resposta", papel:"admin", setor:"operacional" });
  assert.equal(pedidos.length, 1);
  const enviados = pedidos[0].messages;
  assert.ok(enviados.some(m => m.content === mensagens[2].content));
  assert.ok(!enviados.some(m => m.content === mensagens[0].content));
  assert.equal(enviados.at(-2).tool_calls[0].id, enviados.at(-1).tool_call_id);
  assert.equal(enviados.at(-1).content,mensagens.at(-1).content);
});

test("Atividades do administrador oferece ferramentas de leitura", async (t) => {
  const pedidos = simularOpenAI(t, { content: "Qual processo deseja consultar?" });
  const trechos = [];
  const resultado = await conversar([
    { role: "user", content: "Quero consultar uma atividade." },
  ], (v) => trechos.push(v), { papel: "admin", setor: "atividades", email: "teste@example.com" });
  assert.match(resultado.content, /Qual processo/);
  assert.equal(resultado.uso.modelo, "openai");
  assert.equal(resultado.uso.total, 15);
  assert.ok(trechos.length);
  assert.equal(pedidos.length, 1);
  const corpo = JSON.stringify(pedidos[0]);
  assert.doesNotMatch(corpo, /OPERAÇÕES NO CHAT/);
  assert.ok(pedidos[0].tools.some(ferramenta=>ferramenta.function.name==="projeto_tarefas"));
  assert.ok(pedidos[0].tools.every(ferramenta=>!/_bot$/.test(ferramenta.function.name)));
  const atividade=pedidos[0].tools.find(ferramenta=>ferramenta.function.name==="andamento_atividade");
  assert.ok(!Object.hasOwn(atividade.function.parameters.properties,"concluir"));
  assert.match(corpo, /CONSULTA DE ATIVIDADE/);
  assert.doesNotMatch(corpo, /conferir_documento/);
});

test("conversa consegue solicitar a consulta de atividade", async (t) => {
  const pedidos = simularOpenAI(t, { tool_calls: [{ index: 0, id: "call_exemplo", function: {
    name: "andamento_atividade", arguments: JSON.stringify({ numero: "IM2099-25 teste", codigo: "0024", requisitos: true }),
  } }] });
  const resultado = await conversar([
    { role: "user", content: "Leia a atividade 0024 do processo IM2099-25 teste e diga o que falta para concluir." },
  ], () => {}, { papel: "admin", setor: "atividades", email: "teste@example.com" });
  assert.equal(resultado.tool_calls[0].function.name, "andamento_atividade");
  assert.equal(JSON.parse(resultado.tool_calls[0].function.arguments).requisitos, true);
  assert.equal(pedidos.length, 1);
});

test("o Maicon seleciona o setor da consulta sem encaminhar a edição de PDF a um agente", () => {
  assert.equal(agenteDoPedido("Adicione o MAWB no layout do PDF"), null);
  assert.equal(agenteDoPedido("Quais clientes têm propostas abertas?"), "comercial");
  assert.equal(agenteDoPedido("Compare duas ofertas de frete"), "pricing");
  assert.equal(agenteDoPedido("Quais documentos estão pendentes no IM6656-26?"), "documental");
  assert.equal(agenteDoPedido("Quais pagamentos estão pendentes?"), "financeiro");
  assert.equal(agenteDoPedido("Conclua a atividade do processo IM6656-26"), null);
  assert.equal(agenteDaConversa([
    { role: "user", content: "Quais embarques chegaram ontem?" },
    { role: "user", content: "E hoje temos algum?" },
    { role: "user", content: "Consulte o banco com uma ferramenta agora." },
  ]), "operacional");
});

test("o agente Operacional usa apenas ferramentas de leitura mesmo para administradores", async t => {
  const pedidos = simularOpenAI(t, { content: "Consultei suas pendências." });
  await conversar([{role:"user",content:"Quais são minhas atividades pendentes?"}], null, {
    agente: "operacional", papel: "admin", setor: "admin",
  });
  const ferramentas = pedidos[0].tools.map(tool => tool.function);
  assert.ok(ferramentas.some(tool => tool.name === "pendencias"));
  assert.ok(ferramentas.every(tool => !["comando_bot", "tarefa_bot", "lembrar_preferencia"].includes(tool.name)));
  const atividade = ferramentas.find(tool => tool.name === "andamento_atividade");
  assert.ok(atividade);
  assert.ok(!Object.hasOwn(atividade.parameters.properties, "concluir"));
  assert.match(pedidos[0].messages[0].content, /AGENTE OPERACIONAL/);
});

test("o Financeiro tem ferramentas próprias mas mantém o escopo de acesso vigente", async t => {
  const pedidos = simularOpenAI(t, { content: "Qual período você quer consultar?" });
  const mensagens = [{ role: "user", content: "Quais faturas estão em atraso?" }];
  await conversar(mensagens, null, { agente: "financeiro", papel: "admin", setor: "financeiro" });
  await conversar(mensagens, null, { agente: "financeiro", papel: "usuario", setor: "operacional", soVinculados: true });
  assert.ok(pedidos[0].tools.some(item => item.function.name === "painel_financeiro"));
  assert.ok(pedidos[0].tools.every(item => !["comando_bot", "documental_ce", "pricing_headcargo"].includes(item.function.name)));
  assert.ok(pedidos[1].tools.every(item => !["painel_financeiro", "executar_sql"].includes(item.function.name)));
});

test("conversa de usuário comum também prepara as instruções sem referência indefinida", async (t) => {
  const pedidos = simularOpenAI(t, { content: "Qual processo você deseja consultar?" });
  const resultado = await conversar([{ role: "user", content: "Quero consultar um processo." }], () => {}, { papel: "usuario", setor: "operacional", email: "usuario@example.com" });
  assert.match(resultado.content, /Qual processo/);
  assert.doesNotMatch(JSON.stringify(pedidos[0]), /OPERAÇÕES NO CHAT/);
});

test("o chat só anuncia ações de Inteligência autorizadas para a sessão", async (t) => {
  const pedidos=simularOpenAI(t,{content:"Posso consultar a documentação."});
  const pergunta=[{role:"user",content:"Quero consultar os documentos."}];
  const opcoes={papel:"usuario",setor:"documental",soVinculados:true};
  await conversar(pergunta,()=>{},{...opcoes,acoesInteligencia:["documentos","vgm_lacre"]});
  const inteligencia=pedidos[0].tools.find(item=>item.function.name==="inteligencia_maicon");
  assert.deepEqual(inteligencia.function.parameters.properties.acao.enum,["documentos"]);
  await conversar(pergunta,()=>{},{...opcoes,acoesInteligencia:[]});
  assert.ok(!pedidos[1].tools?.some(item=>item.function.name==="inteligencia_maicon"));
  await conversar(pergunta,()=>{},{...opcoes,acoesInteligencia:["vgm_lacre"]});
  assert.ok(!pedidos[2].tools?.some(item=>item.function.name==="inteligencia_maicon"));
});

test("o chat de Pricing recebe o comparador do HeadCargo e a comparação com embarque",async t=>{
  const pedidos=simularOpenAI(t,{content:"Informe os códigos das ofertas."});
  const mensagens=[{role:"user",content:"Quero comparar duas ofertas."}];
  await conversar(mensagens,()=>{},{
    papel:"usuario",setor:"pricing",soVinculados:true,acoesInteligencia:["fontes","oferta_embarque","transportadoras"],
  });
  const tools=pedidos[0].tools.map(item=>item.function);
  assert.ok(tools.some(item=>item.name==="pricing_headcargo"));
  assert.ok(tools.find(item=>item.name==="inteligencia_maicon").parameters.properties.acao.enum.includes("oferta_embarque"));
  assert.ok(!tools.some(item=>["executar_sql","comissao_periodo"].includes(item.name)));
});
