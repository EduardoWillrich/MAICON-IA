import test from "node:test";
import assert from "node:assert/strict";
import { consultarInteligencia } from "../server/porte/inteligenciaProcesso.js";
import { exigirSomenteLeitura } from "../server/seguranca.js";
import { linkDeComposicaoGmail } from "../shared/gmailLinks.js";
import { montarModeloCotacaoMaritima } from "../src/modeloCotacaoMaritima.ts";

const santos = { id: 1, nome: "Santos", sigla: "BRSSZ", pais: "Brasil", prioridade: 0 };
const xangai = { id: 2, nome: "Xangai", sigla: "CNSHA", pais: "China", prioridade: 0 };
const itajai = { id: 3, nome: "Itajaí", sigla: "BRITJ", pais: "Brasil", prioridade: 1 };
const contexto = { admin: false, pessoa: 91, modalidade: "EM", soVinculados: true };
const pedido = { acao: "armadores_rota", origem: "BRSSZ", destino: "CNSHA", ate: "2026-12-08" };

function simularHeadCargo({ portos = { BRSSZ: [santos], CNSHA: [xangai] }, contatos = [], processos = [], trechos = [] } = {}) {
  const consultas = [];
  return {
    consultas,
    request() {
      const params = {};
      return {
        input(chave, _tipo, valor) { params[chave] = valor; return this; },
        async query(sql) {
          exigirSomenteLeitura(sql);
          consultas.push({ sql, params });
          if (params.porto) return { recordset: portos[params.porto] ?? portos[params.unlocode] ?? [] };
          if (params.numero) return { recordset: processos };
          if (params.trecho) return { recordset: trechos };
          return { recordset: contatos };
        },
      };
    },
  };
}

test("cruza armadores da rota dirigida com contatos classificados para cotação", async () => {
  const base = { id: 113, nome: "Armador A", movimentacoes: 3, exporta: 1, importa: 0,
    ultimoEmbarque: "2026-08-05", ultimoDesembarque: "2026-09-14" };
  const pool = simularHeadCargo({ contatos: [
    { ...base, email: "<Pricing@armador.example>; pricing@armador.example; tarifas@armador.example", atribuicao: "Cotação de frete" },
    { ...base, email: "tarifas@armador.example", grupo: "Pricing-Exportação" },
    { ...base, email: "cotacao@armador.example", grupo: "COTAÇÃO FRETE" },
    { ...base, email: "importacao@armador.example", grupo: "Cotação de importação" },
    { ...base, email: "aereo@armador.example", categoria: "Pricing", setor: "Aéreo" },
    { ...base, email: "lcl@armador.example", grupo: "Pricing LCL" },
    { ...base, email: "geral@armador.example", setor: "Comercial" },
    { ...base, email: "inválido", setor: "Pricing" },
    { ...base, id: 119, nome: "Armador B", email: "operacional@armador-b.example", atribuicao: "Operacional" },
  ] });
  const resposta = await consultarInteligencia(pool, pedido, contexto);
  assert.equal(resposta.titulo, "Santos (BRSSZ) → Xangai (CNSHA)");
  assert.deepEqual(resposta.destinatarios, ["cotacao@armador.example", "pricing@armador.example", "tarifas@armador.example"]);
  assert.equal(resposta.linhas[0]["E-mails de cotação"], "cotacao@armador.example, pricing@armador.example, tarifas@armador.example");
  assert.equal(resposta.linhas[1]["E-mails de cotação"], "Sem contato de cotação identificado");
  assert.equal(resposta.linhas[0].Movimentações, 3);
  assert.equal(resposta.linhas[0]["Último desembarque"], "2026-09-14");
  assert.doesNotMatch(JSON.stringify(resposta), /geral@|aereo@|operacional@|importacao@|lcl@|"id"/);
  const consulta = pool.consultas.at(-1);
  assert.equal(consulta.params.origem, santos.id);
  assert.equal(consulta.params.destino, xangai.id);
  assert.equal(consulta.params.pessoa, contexto.pessoa);
  assert.equal(consulta.params.soVinculados, true);
  assert.equal(consulta.params.modal, "EM");
  assert.deepEqual(resposta.periodo, { de: "2025-12-09", ate: "2026-12-08" });
  assert.match(consulta.sql, /mov_Logistica_Master[\s\S]+mov_Logistica_Viagem/);
  assert.match(consulta.sql, /Data_Embarque<=V.Data_Desembarque/);
  assert.match(consulta.sql, /COUNT\(DISTINCT R.movimento\)/);
  assert.match(consulta.sql, /ISNULL\(V\.Ignorar_Tracking,0\)=0/);
  assert.doesNotMatch(consulta.sql, /Ignorar_Viagem/);
  assert.match(consulta.sql, /C\.IdPessoa=A\.id AND C\.Ativo=1/);
});

