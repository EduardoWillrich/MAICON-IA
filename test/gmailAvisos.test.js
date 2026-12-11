import test from "node:test";
import assert from "node:assert/strict";
import { montarAvisoGmail } from "../server/gmail.js";

test("o aviso de e-mail traz o remetente e o assunto, sem o endereço", () => {
  const aviso = montarAvisoGmail({
    id: "abc123xyz9",
    internalDate: "1700000000000",
    payload: { headers: [
      { name: "From", value: "Maria <maria@cliente.com>" },
      { name: "Subject", value: "Documentos do processo" },
    ] },
  });
  assert.deepEqual(aviso, {
    id: "abc123xyz9",
    de: "Maria",
    assunto: "Documentos do processo",
    quando: 1700000000000,
  });
});

test("um e-mail sem identificador válido não vira aviso", () => {
  assert.equal(montarAvisoGmail({ id: "curto", payload: { headers: [] } }), null);
});
