import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { consultarProcedimentos, responderProcedimentos, vinculoProcedimentos } from "../server/procedimentos.js";
import { agenteDoPedido } from "../shared/agentesIa.js";

test("procedimentos usam o vínculo ativo da conta autenticada", () => {
  const ativo = { enabled: true, siriusUserId: 12, headcargoUserId: 48 };
  const cadastro = { users: { "qualidade@example.test": ativo, "inativo@example.test": { ...ativo, enabled: false } } };
  assert.deepEqual(vinculoProcedimentos(" Qualidade@example.test ", cadastro), { sirius_user_id: 12, headcargo_user_id: 48 });
  assert.throws(() => vinculoProcedimentos("inativo@example.test", cadastro), { status: 403 });
  assert.throws(() => vinculoProcedimentos("outro@example.test", cadastro), { status: 403 });
});

test("código exato oferece opções por área e lê somente a seleção", async () => {
  const chamadas = [];
  const chamar = async (nome, args) => {
    chamadas.push([nome, args]);
    return nome === "buscar_procedimentos"
      ? { items: [{ id: 1, titulo: "DC 02 Importação" }, { id: 2, titulo: "DC 02 Exportação" }, { id: 3, titulo: "DC 020" }] }
      : { titulo: "DC 02 Exportação", versao: 4, texto: "Etapas do documento." };
  };
  assert.equal(agenteDoPedido("Consulte o DC 02"), "qualidade");
  const escolha = await responderProcedimentos("Consulte o DC 02", "", chamar);
  assert.deepEqual(escolha.opcoes.map(({ id }) => id), ["1", "2"]);
  assert.equal(chamadas.length, 1);
  const documento = await responderProcedimentos("DC 02 Exportação", "2", chamar);
  assert.match(documento.texto, /DC 02 Exportação · versão 4/);
  assert.deepEqual(chamadas[1], ["ler_procedimento", { id: 2 }]);
});

test("um documento recusado pelo Sirius não aparece na resposta", async () => {
  const resposta = await responderProcedimentos("DC 02", "2", async () => ({
    texto: "Procedimento indisponível para consulta",
  }));
  assert.match(resposta.texto, /Nenhum procedimento acessível/);
  assert.deepEqual(resposta.opcoes, []);
});

const pasta = mkdtempSync(path.join(os.tmpdir(), "maicon-qualidade-"));
process.env.MAICON_DATA_DIR = pasta;
const { abrirSqlite } = await import("../server/sqlite.js");
const { criarConversa, salvarConversa, lerConversa } = await import("../server/conversas.js");
const { catalogoDosAgentes, etapasRecentesDosAgentes, registrarEtapaAgente } = await import("../server/agentesIa.js");
after(() => {
  abrirSqlite("conversas.sqlite").close();
  rmSync(pasta, { recursive: true, force: true });
});

test("o cliente MCP transmite apenas ferramentas de leitura com os IDs do cadastro", async (t) => {
  const email = "qualidade@example.test";
  const arquivo = path.join(pasta, "procedure-access.json");
  writeFileSync(arquivo, JSON.stringify({ users: {
    [email]: { enabled: true, siriusUserId: 12, headcargoUserId: 48 },
  } }));
  const ambiente = { MAICON_PROCEDIMENTOS_ACESSO: arquivo, SIRIUS_MCP_RESOURCE: "https://sirius.example.test/mcp", SIRIUS_MCP_API_TOKEN: "token-teste" };
  const anterior = Object.fromEntries(Object.keys(ambiente).map((chave) => [chave, process.env[chave]]));
  Object.assign(process.env, ambiente);
  t.after(() => {
    for (const [chave, valor] of Object.entries(anterior)) {
      if (valor === undefined) delete process.env[chave];
      else process.env[chave] = valor;
    }
  });
  const chamadas = [];
  let recusarVinculo = false;
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer token-teste");
    if (init.method === "GET") return new Response(null, { status: 405 });
    const { method, params, id } = JSON.parse(init.body);
    if (id === undefined) return new Response(null, { status: 202 });
    let result;
    if (method === "initialize") result = { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "sirius-teste", version: "1" } };
    else if (method === "tools/list") result = { tools: [] };
    else {
      assert.equal(method, "tools/call");
      chamadas.push(params);
      if (recusarVinculo) {
        return Response.json({ jsonrpc: "2.0", id, result: {
          isError: true,
          content: [{ type: "text", text: "Os IDs informados não correspondem a um colaborador ativo do Sirius." }],
        } });
      }
      const dados = params.name === "buscar_procedimentos"
        ? { items: [{ id: 3, titulo: "DC 02 Operacional" }] }
        : { titulo: "DC 02 Operacional", versao: 4, texto: "Conteúdo de teste." };
      result = { content: [{ type: "text", text: JSON.stringify(dados) }] };
    }
    return Response.json({ jsonrpc: "2.0", id, result });
  });
  const resultado = await consultarProcedimentos(email, "DC 02", "", new AbortController().signal);
  assert.match(resultado.texto, /Conteúdo de teste/);
  assert.deepEqual(chamadas.map(({ name }) => name), ["buscar_procedimentos", "ler_procedimento"]);
  assert.ok(chamadas.every(({ arguments: args }) => args.sirius_user_id === 12 && args.headcargo_user_id === 48));
  recusarVinculo = true;
  await assert.rejects(consultarProcedimentos(email, "DC 02", "", new AbortController().signal),
    { status: 403, code: "vinculo_sirius_recusado" });
});

test("SQLite guarda a pergunta e a execução sem reexpor o texto do documento", () => {
  const email = "qualidade@example.test";
  const { id } = criarConversa(email, "DC 02");
  salvarConversa(id, email, "DC 02", [
    { role: "user", content: "DC 02", procedimentos: true },
    { role: "assistant", content: "Texto autorizado", procedimentos: true, opcoesProcedimentos: [{ id: "2" }] },
  ]);
  const { mensagens } = lerConversa(id, email);
  assert.equal(mensagens[0].content, "DC 02");
  assert.equal(mensagens[1].procedimentoArquivado, true);
  assert.doesNotMatch(JSON.stringify(mensagens), /Texto autorizado|opcoesProcedimentos/);
  registrarEtapaAgente("qualidade", "Sirius", "Consulta concluída");
  assert.equal(etapasRecentesDosAgentes()[0].agente, "qualidade");
  assert.deepEqual(catalogoDosAgentes().find((perfil) => perfil.agente === "qualidade").ferramentas,
    ["buscar_procedimentos", "ler_procedimento"]);
});
