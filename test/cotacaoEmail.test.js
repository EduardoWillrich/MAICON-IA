import test from "node:test";
import assert from "node:assert/strict";
import { corpoDaCotacao, htmlDaCotacao, montarModeloCotacaoMaritima, rotaDoModelo } from "../src/modeloCotacaoMaritima.ts";

const modelo = montarModeloCotacaoMaritima({
  rota: { origem: "SHANGHAI (CNSHA)", destino: "NAVEGANTES (BRNVT)" },
  armador: { nome: "ECU <WORLDWIDE>", destinatarios: ["pricing@ecu.example"] },
});
const vazio = { mercadoria: "", equipamento: "", peso: "", embarque: "" };

test("a cotação usa o modelo de e-mail com logo, rota e campos a informar", () => {
  const html = htmlDaCotacao(modelo, { ...vazio, mercadoria: "Peças" }, new Date("2026-12-08T12:00:00Z"));
  assert.match(html, /cid:logo-conline/);
  assert.match(html, /border-bottom:6px solid #e8302d/);
  assert.match(html, />SHANGHAI<\/div><div[^>]*>CNSHA</);
  assert.match(html, />NAVEGANTES<\/div><div[^>]*>BRNVT</);
  assert.match(html, />Peças</);
  assert.match(html, />A informar</);
  assert.match(html, /Informações solicitadas/);
  assert.match(html, /ECU &lt;WORLDWIDE&gt;/);
  assert.doesNotMatch(html, /<WORLDWIDE>/);
});

test("o texto da cotação troca só os campos preenchidos", () => {
  const corpo = corpoDaCotacao(modelo, { ...vazio, peso: "18.500 kg" });
  assert.match(corpo, /Peso bruto: 18\.500 kg/);
  assert.match(corpo, /Mercadoria: \[preencher\]/);
});

test("cotações salvas antes da rota no modelo recuperam os portos do texto", () => {
  const { rota, ...antigo } = modelo;
  assert.deepEqual(rotaDoModelo(antigo), rota);
});