test("a cotação individual mantém a rota e leva ao Gmail só os contatos do armador escolhido", async () => {
  const pool = simularHeadCargo({ contatos: [
    { id: 101, nome: "Armador A", email: "pricing@a.example", categoria: "Pricing" },
    { id: 102, nome: "Armador B", email: "cotacao+b@b.example", grupo: "COTAÇÃO FRETE" },
    { id: 103, nome: "Armador C", email: "geral@c.example", setor: "Operações" },
  ] });
  const { rota, armadores, destinatarios } = await consultarInteligencia(pool, pedido, contexto);
  assert.deepEqual(destinatarios, ["cotacao+b@b.example", "pricing@a.example"]);
  assert.deepEqual(armadores.map(item=>item.nome), ["Armador A", "Armador B", "Armador C"]);

  const modelo = montarModeloCotacaoMaritima({ rota, armador: armadores[1] });
  assert.match(modelo.corpo, /Olá, equipe Armador B\./);
  assert.match(modelo.corpo, /Porto de origem: Santos \(BRSSZ\)/);
  assert.match(modelo.corpo, /Porto de destino: Xangai \(CNSHA\)/);
  assert.match(modelo.corpo, /Mercadoria: \[preencher\]/);
  assert.deepEqual(modelo.destinatarios, ["cotacao+b@b.example"]);
  const link = new URL(linkDeComposicaoGmail("pricing@conline.example", { cco: modelo.destinatarios, assunto: modelo.assunto, corpo: modelo.corpo }));
  assert.equal(link.searchParams.get("bcc"), "cotacao+b@b.example");
  assert.equal(link.searchParams.get("su"), modelo.assunto);
  assert.equal(link.searchParams.get("body"), modelo.corpo);

  const semContato = montarModeloCotacaoMaritima({ rota, armador: armadores[2] });
  assert.deepEqual(semContato.destinatarios, []);
  const linkSemContato = new URL(linkDeComposicaoGmail("pricing@conline.example", { cco: semContato.destinatarios, assunto: semContato.assunto, corpo: semContato.corpo }));
  assert.equal(linkSemContato.searchParams.has("bcc"), false);
});

test("um porto ambíguo pede escolha sem consultar armadores ou destinatários", async () => {
  const pool = simularHeadCargo({ portos: { Santos: [{ ...santos, prioridade: 1 }, { ...santos, id: 3, sigla: "BRSAN", prioridade: 1 }], CNSHA: [xangai] } });
  const resposta = await consultarInteligencia(pool, { ...pedido, origem: "Santos" }, contexto);
  assert.match(resposta.resposta, /Escolha o porto de origem/);
  assert.deepEqual(resposta.portos.origem.map(porto => porto.valor), ["Santos (BRSSZ)", "Santos (BRSAN)"]);
  assert.equal(resposta.destinatarios, undefined);
  assert.equal(pool.consultas.length, 2);
});

test("a rota exige dois portos diferentes e mantém o recorte do acesso", async () => {
  const pool = simularHeadCargo();
  await assert.rejects(consultarInteligencia(pool, { ...pedido, destino: "" }, contexto), /porto de destino/);
  await assert.rejects(consultarInteligencia(pool, pedido, { ...contexto, modalidade: "IA" }), /Modalidade fora/);
  await assert.rejects(consultarInteligencia(pool, pedido, { ...contexto, pessoa: undefined }), /sem vínculo/);
  assert.equal(pool.consultas.length, 0);
  const mesmaRota = await consultarInteligencia(pool, { ...pedido, destino: "BRSSZ" }, contexto);
  assert.match(mesmaRota.resposta, /portos diferentes/);
  const semHistorico = await consultarInteligencia(pool, pedido, contexto);
  assert.match(semHistorico.resposta, /HeadCargo não tem embarques/);
  assert.deepEqual(semHistorico.destinatarios, []);
});

test("Itajaí para Shangai usa o cadastro de Xangai e mantém o período informado", async () => {
  const pool = simularHeadCargo({ portos: { "Itajaí": [itajai], CNSHA: [xangai] } });
  const resposta = await consultarInteligencia(pool, { ...pedido, origem: "Itajaí", destino: "Shangai", de: "2026-12-01" }, contexto);
  assert.equal(resposta.titulo, "Itajaí (BRITJ) → Xangai (CNSHA)");
  assert.deepEqual(resposta.periodo, { de: "2026-12-01", ate: "2026-12-08" });
  const consultaDoDestino = pool.consultas.find(({params}) => params.porto === "Shangai");
  assert.equal(consultaDoDestino.params.unlocode, "CNSHA");
  assert.match(consultaDoDestino.sql, /O\.Ativo=1 AND O\.Tipo=1/);
});

test("a consulta pelo mapa usa os portos do trecho marítimo do processo autorizado", async () => {
  const pool = simularHeadCargo({ processos: [{ IdLogistica_House: 44 }], trechos: [{
    origem: itajai.id, nomeOrigem: itajai.nome, siglaOrigem: itajai.sigla,
    destino: xangai.id, nomeDestino: xangai.nome, siglaDestino: xangai.sigla,
  }] });
  const resposta = await consultarInteligencia(pool, { acao: "armadores_rota", numero: "EM1234-26", trecho: 79, ate: pedido.ate }, contexto);
  assert.equal(resposta.titulo, "Itajaí (BRITJ) → Xangai (CNSHA)");
  assert.equal(pool.consultas[0].params.numero, "EM1234-26");
  assert.equal(pool.consultas[0].params.pessoa, contexto.pessoa);
  assert.deepEqual(pool.consultas[1].params, { house: 44, trecho: 79 });
  assert.match(pool.consultas[1].sql, /V\.IdLogistica_House=@house[\s\S]+V\.Modalidade_Transporte=2/);
  assert.equal(pool.consultas[2].params.origem, itajai.id);
  assert.equal(pool.consultas[2].params.destino, xangai.id);
  assert.ok(pool.consultas.every(({params}) => !params.porto));
});

test("o mapa recusa o trecho fora do processo e o processo sem acesso", async () => {
  const pedidoMapa = { acao: "armadores_rota", numero: "EM1234-26", trecho: 79 };
  const semAcesso = simularHeadCargo();
  await assert.rejects(consultarInteligencia(semAcesso, pedidoMapa, contexto), /Processo não encontrado ou sem acesso/);
  assert.equal(semAcesso.consultas.length, 1);

  const semTrecho = simularHeadCargo({ processos: [{ IdLogistica_House: 44 }] });
  await assert.rejects(consultarInteligencia(semTrecho, pedidoMapa, contexto), /trecho marítimo não está disponível neste processo/);
  assert.equal(semTrecho.consultas.length, 2);
});
