import test from "node:test";
import assert from "node:assert/strict";
import { limitarProcessos } from "../server/acessoProcessos.js";
import { listarAtrasosDaCarteira, listarCarteiraAberta, listarProcessosWeb, panoramaDosProcessos, processoAutorizado } from "../server/porte/processo.js";
import { perguntaAtrasosDaCarteira, perguntaMeusProcessosAbertos } from "../shared/pedidoProcessosAbertos.js";
import { exigirSomenteLeitura } from "../server/seguranca.js";
import { resumoInicial } from "../server/inicio.js";

test("a regra automática restringe a conta comum e preserva a exceção da Gerência", () => {
  assert.equal(limitarProcessos({papel:"usuario"},"operacional"),true);
  assert.equal(limitarProcessos({papel:"usuario"},"gerencia"),false);
  assert.equal(limitarProcessos({papel:"admin",escopoProcessos:"vinculados"},"geral"),false);
  assert.equal(limitarProcessos({papel:"usuario",escopoProcessos:"vinculados"},"gerencia"),true);
  assert.equal(limitarProcessos({papel:"usuario",escopoProcessos:"amplo"},"operacional"),false);
});

test("lista e detalhe usam o ID do vínculo e bloqueiam acesso sem vínculo resolvido", async () => {
  const chamadas=[];
  const pool={request(){
    const params={};
    return {input(nome,_tipo,valor){params[nome]=valor;return this;},
      async query(comando){chamadas.push({params,comando});return {recordset:[]};}};
  }};
  const escopo={pessoa:42,modalidade:"IA",soVinculados:true};
  await listarProcessosWeb(pool,{},escopo);
  await assert.rejects(processoAutorizado(pool,"IA1234-26",escopo),{status:404});
  await assert.rejects(processoAutorizado(pool,"IA1234-26",{soVinculados:true}),{status:403});
  assert.equal(chamadas.length,2);
  for (const {params,comando} of chamadas) {
    assert.equal(params.pessoa,42);
    assert.equal(params.soVinculados,true);
    assert.match(comando,/IdVendedor = @pessoa/);
    assert.match(comando,/mov_Projeto_Atividade_Responsavel/);
    assert.match(comando,/OR EXISTS \(SELECT 1 FROM mov_Atividade/);
  }
});

test("o Início Operacional aplica o mesmo vínculo às listas de processos e aos respectivos totais", async () => {
  const consultas=[];
  const pool={request(){
    const params={};
    return {input(nome,_tipo,valor){params[nome]=valor;return this;},
      async query(comando){consultas.push({params,comando});return {recordset:[]};}};
  }};
  const email="teste-acesso-processos@example.invalid";
  const escopo={pessoa:42,modalidade:"IA",soVinculados:true,recorte:{visao:"operacional"}};
  const tela=await resumoInicial(pool,{email,nome:"Teste",admin:false,escopo});
  assert.equal(tela.rotulo,"Operacional IA");
  assert.equal(tela.principal.titulo,"Prazos vencendo");
  assert.equal(tela.secundarios[0].titulo,"Sem acompanhamento");
  assert.equal(tela.aviso.titulo,"Desembarcados hoje");
  const processos=consultas.filter(({params})=>params.pessoa===42);
  assert.equal(processos.length,5);
  for (const {params,comando} of processos) {
    assert.equal(params.pessoa,42);
    assert.match(comando,/Lhs.IdVendedor = @pessoa/);
    assert.match(comando,/Lhs.Numero_Processo LIKE 'IA%'/);
  }
});

test("o panorama do chat exige vínculo e conta apenas atividades do responsável", async () => {
  const parametros = {};
  let chamadas = 0;
  const pool = { request: () => ({
    input(nome, _tipo, valor) { parametros[nome] = valor; return this; },
    async query(comando) {
      chamadas++;
      exigirSomenteLeitura(comando);
      assert.match(comando, /Lhs\.Numero_Processo LIKE @modalidade/);
      assert.match(comando, /AND \(Lhs\.IdVendedor = @pessoa OR P\.IdProjeto_Atividade IS NOT NULL\)/);
      assert.match(comando, /WHERE A\.IdResponsavel = @pessoa/);
      assert.match(comando, /NOT LIKE '%TESTE%'/);
      assert.match(comando, /EXISTS \(SELECT 1 FROM mov_Logistica_House Lhs\s+WHERE Lhs\.IdProjeto_Atividade = A\.IdProjeto_Atividade AND Lhs\.Data_Cancelamento IS NULL/);
      return { recordset: [{ Abertos: 12, Atividades: 9, Atrasadas: 3, Hoje: 2 }] };
    },
  }) };
  await assert.rejects(panoramaDosProcessos(pool, { modalidade: "IM", soVinculados: false }), { status: 403 });
  assert.deepEqual(await panoramaDosProcessos(pool, { pessoa: 42, modalidade: "IM", soVinculados: false }),
    { abertos: 12, atividades: 9, atrasadas: 3, hoje: 2 });
  assert.deepEqual(parametros, { pessoa: 42, modalidade: "IM%" });
  assert.equal(chamadas, 1);
});

test("o pedido de processos em aberto da conta é distinto da consulta geral", () => {
  assert.equal(perguntaMeusProcessosAbertos("Quais são os meus processos em aberto?"), true);
  assert.equal(perguntaMeusProcessosAbertos("Olá! Mostre os processos abertos da minha carteira, por favor."), true);
  assert.equal(perguntaMeusProcessosAbertos("Meus processos abertos"), true);
  assert.equal(perguntaMeusProcessosAbertos("Quais são os processos em aberto?"), false);
  assert.equal(perguntaMeusProcessosAbertos("Quais atividades estão atrasadas nos meus processos em aberto?"), false);
});

test("o seguimento sobre atrasos consulta os processos abertos da conta e respeita a modalidade", async () => {
  const pergunta = "E quais têm atividades atrasadas?";
  assert.equal(perguntaAtrasosDaCarteira(pergunta, "Quais são os meus processos em aberto?"), true);
  assert.equal(perguntaAtrasosDaCarteira(pergunta, "Quais são os processos da empresa?"), false);
  const params = {};
  const linhas = [{ Numero_Processo: "IM1234-26", Atividades_Atrasadas: 2 }];
  const pool = { request: () => ({
    input(nome, _tipo, valor) { params[nome] = valor; return this; },
    async query(comando) {
      exigirSomenteLeitura(comando);
      assert.match(comando, /A\.IdResponsavel = @pessoa/);
      assert.match(comando, /A\.Previsao_Termino < CAST\(GETDATE\(\) AS date\)/);
      assert.match(comando, /Lhs\.Data_Fechamento_Processo IS NULL/);
      assert.match(comando, /GROUP BY Lhs\.IdLogistica_House/);
      return { recordset: linhas };
    },
  }) };
  await assert.rejects(listarAtrasosDaCarteira(pool, { admin: true }), { status: 403 });
  assert.deepEqual(await listarAtrasosDaCarteira(pool, { pessoa: 42, modalidade: "IM", admin: true }), linhas);
  assert.deepEqual(params, { pessoa: 42, modalidade: "IM%" });
});

test("a lista pessoal exige vínculo ainda que a conta tenha acesso amplo", async () => {
  const chamadas = [];
  const linhas = [{ Numero_Processo: "IM1234-26" }];
  const pool = { request() {
    const params = {};
    return {
      input(nome, _tipo, valor) { params[nome] = valor; return this; },
      async query(comando) { chamadas.push({ params, comando }); return { recordset: linhas }; },
    };
  } };
  const acesso = { admin: true, soVinculados: false, modalidade: "IM" };
  await assert.rejects(listarCarteiraAberta(pool, acesso), { status: 403 });
  assert.deepEqual(await listarCarteiraAberta(pool, { ...acesso, pessoa: 42 }), linhas);
  assert.equal(chamadas.length, 1);
  const [{ params, comando }] = chamadas;
  exigirSomenteLeitura(comando);
  assert.deepEqual(params, { pessoa: 42, modalidade: "IM%" });
  assert.match(comando, /Lhs\.Data_Fechamento_Processo IS NULL/);
  assert.match(comando, /Lhs\.Data_Cancelamento IS NULL/);
  assert.match(comando, /Lhs\.Numero_Processo LIKE @modalidade/);
  assert.match(comando, /AND \(Lhs\.IdVendedor = @pessoa OR P\.IdProjeto_Atividade IS NOT NULL\)/);
  assert.match(comando, /FROM mov_Projeto_Atividade_Responsavel WHERE IdResponsavel = @pessoa\s+UNION\s+SELECT IdProjeto_Atividade FROM mov_Atividade WHERE IdResponsavel = @pessoa/);
  assert.doesNotMatch(comando, /@admin|@soVinculados|DATEADD\(month/i);
});
