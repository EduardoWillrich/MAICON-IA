import test from "node:test";
import assert from "node:assert/strict";
import { graficosDoResultado } from "../src/graficosInteligencia.ts";

test("conferência de custos preserva moeda e valor ausente", () => {
  const resultado = graficosDoResultado("custos", { tabelas: [{ titulo: "Taxas", linhas: [
    { Taxa: "Frete", "Moeda de custo": "USD", "Custo cotado": null, "Custo no processo": 12 },
    { Taxa: "Seguro", "Moeda de custo": "BRL", "Custo cotado": 0, "Custo no processo": 30 },
    { Taxa: "Sem moeda", "Custo cotado": 10 },
  ] }] });
  assert.equal(resultado.filtro, "Moeda");
  assert.deepEqual(resultado.visoes[0].grupos.map(grupo => [grupo.nome, grupo.itens[0].valores]), [
    ["BRL", [0, 30]], ["USD", [null, 12]],
  ]);
});

test("pontualidade só compara transportadoras na mesma rota e modalidade", () => {
  const indicadores = { "Pontualidade %": 75, "Trechos com previsão e chegada": 4, "Dias médios em trânsito": 10 };
  const resultado = graficosDoResultado("relatorio", { linhas: [
    { ...indicadores, Transportadora: "A", Origem: "Santos", Destino: "Hamburgo", Modalidade: "EM" },
    { ...indicadores, Transportadora: "B", Origem: "Santos", Destino: "Lisboa", Modalidade: "EM" },
    { ...indicadores, Transportadora: "C", Origem: "Santos", Destino: "Hamburgo", Modalidade: "EA" },
    { ...indicadores, Transportadora: "D", Origem: "Santos", Destino: "Hamburgo", Modalidade: "EM" },
  ] });
  const pontualidade = resultado.visoes[0];
  assert.equal(pontualidade.teto, 100);
  assert.equal(pontualidade.grupos.length, 3);
  const grupo = pontualidade.grupos.find(g => g.nome === "Santos → Hamburgo · EM");
  assert.deepEqual(grupo.itens.map(item => item.rotulo), ["A", "D"]);
  assert.equal(grupo.itens[0].detalhe, "4 trechos na amostra");
});

test("taxa de atraso usa processos avaliados como denominador", () => {
  const resultado = graficosDoResultado("relatorio", { linhas: [
    { Cliente: "A", "Processos com atraso": 1, "Processos avaliados": 4 },
    { Cliente: "B", "Processos com atraso": 0, "Processos avaliados": 2 },
    { Cliente: "C", "Processos com atraso": 0, "Processos avaliados": 0 },
  ] });
  assert.deepEqual(resultado.visoes[1].grupos[0].itens.map(item => [item.rotulo, item.valores[0]]), [
    ["A", 25], ["B", 0],
  ]);
});

test("agenda agrupa previsão e realização em suas respectivas datas", () => {
  const resultado = graficosDoResultado("janelas", { periodo: { de: "2026-11-23", ate: "2026-11-24" },
    tabelas: [{ titulo: "Etapas", limite: 3, linhas: [
    { Situação: "Realizada antes do prazo", Previsão: "2026-11-24T00:00:00Z", Realizada: "2026-11-23", "Diferença (dias)": -1 },
    { Situação: "Prevista", Previsão: "2026-11-24", Realizada: null },
    { Situação: "Realizada antes do prazo", Previsão: "2026-11-26", Realizada: "2026-11-24", "Diferença (dias)": -2 },
  ] }] });
  assert.deepEqual(resultado.visoes[1].grupos[0].itens.map(item => [item.rotulo, ...item.valores]), [
    ["23/11/2026", 0, 1], ["24/11/2026", 2, 1],
  ]);
  assert.match(resultado.nota, /registros exibidos/);
});

test("medidas de carga usam escalas distintas e excluem alertas textuais de rota", () => {
  const resultado = graficosDoResultado("oferta_embarque", { tabelas: [{ titulo: "Divergências", linhas: [
    { Campo: "Origem", Oferta: 1, Processo: 2 },
    { Campo: "Volumes", Oferta: 6, Processo: 7 },
    { Campo: "Cubagem (m³)", Oferta: 3.2, Processo: null },
    { Campo: "Peso bruto (kg)", Oferta: 120, Processo: 140 },
    { Campo: "Dry 20", Oferta: 0, Processo: 2 },
  ] }] });
  assert.deepEqual(resultado.visoes.map(visao => [visao.unidade, visao.grupos[0].itens[0].rotulo]), [
    ["volumes", "Volumes"], ["m³", "Cubagem (m³)"], ["kg", "Peso bruto (kg)"], ["equipamentos", "Dry 20"],
  ]);
});

test("respostas sem dados quantificáveis continuam sem gráficos", () => {
  assert.equal(graficosDoResultado("fontes", { linhas: [{ Texto: "Trecho encontrado" }] }), undefined);
  assert.equal(graficosDoResultado("simulador", { linhas: [] }), undefined);
});
