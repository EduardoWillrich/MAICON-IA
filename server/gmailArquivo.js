import { randomUUID } from "node:crypto";

const base = "https://gmail.googleapis.com/gmail/v1/users/me";
const limite = 20;
const validade = 15 * 60_000;
const previas = new Map();

function erroArquivo(mensagem, status, code) {
  return Object.assign(new Error(mensagem), { status, code });
}

export async function chamarGmail(token, caminho, opcoes = {}, codigoAutorizacao = "gmail_auth_required") {
  if (!token) throw erroArquivo("Autorize o Gmail para a conta conectada.", 403, codigoAutorizacao);
  const resposta = await fetch(`${base}${caminho}`, {
    ...opcoes, redirect: "error", signal: AbortSignal.timeout(12000),
    headers: { Authorization: `Bearer ${token}`, ...opcoes.headers },
  });
  if (resposta.ok) return resposta;
  const { error } = await resposta.json().catch(() => ({}));
  const escopoInsuficiente = /insufficient(?:[_ ]?permissions| authentication scopes)|scope_insufficient/i.test(JSON.stringify(error ?? {}));
  if (resposta.status === 401 || (resposta.status === 403 && escopoInsuficiente)) {
    throw erroArquivo("O Google precisa autorizar esta ação para a conta conectada.", 403, codigoAutorizacao);
  }
  if (resposta.status === 404) throw erroArquivo("Uma das mensagens saiu da caixa. Gere uma nova prévia.", 404);
  throw erroArquivo("O Gmail não confirmou a operação. Tente novamente.", resposta.status === 409 ? 409 : 502);
}

export async function prepararArquivoGmail(email, token, ids) {
  if (!email) throw erroArquivo("Entre no Maicon para organizar seu Gmail.", 401);
  if (!Array.isArray(ids) || !ids.length || ids.length > limite || ids.some(id => typeof id !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(id))) {
    throw erroArquivo("Selecione até 20 mensagens do Gmail para arquivar.", 400);
  }
  const unicos = [...new Set(ids)];
  const mensagens = (await Promise.all(unicos.map(async id => {
    const resposta = await chamarGmail(token, `/messages/${id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From`);
    const dados = await resposta.json();
    if (!dados.labelIds?.includes("INBOX")) return null;
    const cabecalho = nome => String(dados.payload?.headers?.find(campo => campo.name?.toLowerCase() === nome)?.value || "").slice(0, 240);
    return { id, assunto: cabecalho("subject") || "(sem assunto)", de: cabecalho("from") };
  }))).filter(Boolean);
  if (!mensagens.length) return null;
  const id = guardarPreviaGmail(email, "arquivo", mensagens.map(item => item.id));
  return { id, mensagens };
}

export function guardarPreviaGmail(email, tipo, dados) {
  if (!email) throw erroArquivo("Entre no Maicon para organizar seu Gmail.", 401);
  const agora = Date.now();
  for (const [id, previa] of previas) if (previa.expira <= agora && !previa.pendente) previas.delete(id);
  if (previas.size >= 256) throw erroArquivo("Há muitas prévias abertas. Tente novamente em instantes.", 429);
  const id = randomUUID();
  previas.set(id, { email, tipo, dados, expira: agora + validade });
  return id;
}

export async function confirmarPreviaGmail(email, id, tipo, executar) {
  const previa = previas.get(id);
  if (!email || !previa || previa.email !== email || previa.tipo !== tipo || previa.expira <= Date.now()) {
    throw erroArquivo("Esta prévia expirou ou pertence a outra conta. Gere uma nova prévia.", 404);
  }
  if (previa.resultado) return previa.resultado;
  if (!previa.pendente) {
    previa.pendente = Promise.resolve().then(() => executar(previa.dados)).then(resultado => {
      previa.resultado = resultado;
      return resultado;
    }).finally(() => { previa.pendente = undefined; });
  }
  return previa.pendente;
}

export function confirmarArquivoGmail(email, token, id) {
  return confirmarPreviaGmail(email, id, "arquivo", async ids => {
    await chamarGmail(token, "/messages/batchModify", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, removeLabelIds: ["INBOX"] }),
    }, "gmail_modify_required");
    return { arquivadas: ids.length };
  });
}
