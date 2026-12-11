import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

test("editar uma mensagem antiga mantém a versão anterior no histórico da mesma conta", () => {
  const pasta = mkdtempSync(join(tmpdir(), "maicon-edicao-"));
  try {
    const teste = spawnSync(process.execPath, ["--input-type=module", "-e", `
      import assert from "node:assert/strict";
      import { criarConversa, lerConversa, listarConversas, salvarConversa } from "./server/conversas.js";
      const email = "edicao@example.invalid";
      const { id } = criarConversa(email, "Maicon Pessoal");
      const anterior = [
        { role: "user", content: "Maicon Pessoal" },
        { role: "assistant", content: "Olá!" },
        { role: "user", content: "Organize a semana." },
        { role: "assistant", content: "Este é o plano." },
      ];
      salvarConversa(id, email, "Maicon Pessoal", anterior);
      const editada = [{ role: "user", content: "Maicon Pessoal: organize o mês" }];
      assert.equal(salvarConversa(id, "outra@example.invalid", "Edição alheia", editada, true, true), null);
      salvarConversa(id, email, editada[0].content, editada, true, true);
      salvarConversa(id, email, editada[0].content, editada, true, true);
      const copias = listarConversas(email).filter(conversa => conversa.id !== id);
      assert.equal(copias.length, 1);
      assert.match(copias[0].titulo, /^Versão anterior/);
      assert.deepEqual(lerConversa(copias[0].id, email).mensagens, anterior);
      assert.deepEqual(lerConversa(id, email).mensagens, editada);
      assert.equal(lerConversa(copias[0].id, email, false), null);
    `], { env: { ...process.env, MAICON_DATA_DIR: pasta }, encoding: "utf8" });
    assert.equal(teste.status, 0, teste.stderr || teste.error?.message);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});
