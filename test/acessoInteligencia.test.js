import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {acoesDaInteligencia} from "../server/acessoInteligencia.js";

const usuario={papel:"usuario",verInteligencia:true,fazerRelatorio:true};

test("cada setor recebe as consultas pertinentes e custos ficam no Financeiro e na Gerência",()=>{
  const operacional=acoesDaInteligencia(usuario,"operacional");
  assert.ok(operacional.includes("mapa_ais")&&operacional.includes("peso_aereo"));
  assert.ok(!operacional.includes("custos")&&!operacional.includes("oferta_embarque"));
  assert.ok(acoesDaInteligencia(usuario,"comercial").includes("oferta_embarque"));
  assert.ok(acoesDaInteligencia(usuario,"comercial").includes("armadores_rota"));
  assert.ok(!acoesDaInteligencia(usuario,"comercial").includes("custos"));
  assert.deepEqual(acoesDaInteligencia(usuario,"financeiro"),["custos","fontes"]);
  assert.ok(acoesDaInteligencia(usuario,"gerencia").includes("custos"));
});

test("desativar a tela bloqueia todas as ações e a permissão de relatório é respeitada",()=>{
  assert.deepEqual(acoesDaInteligencia({...usuario,verInteligencia:false},"operacional"),[]);
  assert.deepEqual(acoesDaInteligencia({...usuario,removida:true},"gerencia"),[]);
  assert.ok(!acoesDaInteligencia({...usuario,fazerRelatorio:false},"operacional").includes("relatorio"));
  assert.ok(acoesDaInteligencia({...usuario,papel:"admin"},"operacional").includes("custos"));
});

test("ajustes individuais complementam o padrão do setor e respeitam pré-requisitos", () => {
  const acesso = { ...usuario, ajustesInteligencia: { mapa: false, custos: true, desconhecida: true, relatorio: true } };
  const acoes = acoesDaInteligencia(acesso, "operacional");
  assert.ok(acoes.includes("custos") && acoes.includes("documentos"));
  assert.ok(!acoes.some(acao => ["mapa", "mapa_ais", "desconhecida"].includes(acao)));
  assert.ok(!acoesDaInteligencia({ ...acesso, fazerRelatorio: false }, "operacional").includes("relatorio"));
  assert.deepEqual(acoesDaInteligencia({ ...acesso, verInteligencia: false }, "operacional"), []);
  assert.ok(acoesDaInteligencia({ ...acesso, papel: "admin", adminFixo: true }, "operacional").includes("mapa"));
});

test("a carteira de embarques acompanha a permissão efetiva do mapa da carga", () => {
  assert.ok(acoesDaInteligencia(usuario, "operacional").includes("mapa_carteira"));
  assert.ok(acoesDaInteligencia(usuario, "gerencia").includes("mapa_carteira"));
  assert.ok(!acoesDaInteligencia(usuario, "financeiro").includes("mapa_carteira"));
  assert.ok(acoesDaInteligencia({ ...usuario, ajustesInteligencia: { mapa: true } }, "financeiro").includes("mapa_carteira"));
  assert.ok(!acoesDaInteligencia({ ...usuario, ajustesInteligencia: { mapa: false } }, "operacional").includes("mapa_carteira"));
  assert.ok(!acoesDaInteligencia({ ...usuario, verInteligencia: false }, "operacional").includes("mapa_carteira"));
  assert.ok(acoesDaInteligencia(usuario, "operacional").includes("mapa_rotas_destino"));
  assert.ok(!acoesDaInteligencia({ ...usuario, ajustesInteligencia: { mapa: false } }, "operacional").includes("mapa_rotas_destino"));
});

test("salva as ferramentas por conta e permite voltar a seguir o setor", () => {
  const pasta = mkdtempSync(join(tmpdir(), "maicon-acesso-inteligencia-"));
  try {
    const script = `
      import assert from 'node:assert/strict';
      import { listarContas, permissaoDe, registrarConta, salvarConta } from './server/acesso.js';
      import { acoesDaInteligencia } from './server/acessoInteligencia.js';
      const email = 'pricing@test.invalid';
      const outra = 'segunda@test.invalid';
      registrarConta(email, 'Pricing');
      registrarConta(outra, 'Segunda');
      const padrao = acoesDaInteligencia(permissaoDe(email), 'pricing');
      assert.deepEqual(padrao, ['fontes', 'oferta_embarque', 'transportadoras', 'armadores_rota']);
      salvarConta(email, { ajustesInteligencia: { fontes: false, custos: true } });
      salvarConta(email, { verMemoria: true });
      assert.deepEqual(listarContas().find(conta => conta.email === email).ajustesInteligencia, { fontes: false, custos: true });
      assert.deepEqual(acoesDaInteligencia(permissaoDe(email), 'pricing'), ['oferta_embarque', 'transportadoras', 'armadores_rota', 'custos']);
      assert.deepEqual(acoesDaInteligencia(permissaoDe(outra), 'pricing'), padrao);
      salvarConta(email, { ajustesInteligencia: {} });
      assert.deepEqual(acoesDaInteligencia(permissaoDe(email), 'pricing'), padrao);
    `;
    const resultado = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
      encoding: "utf8", env: { ...process.env, MAICON_DATA_DIR: pasta, MAICON_ADMINS: "admin@test.invalid" },
    });
    assert.equal(resultado.status, 0, resultado.stderr);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});
