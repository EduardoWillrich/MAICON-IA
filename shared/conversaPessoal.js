const campoId = "ID(?:\\s+interno)?(?:\\s+d[aeo]s?\\s+(?:tarefa|rotina|mensagem|e-?mail|lembrete|acompanhamento|rascunho|marcador|filtro|conversa)s?)?";
const valorId = "(?:[0-9][a-z0-9_-]{0,63}|[a-f0-9]{8,64}|[a-z]+_[a-z0-9_-]{1,64}|<[^<>\\s]+@[^<>\\s]+>)(?![\\w-])";
const fragmentoId = `${campoId}\\*{0,2}(?:\\s*[:=]\\s*|\\s+)\\*{0,2}\\s*\\x60?${valorId}\\x60?`;
const linhaId = new RegExp(`^\\s*(?:(?:[-+*]|\\d+\\.)\\s+)?\\*{0,2}${fragmentoId}\\*{0,2}[. ]*$`, "i");
const linhaTabelaId = new RegExp(`^\\s*\\|\\s*\\*{0,2}${campoId}\\*{0,2}\\s*\\|\\s*\\x60?${valorId}\\x60?\\s*\\|\\s*$`, "i");
const parentesesId = new RegExp(` ?\\(\\s*${fragmentoId}\\s*\\)?(?=[,.!?:;\\s]|$)`, "gi");
const idComRotulo = new RegExp(`(?:[—–;,] ?|[ \\t]+)\\*{0,2}${campoId}\\s*[:=]\\s*\\*{0,2}\\x60?${valorId}\\x60?\\*{0,2}`, "gi");
const rotinaDoAtalho = /^(\s*Edite a rotina)\s+\d+\s*(\([^\n]*\)\s+para\b)/i;

export function ocultarIdsPessoais(texto) {
  return String(texto ?? "").split("\n").filter(linha => !linhaId.test(linha) && !linhaTabelaId.test(linha)).join("\n")
    .replace(parentesesId, "").replace(idComRotulo, "").replace(rotinaDoAtalho, "$1 $2")
    .trimEnd();
}

export function validarReferenciaPessoal(referencia) {
  if (referencia?.tipo === "email" && typeof referencia.id === "string" && /^[a-z0-9_-]{8,64}$/i.test(referencia.id)) {
    return { tipo: "email", id: referencia.id };
  }
  if (referencia?.tipo === "rotina" && Number.isSafeInteger(referencia.id) && referencia.id > 0) {
    return { tipo: "rotina", id: referencia.id };
  }
}
