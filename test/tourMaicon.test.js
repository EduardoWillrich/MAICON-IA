import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

test("a apresentação do tour é registrada por conta e continua registrada após reiniciar", () => {
  const pasta = mkdtempSync(join(tmpdir(), "maicon-tour-"));
  const ambiente = { ...process.env, MAICON_DATA_DIR: pasta };
  const importar = `
    import assert from "node:assert/strict";
    import { registrarConta, registrarPrimeiroTour } from "./server/acesso.js";
  `;
  function executar(script) {
    const resultado = spawnSync(process.execPath, ["--input-type=module", "-e", importar + script], {
      env: ambiente, encoding: "utf8",
    });
    assert.equal(resultado.status, 0, resultado.stderr || resultado.error?.message);
  }

  try {
    executar(`
      registrarConta("ana@example.invalid", "Ana");
      registrarConta("bia@example.invalid", "Bia");
      assert.equal(registrarPrimeiroTour(" Ana@Example.Invalid "), true);
      assert.equal(registrarPrimeiroTour("ana@example.invalid"), false);
      assert.equal(registrarPrimeiroTour("desconhecida@example.invalid"), false);
    `);
    executar(`
      assert.equal(registrarPrimeiroTour("ana@example.invalid"), false);
      assert.equal(registrarPrimeiroTour("bia@example.invalid"), true);
      assert.equal(registrarPrimeiroTour("bia@example.invalid"), false);
    `);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});
