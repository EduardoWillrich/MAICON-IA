import test from "node:test";
import assert from "node:assert/strict";
import { confirmarRegraGmail, prepararRegraGmail } from "../server/gmailRegras.js";

test("a regra do Sirius cria o marcador e um filtro por critério somente após confirmação", async t => {
  const caixa = "ana@test.invalid";
  const pedidos = [];
  const filtros = [];
  const marcadores = [];
  t.mock.method(globalThis, "fetch", async (url, opcoes) => {
    const caminho = new URL(url).pathname.replace("/gmail/v1/users/me", "");
    pedidos.push({ caminho, metodo: opcoes.method, corpo: opcoes.body && JSON.parse(opcoes.body) });
    if (opcoes.headers.Authorization === "Bearer limitado") {
      return Response.json({ error: { message: "Request had insufficient authentication scopes." } }, { status: 403 });
    }
    if (!opcoes.method) return Response.json(caminho === "/labels" ? { labels: marcadores } : { filter: filtros });
    const corpo = JSON.parse(opcoes.body);
    if (caminho === "/labels") {
      const marcador = { ...corpo, id: "Label_sirius", type: "user" };
      marcadores.push(marcador);
      return Response.json(marcador);
    }
    assert.equal(caminho, "/settings/filters");
    assert.deepEqual(corpo.action, { addLabelIds: ["Label_sirius"] });
    const filtro = { id: String(filtros.length), ...corpo };
    filtros.push(filtro);
    return Response.json(filtro);
  });
  const dados = { marcador: "Chamados Sirius", criterios: [{ assunto: "Sirius" }, { remetente: "suporte@test.invalid" }] };
  const previa = prepararRegraGmail(caixa, dados);
  assert.deepEqual(previa.criterios, [{ subject: "Sirius" }, { from: "suporte@test.invalid" }]);
  assert.deepEqual(pedidos, []);
  await assert.rejects(confirmarRegraGmail("outra@test.invalid", "permitido", previa.id), { status: 404 });
  await assert.rejects(confirmarRegraGmail(caixa, "limitado", previa.id), { code: "gmail_settings_required" });
  assert.equal(pedidos.filter(item => item.metodo).length, 0);
  assert.deepEqual(await confirmarRegraGmail(caixa, "permitido", previa.id), { marcador: "Chamados Sirius", criados: 2, total: 2 });
  const repetida = prepararRegraGmail(caixa, dados);
  assert.deepEqual(await confirmarRegraGmail(caixa, "permitido", repetida.id), { marcador: "Chamados Sirius", criados: 0, total: 2 });
  assert.equal(pedidos.filter(item => item.metodo === "POST").length, 3);
});

test("os quatro filtros mantêm seus sub-marcadores mesmo quando o Gmail envia respostas vazias", async t => {
  const email = "lote@test.invalid";
  const labels = [];
  const filter = [];
  t.mock.method(globalThis, "fetch", async (url, opcoes) => {
    const ehMarcador = url.endsWith("/labels");
    const lista = ehMarcador ? labels : filter;
    if (!opcoes.method) {
      return !ehMarcador && !filter.length ? new Response(null) : Response.json(ehMarcador ? { labels } : { filter });
    }
    const dados = JSON.parse(opcoes.body);
    const criado = { id: `${ehMarcador ? "Label" : "Filtro"}_${lista.length}`, ...dados, ...(ehMarcador ? { type: "user" } : {}) };
    lista.push(criado);
    return new Response(null, { status: 204 });
  });
  const pares = [["Novo chamado", "Novos"], ["Novo comentário", "Comentários"], ["concluído", "Concluídos"], ["Chamados da semana", "Semanal"]];
  const regras = pares.map(([termo, destino]) => ({ marcador: `Chamados Sirius/${destino}`, criterios: [{ assuntos: ["Sirius", termo] }] }));
  const previa = prepararRegraGmail(email, { regras });
  assert.equal(previa.regras.length, 4);
  assert.equal(labels.length, 0);
  assert.deepEqual(await confirmarRegraGmail(email, "permitido", previa.id), { marcadores: regras.map(regra => regra.marcador), criados: 4, total: 4 });
  assert.deepEqual(labels.map(label => label.name), ["Chamados Sirius", ...regras.map(regra => regra.marcador)]);
  assert.deepEqual(filter.map(item => ({ consulta: item.criteria.query, marcador: labels.find(label => label.id === item.action.addLabelIds[0]).name })),
    pares.map(([termo, destino]) => ({ consulta: `subject:"Sirius" AND subject:"${termo}"`, marcador: `Chamados Sirius/${destino}` })));
  assert.ok(filter.every(item => !item.action.removeLabelIds));
  const repetida = prepararRegraGmail(email, { regras });
  assert.equal((await confirmarRegraGmail(email, "permitido", repetida.id)).criados, 0);
});

test("uma confirmação incompleta permite repetir sem duplicar os filtros já criados", async t => {
  const email = "parcial@test.invalid";
  const filter = [];
  let respostaIncompleta = true;
  t.mock.method(globalThis, "fetch", async (url, opcoes) => {
    if (url.endsWith("/labels")) return Response.json({ labels: [{ id: "Label_sirius", name: "Sirius", type: "user" }] });
    if (!opcoes.method) return Response.json({ filter });
    const criado = { id: `Filtro_${filter.length}`, ...JSON.parse(opcoes.body) };
    if (criado.criteria.subject === "Novo comentário" && respostaIncompleta) {
      respostaIncompleta = false;
      return new Response(null, { status: 204 });
    }
    filter.push(criado);
    return Response.json(criado);
  });
  const previa = prepararRegraGmail(email, { marcador: "Sirius", criterios: [{ assunto: "Novo chamado" }, { assunto: "Novo comentário" }] });
  await assert.rejects(confirmarRegraGmail(email, "permitido", previa.id), { status: 502, message: "O Gmail ainda não confirmou o filtro. Tente confirmar novamente." });
  assert.deepEqual(await confirmarRegraGmail(email, "permitido", previa.id), { marcador: "Sirius", criados: 1, total: 2 });
  assert.deepEqual(filter.map(item => item.criteria.subject), ["Novo chamado", "Novo comentário"]);
});
