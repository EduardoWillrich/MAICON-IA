import test from "node:test";
import assert from "node:assert/strict";
import { confirmarArquivoGmail, prepararArquivoGmail } from "../server/gmailArquivo.js";

test("prévia não altera a caixa e só a conta dona pode arquivar os IDs exibidos", async t => {
  const pedidos = [];
  t.mock.method(globalThis, "fetch", async (url, opcoes) => {
    pedidos.push({ url, ...opcoes });
    if (opcoes.method === "POST") {
      if (opcoes.headers.Authorization === "Bearer leitura") {
        return Response.json({ error: { errors: [{ reason: "insufficientPermissions" }] } }, { status: 403 });
      }
      assert.deepEqual(JSON.parse(opcoes.body), { ids: ["newsletter1"], removeLabelIds: ["INBOX"] });
      return new Response(null, { status: 204 });
    }
    return Response.json({
      labelIds: url.includes("newsletter1") ? ["INBOX", "UNREAD"] : ["UNREAD"],
      payload: { headers: [{ name: "Subject", value: "Newsletter" }, { name: "From", value: "Equipe" }] },
    });
  });
  const previa = await prepararArquivoGmail("ana@test.invalid", "leitura", ["newsletter1", "newsletter1", "newsletter2"]);
  assert.deepEqual(previa.mensagens, [{ id: "newsletter1", assunto: "Newsletter", de: "Equipe" }]);
  assert.equal(pedidos.length, 2);
  assert.ok(pedidos.every(item => item.url.includes("/users/me/messages/")));
  await assert.rejects(confirmarArquivoGmail("bia@test.invalid", "escrita", previa.id), { status: 404 });
  assert.equal(pedidos.length, 2);
  await assert.rejects(confirmarArquivoGmail("ana@test.invalid", "leitura", previa.id), { code: "gmail_modify_required" });
  const confirmar = () => confirmarArquivoGmail("ana@test.invalid", "escrita", previa.id);
  assert.deepEqual(await Promise.all([confirmar(), confirmar()]), [{ arquivadas: 1 }, { arquivadas: 1 }]);
  assert.deepEqual(await confirmar(), { arquivadas: 1 });
  assert.equal(pedidos.filter(item => item.method === "POST").length, 2);
});
